import CryptoKit
import Foundation

@available(macOS 26, iOS 26, watchOS 26, tvOS 26, visionOS 26, *)
public struct OIDV2Auro: Sendable {
    typealias JSON = OIDCanonicalJSON
    let binding: JSON
    let context: OIDClientRecoveryContext
    let route: OIDV2Route
    let predecessor: JSON
    public let hostname: String
    public let memberRole: String?
    let memberScope: String?
    public var auroID: String {
        self.context.auroID
    }

    init(_ item: JSON, accountID: String?) throws {
        let fields = try item.fields(["current", "routeText", "serverKey"], optional: ["memberRole"])
        let current = try fields["current"]!.fields(["binding", "bindingDigest", "checkpoint", "route"])
        let binding = current["binding"]!
        guard case let .object(owner) = binding,
              let hostname = try owner["hostname"]?.text(), let auroID = try owner["auroId"]?.text(),
              let generation = try owner["generation"]?.text(), let rootPin = try owner["rootPin"]?.text()
        else { throw OIDNodeEnrollmentError.malformed }
        let role: OIDClientRecoveryContext.Role
        if let accountID {
            guard let ownerID = try owner["accountId"]?.text() else { throw OIDNodeEnrollmentError.malformed }
            role = ownerID.utf8.elementsEqual(accountID.utf8) ? .owner : .member
        } else {
            role = .node
        }
        let memberRole = try fields["memberRole"]?.text()
        guard (role == .member) == (memberRole != nil) else { throw OIDNodeEnrollmentError.notAdmitted }
        self.memberRole = memberRole
        self.memberScope = try memberRole.map(Self.scopeDigest)
        let context = OIDClientRecoveryContext(
            role: role, auroID: auroID, generation: generation, rootPin: rootPin, accountID: accountID ?? "")
        let digest = try current["bindingDigest"]!.text()
        let text = try fields["routeText"]!.text()
        let predecessor = try OIDV2Route.predecessor(text: text, bindingDigest: digest)
        let route = try OIDV2Route(
            binding: binding,
            bindingDigest: digest,
            context: context,
            hostname: hostname,
            text: text,
            predecessor: predecessor)
        guard current["route"] == route.checkpoint, fields["serverKey"] == .string(route.serverKey),
              case let .object(checkpoint) = current["checkpoint"], checkpoint["bindingDigest"] == .string(digest)
        else { throw OIDNodeEnrollmentError.rollback }
        self.binding = binding
        self.context = context
        self.route = route
        self.predecessor = predecessor
        self.hostname = hostname
    }

    static func scopeDigest(_ role: String) throws -> String {
        guard OIDNodeEnrollmentLink.matches(role, "^[a-z][a-z0-9_-]{0,63}$") else {
            throw OIDNodeEnrollmentError.malformed
        }
        let payload = Data("o/member-scope/v2\0".utf8) + JSON.object(["role": .string(role)]).encoded
        return OIDNodeIdentity.base64URL(Data(SHA256.hash(data: payload)))
    }

    func evidence(grant: [String: JSON], relayURL: URL) -> JSON {
        let prior: JSON = self.predecessor == .null ? .null : .object([
            "text": .string(self.route.text), "checkpoint": self.route.checkpoint,
            "serverKey": .string(self.route.serverKey), "predecessor": self.predecessor,
        ])
        return .object([
            "binding": self.binding, "grant": .object(grant), "previousRoute": prior,
            "routeText": .string(self.route.text), "relayUrl": .string(relayURL.absoluteString),
        ])
    }
}

@available(macOS 26, iOS 26, watchOS 26, tvOS 26, visionOS 26, *)
struct OIDV2Keys: Sendable {
    let device: OIDV2Device
    let peer: OIDNodeIdentity
    let secret: SymmetricKey

    init(secret: SymmetricKey = SymmetricKey(size: .init(bitCount: 768))) throws {
        guard secret.bitCount == 768 else { throw OIDNodeEnrollmentError.invalidIdentity }
        self.secret = secret
        self.device = try secret.withUnsafeBytes {
            try OIDV2Device(edSeed: Data($0[0..<32]), mlSeed: Data($0[32..<64]))
        }
        self.peer = try secret.withUnsafeBytes { try OIDNodeIdentity(seed: Data($0[64..<96])) }
    }
}

@available(macOS 26, iOS 26, watchOS 26, tvOS 26, visionOS 26, *)
public struct OIDV2Enrollment: Sendable {
    typealias JSON = OIDCanonicalJSON
    let target: OIDV2Auro
    let keys: OIDV2Keys
    let relayURL: URL

    public init(auro: OIDV2Auro, relayURL: URL) throws {
        guard auro.context.role != .node else { throw OIDNodeEnrollmentError.notAdmitted }
        self.target = auro
        self.keys = try OIDV2Keys()
        self.relayURL = try OIDNodeEnrollmentLink.routingURL(relayURL.absoluteString, originOnly: true)
    }

    static func comparisonCode(_ digest: Data) throws -> String {
        guard digest.count == 32 else { throw OIDNodeEnrollmentError.malformed }
        let alphabet = Array("23456789ABCDEFGHJKMNPQRSTUVWXYZ")
        var buffer: UInt16 = 0
        var bits = 0
        var code = ""
        for byte in digest {
            buffer = (buffer << 8) | UInt16(byte)
            bits += 8
            while bits >= 5 {
                bits -= 5
                let index = Int((buffer >> bits) & 31)
                guard index < alphabet.count else { continue }
                code.append(alphabet[index])
                if code.count == 8 {
                    return "\(code.prefix(4))-\(code.suffix(4))"
                }
            }
        }
        throw OIDNodeEnrollmentError.malformed
    }

    public struct Withdrawn: Error, Sendable {
        public let stagedID: UUID?
    }

    func enroll(
        kit: String?,
        askOwner: Bool = false,
        withdrawing: @Sendable () -> Bool = { false },
        session: OIDDiscoverySession,
        idToken: String,
        discovery: OIDDiscoveryAccount,
        now: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970 * 1000) },
        wait: @escaping @Sendable () async throws -> Void = { try await Task.sleep(for: .seconds(1)) },
        confirm: @Sendable (String) async throws -> Bool,
        stage: @Sendable (JSON, UUID, UUID?) async throws -> Void) async throws -> UUID
    {
        let context = self.target.context
        guard !askOwner || (context.role == .member && kit == nil),
              session.accountID.utf8.elementsEqual(context.accountID.utf8), session.token.hasPrefix("ds_"),
              !idToken.isEmpty, !idToken.hasPrefix("ds_"), session.expiresAt > now() / 1000
        else { throw OIDNodeEnrollmentError.notAdmitted }
        let kitKey: String?
        do {
            kitKey = try kit.map { try OIDV2Device.recoveryKey(kit: $0, context: context) }
        } catch {
            throw OIDOwnerEnrollmentError.kitInvalid
        }
        let relay = OIDV2Relay(discovery: discovery, session: session, now: now, wait: wait)
        let deadline = now() + 120_000
        let method = kit == nil ? "approval" : "kit"
        let path = try await relay.start(
            auroID: context.auroID,
            keys: self.keys.device.keys,
            peerKey: self.keys.peer.peerKey,
            method: method,
            askOwner: askOwner,
            idToken: idToken)
        let gateway = self.target.route.gatewayKey
        let request = try await relay.poll(path: path, deadline: deadline, expected: nil, gateway: gateway) {
            kit == nil && withdrawing()
        }
        guard case let .object(fields) = request,
              fields["bindingDigest"] == .string(self.target.route.bindingDigest),
              self.target.memberScope == nil || fields["scopeDigest"] == self.target.memberScope.map(JSON.string),
              let recoveryKey = try fields["recoveryKey"]?.text(),
              let expiry = try fields["expiresAtMs"]?.number(minimum: 1)
        else { throw OIDNodeEnrollmentError.malformed }
        if context.role == .member, kit == nil {
            guard let operationID = try fields["operationId"]?.text(),
                  operationID.utf8.starts(with: "owner:".utf8) == askOwner
            else { throw OIDNodeEnrollmentError.notAdmitted }
        }
        if let kitKey, kitKey != recoveryKey { throw OIDOwnerEnrollmentError.wrongKit }
        let enrollment = try self.keys.device.enrollment(
            context: context,
            request: request,
            recoveryKey: recoveryKey,
            peerKey: self.keys.peer.peerKey,
            method: method,
            nowMs: now())
        let end = min(deadline, expiry)
        if kit == nil {
            guard !withdrawing(), try await confirm(Self.comparisonCode(enrollment.digest)), !withdrawing() else {
                try await relay.withdraw(path: path)
            }
        }
        try relay.check(end)
        let proof = try self.keys.device.proof(kit: kit, context: context, enrollment: enrollment)
        let grant = fields.filter {
            [
                "accountId", "role", "auroId", "generation", "rootPin", "bindingDigest",
                "grantId", "scopeDigest", "recoveryKey",
            ].contains($0.key)
        }
        let evidence = self.target.evidence(grant: grant, relayURL: self.relayURL)
        var record: [String: JSON] = [
            "v": .integer(2), "approval": evidence, "grantId": fields["grantId"]!,
            "scopeDigest": fields["scopeDigest"]!, "keys": self.keys.device.keys,
            "peerKey": .string(self.keys.peer.peerKey), "route": .string(self.target.route.text),
            "operationId": fields["operationId"]!,
        ]
        let stagedID = UUID()
        try await stage(.object(record), stagedID, nil)
        try relay.check(end)
        if kit == nil, withdrawing() { try await relay.withdraw(path: path, stagedID: stagedID) }
        try await relay.submit(path: path, proof: proof)
        let response = try await relay.poll(
            path: path, deadline: end, expected: request, gateway: gateway, stagedID: stagedID)
        {
            kit == nil && withdrawing()
        }
        let result = try response.fields(["ok"], optional: ["route"])
        guard result["ok"] == .bool(true) else { throw OIDOwnerEnrollmentError.denied }
        try relay.check(end)
        guard let text = try result["route"]?.text(), !text.utf8.elementsEqual(self.target.route.text.utf8) else {
            return stagedID
        }
        record["route"] = try .string(OIDV2Target(evidence).verifiedRoute(text).text)
        let successorID = UUID()
        try await stage(.object(record), successorID, stagedID)
        return successorID
    }
}

extension OIDDiscoveryAccount {
    @available(macOS 26, iOS 26, watchOS 26, tvOS 26, visionOS 26, *)
    public func accessibleAuros(_ session: OIDDiscoverySession) async throws -> [OIDV2Auro] {
        let data = try await self.call("GET", "/v2/account/auros", bearer: session.token, expectedStatus: 200)
        return try OIDCanonicalJSON.parse(data).list().map {
            try OIDV2Auro($0, accountID: session.accountID)
        }
    }

    public func signedRoute(auroID: String) async throws -> String {
        let path = try "/v2/auros/\(OIDV2Relay.segment(auroID))/route"
        let data = try await self.call("GET", path, bearer: nil, expectedStatus: 200)
        let fields = try OIDCanonicalJSON.parse(data).fields(["route"])
        return try fields["route"]!.text()
    }
}

struct OIDV2Relay: Sendable {
    typealias JSON = OIDCanonicalJSON
    let discovery: OIDDiscoveryAccount
    let session: OIDDiscoverySession
    let now: @Sendable () -> Int64
    let wait: @Sendable () async throws -> Void

    func check(_ deadline: Int64) throws {
        try Task.checkCancellation()
        guard self.now() < deadline else { throw OIDNodeEnrollmentError.timeout }
    }

    func start(
        auroID: String,
        keys: JSON,
        peerKey: String,
        method: String,
        askOwner: Bool,
        idToken: String) async throws -> String
    {
        let path = try "/v2/auros/\(Self.segment(auroID))/enroll-requests"
        var body: [String: JSON] = ["keys": keys, "peerKey": .string(peerKey), "method": .string(method)]
        if askOwner { body["askOwner"] = .bool(true) }
        let data = try await self.discovery.call(
            "POST",
            path,
            body: JSON.object(body).encoded,
            bearer: idToken,
            expectedStatus: 201)
        let result = try JSON.parse(data).fields(["requestId"])
        return try path + "/" + Self.segment(result["requestId"]!.text())
    }

    @available(macOS 26, iOS 26, watchOS 26, tvOS 26, visionOS 26, *)
    func withdraw(path: String, stagedID: UUID? = nil) async throws -> Never {
        _ = try await self.discovery.call(
            "POST", path + "/cancel", body: JSON.object([:]).encoded, bearer: self.session.token, expectedStatus: 204)
        throw OIDV2Enrollment.Withdrawn(stagedID: stagedID)
    }

    func submit(path: String, proof: JSON) async throws {
        _ = try await self.discovery.call(
            "POST",
            path + "/proof",
            body: JSON.object(["proof": proof]).encoded,
            bearer: self.session.token,
            expectedStatus: 204)
    }

    @available(macOS 26, iOS 26, watchOS 26, tvOS 26, visionOS 26, *)
    func poll(
        path: String,
        deadline: Int64,
        expected: JSON?,
        gateway: String,
        stagedID: UUID? = nil,
        withdrawing: @Sendable () -> Bool) async throws -> JSON
    {
        while true {
            try self.check(deadline)
            if withdrawing() { try await self.withdraw(path: path, stagedID: stagedID) }
            let data = try await self.discovery.call("GET", path, bearer: self.session.token, expectedStatus: 200)
            try self.check(deadline)
            let state = try JSON.parse(data).fields(
                [], optional: ["request", "gatewaySignature", "proofAccepted", "result"])
            if let accepted = state["proofAccepted"], accepted != .bool(expected != nil) {
                throw OIDNodeEnrollmentError.notAdmitted
            }
            if let expected {
                if let request = state["request"], request.encoded != expected.encoded {
                    throw OIDNodeEnrollmentError.notAdmitted
                }
                if let result = state["result"] { return result }
            } else {
                guard state["result"] == nil else { throw OIDNodeEnrollmentError.notAdmitted }
                if let request = state["request"] {
                    let key = try MLDSA87.PublicKey(rawRepresentation: OIDNodeIdentity.decodeBase64URL(
                        gateway, count: 2592))
                    let message = Data("o/enrollment-challenge/v2\0".utf8) + request.encoded
                    guard let signature = try state["gatewaySignature"]?.text() else {
                        throw OIDNodeEnrollmentError.badSignature
                    }
                    let bytes = try OIDNodeIdentity.decodeBase64URL(signature, count: 4627)
                    guard key.isValidSignature(bytes, for: message) else {
                        throw OIDNodeEnrollmentError.badSignature
                    }
                    return request
                }
            }
            try await self.wait()
        }
    }

    static func segment(_ value: String) throws -> String {
        guard OIDNodeEnrollmentLink.matches(value, "^[a-zA-Z0-9_-]{1,256}$") else {
            throw OIDNodeEnrollmentError.malformed
        }
        return value
    }
}
