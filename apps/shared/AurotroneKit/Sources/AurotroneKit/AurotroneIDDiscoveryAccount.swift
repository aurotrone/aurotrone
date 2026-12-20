import Foundation

public struct OIDDiscoverySession: Sendable, Equatable {
    public let token: String
    public let accountID: String
    public let email: String?
    public let expiresAt: Int64
    /// The issuer refresh token that renews this session. Kept beside it; never sent to Discovery.
    public let refreshToken: String?

    public init(token: String, accountID: String, email: String?, expiresAt: Int64, refreshToken: String? = nil) {
        self.token = token
        self.accountID = accountID
        self.email = email
        self.expiresAt = expiresAt
        self.refreshToken = refreshToken
    }

    public func with(refreshToken: String?) -> Self {
        .init(
            token: self.token,
            accountID: self.accountID,
            email: self.email,
            expiresAt: self.expiresAt,
            refreshToken: refreshToken)
    }
}

public struct OIDDiscoveryClaw: Sendable, Equatable, Identifiable {
    public let id: String
    public let hostname: String
    public let relationship: String
    public let role: String?
    public let online: Bool

    public init(id: String, hostname: String, relationship: String, role: String?, online: Bool) {
        self.id = id
        self.hostname = hostname
        self.relationship = relationship
        self.role = role
        self.online = online
    }
}

struct OIDDeviceMail: Sendable {
    let id: String
    let to: String
    let kind: String
    let requestID: String?
    let step: String?
    let event: String?
    let ref: String?
    let data: [String: String]
}

public struct OIDDiscoveryAccount: Sendable {
    let origin: URL
    let http: any OIDNodeEnrollmentHTTP
    let now: @Sendable () -> Int64

    public init(
        origin: URL,
        http: any OIDNodeEnrollmentHTTP = OIDNodeEnrollmentURLSession(),
        now: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970) })
    {
        self.origin = origin
        self.http = http
        self.now = now
    }

    /// Exchanges an ID token for a Discovery account session that carries `refreshToken`.
    public func createSession(idToken: String, refreshToken: String? = nil) async throws
        -> OIDDiscoverySession
    {
        struct Response: Decodable { let session: String
            let account_id: String
            let email: String?
            let expires_at: Int64
        }
        let data = try await self.call("POST", "/v1/sessions", body: Data("{}".utf8), bearer: idToken)
        let response = try Self.decode(Response.self, data)
        guard response.session.hasPrefix("ds_") else { throw OIDNodeEnrollmentError.malformed }
        return .init(
            token: response.session,
            accountID: response.account_id,
            email: response.email,
            expiresAt: response.expires_at,
            refreshToken: refreshToken)
    }

    public func listClaws(_ session: OIDDiscoverySession) async throws -> [OIDDiscoveryClaw] {
        struct Response: Decodable {
            struct Claw: Decodable { let claw_id: String
                let hostname: String
                let relationship: String
                let role: String?
                let online: Bool
            }

            let claws: [Claw]
        }
        let data = try await self.call("GET", "/v1/claws", bearer: session.token)
        return try Self.decode(Response.self, data).claws.compactMap { claw in
            guard OIDNodeEnrollmentLink.matches(claw.claw_id, "^[0-9a-f]{32}$"),
                  OIDNodeEnrollmentLink.validHostname(claw.hostname) else { return nil }
            return .init(
                id: claw.claw_id,
                hostname: claw.hostname,
                relationship: claw.relationship,
                role: claw.role,
                online: claw.online)
        }
    }

    func joinTicketClawID(_ session: OIDDiscoverySession, hostname: String) async throws -> String {
        struct Response: Decodable { let claw_id: String }
        let body = OIDCanonicalJSON.object(["hostname": .string(hostname)]).encoded
        let data = try await self.call("POST", "/v1/join-tickets", body: body, bearer: session.token)
        let clawID = try Self.decode(Response.self, data).claw_id
        guard OIDNodeEnrollmentLink.matches(clawID, "^[0-9a-f]{32}$") else {
            throw OIDNodeEnrollmentError.malformed
        }
        return clawID
    }

    func descriptorAndSnapshot(_ session: OIDDiscoverySession, clawID: String) async throws -> Data {
        let descriptor = try await OIDCanonicalJSON.parse(
            self.call("GET", "/v1/claws/\(clawID)/descriptor", bearer: session.token)).fields(["descriptor"])
        let snapshot = try await OIDCanonicalJSON.parse(
            self.call("GET", "/v1/claws/\(clawID)/snapshot", bearer: session.token)).fields(["snapshot"])
        return OIDCanonicalJSON.object([
            "descriptor": descriptor["descriptor"]!,
            "snapshot": snapshot["snapshot"]!,
        ]).encoded
    }

    func bindDevice(
        _ session: OIDDiscoverySession,
        device: OIDNodeIdentity,
        peer: OIDNodeIdentity,
        label: String) async throws
    {
        let ts = self.now()
        let body = try OIDCanonicalJSON.object([
            "device_pub": .string(device.signingKey),
            "peer_key": .string(peer.peerKey),
            "label": .string(label),
            "ts": .integer(ts),
            "peer_key_proof": .string(OIDStatement.peerKeyProof(
                accountID: session.accountID, device: device, peer: peer, ts: ts)),
        ]).encoded
        _ = try await self.call("POST", "/v1/devices", body: body, bearer: session.token, device: device)
    }

    func send(
        _ session: OIDDiscoverySession,
        device: OIDNodeIdentity,
        clawID: String,
        to: String,
        payload: OIDCanonicalJSON) async throws
    {
        let body = OIDCanonicalJSON.object(["to": .string(to), "payload": payload]).encoded
        _ = try await self.call(
            "POST", "/v1/claws/\(clawID)/mailbox", body: body, bearer: session.token, device: device)
    }

    func receive(
        _ session: OIDDiscoverySession,
        device: OIDNodeIdentity,
        clawID: String,
        after: String?,
        wait: Int) async throws -> (messages: [OIDDeviceMail], cursor: String?)
    {
        var query = "wait=\(wait)"
        if let after, OIDNodeEnrollmentLink.matches(after, "^[0-9]{1,15}$") { query = "after=\(after)&" + query }
        let data = try await self.call(
            "GET", "/v1/claws/\(clawID)/mailbox/device?\(query)", bearer: session.token, device: device)
        guard let root = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let messages = root["messages"] as? [[String: Any]]
        else { throw OIDNodeEnrollmentError.malformed }
        let parsed = messages.compactMap { message -> OIDDeviceMail? in
            guard let id = message["message_id"] as? String, let to = message["to"] as? String,
                  let payload = message["payload"] as? [String: Any], let kind = payload["kind"] as? String
            else { return nil }
            let data = (payload["data"] as? [String: Any] ?? [:]).compactMapValues { $0 as? String }
            return .init(
                id: id,
                to: to,
                kind: kind,
                requestID: payload["request_id"] as? String,
                step: payload["step"] as? String,
                event: payload["event"] as? String,
                ref: payload["ref"] as? String,
                data: data)
        }
        return (parsed, root["cursor"] as? String)
    }

    func call(
        _ method: String,
        _ path: String,
        body: Data? = nil,
        bearer: String?,
        device: OIDNodeIdentity? = nil,
        expectedStatus: Int? = nil) async throws -> Data
    {
        guard let url = URL(string: path, relativeTo: self.origin)?.absoluteURL else {
            throw OIDNodeEnrollmentError.invalidLink
        }
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 40)
        request.httpMethod = method
        request.httpBody = body
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        if let bearer { request.setValue("Bearer \(bearer)", forHTTPHeaderField: "authorization") }
        if let device {
            try request.setValue(
                OIDNodeEnrollmentClient.discoverySignature(
                    identity: device, method: method, path: path, body: body ?? Data(), now: self.now()),
                forHTTPHeaderField: "o-signature")
        }
        try Task.checkCancellation()
        let response = try await self.http.send(request)
        try Task.checkCancellation()
        guard (200...299).contains(response.status), expectedStatus == nil || expectedStatus == response.status else {
            throw OIDNodeEnrollmentError.discoveryRejected(response.status)
        }
        return response.body
    }

    private static func decode<T: Decodable>(_ type: T.Type, _ data: Data) throws -> T {
        do { return try JSONDecoder().decode(type, from: data) } catch { throw OIDNodeEnrollmentError.malformed }
    }
}
