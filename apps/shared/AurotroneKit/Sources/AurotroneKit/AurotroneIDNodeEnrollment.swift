import CryptoKit
import Foundation

public struct OIDNodeEnrollmentHTTPResponse: Sendable {
    public let status: Int
    public let body: Data
    public init(status: Int, body: Data) {
        self.status = status
        self.body = body
    }
}

public protocol OIDNodeEnrollmentHTTP: Sendable {
    func send(_ request: URLRequest) async throws -> OIDNodeEnrollmentHTTPResponse
}

public struct OIDNodeEnrollmentURLSession: OIDNodeEnrollmentHTTP {
    public init() {}

    public func send(_ request: URLRequest) async throws -> OIDNodeEnrollmentHTTPResponse {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.urlCredentialStorage = nil
        configuration.urlCache = nil
        configuration.timeoutIntervalForRequest = 15
        configuration.timeoutIntervalForResource = 15
        let session = URLSession(configuration: configuration, delegate: RedirectRefusal(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (bytes, response) = try await session.bytes(for: request)
        guard let http = response as? HTTPURLResponse else { throw OIDNodeEnrollmentError.unavailable }
        guard !(300...399).contains(http.statusCode) else { throw OIDNodeEnrollmentError.redirect }
        guard response.expectedContentLength <= 1_048_576 else { throw OIDNodeEnrollmentError.responseTooLarge }
        var data = Data()
        for try await byte in bytes {
            try Task.checkCancellation()
            guard data.count < 1_048_576 else { throw OIDNodeEnrollmentError.responseTooLarge }
            data.append(byte)
        }
        return .init(status: http.statusCode, body: data)
    }

    private final class RedirectRefusal: NSObject, URLSessionTaskDelegate, Sendable {
        func urlSession(
            _ session: URLSession,
            task: URLSessionTask,
            willPerformHTTPRedirection response: HTTPURLResponse,
            newRequest request: URLRequest,
            completionHandler: @escaping @Sendable (URLRequest?) -> Void)
        {
            completionHandler(nil)
        }
    }
}

public struct OIDNodeEnrollmentClient: Sendable {
    private let http: any OIDNodeEnrollmentHTTP
    private let trustStore: any OIDNodeTrustStore
    private let now: @Sendable () -> Int64
    private let sleep: @Sendable (UInt64) async throws -> Void

    public init(
        http: any OIDNodeEnrollmentHTTP = OIDNodeEnrollmentURLSession(),
        trustStore: any OIDNodeTrustStore,
        now: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970) },
        sleep: @escaping @Sendable (UInt64) async throws -> Void = { try await Task.sleep(nanoseconds: $0) })
    {
        self.http = http
        self.trustStore = trustStore
        self.now = now
        self.sleep = sleep
    }

    public func enroll(
        joinLink: String,
        discoveryOrigin: String,
        identity: OIDNodeIdentity,
        description: OIDNodeEnrollmentDescription,
        onVerificationCode: @escaping @Sendable (String) async -> Void) async throws
    -> OIDNodeTrustTarget {
        let origin = try OIDNodeEnrollmentLink.discoveryOrigin(discoveryOrigin)
        return try await withThrowingTaskGroup(of: OIDNodeTrustTarget.self) { group in
            group.addTask {
                try await self.run(
                    joinLink: joinLink,
                    origin: origin,
                    identity: identity,
                    description: description,
                    onVerificationCode: onVerificationCode)
            }
            group.addTask {
                try await Task.sleep(for: .seconds(3600))
                throw OIDNodeEnrollmentError.timeout
            }
            defer { group.cancelAll() }
            guard let result = try await group.next() else { throw OIDNodeEnrollmentError.unavailable }
            return result
        }
    }

    public func refresh(
        hostname: String,
        enrollment: OIDNodeSavedEnrollment,
        identity: OIDNodeIdentity) async throws -> OIDNodeTrustTarget
    {
        try Task.checkCancellation()
        guard identity.peerKey == enrollment.peerKey else { throw OIDNodeEnrollmentError.invalidIdentity }
        guard let previous = try await trustStore.load(hostname: hostname) else {
            throw OIDNodeEnrollmentError.notAdmitted
        }
        let response = try await call(
            origin: enrollment.discoveryOrigin,
            auroID: previous.auroID,
            identity: identity,
            mail: nil)
        guard (200...299).contains(response.status) else {
            throw OIDNodeEnrollmentError.discoveryRejected(response.status)
        }
        let assessment = try OIDNodeTrust.assessRefresh(
            response: response.body,
            hostname: hostname,
            discoveryOrigin: enrollment.discoveryOrigin,
            peerKey: identity.peerKey,
            previous: previous,
            now: self.now())
        return try await self.persist(assessment, hostname: hostname)
    }

    private func persist(_ assessment: OIDNodeTrustAssessment, hostname: String) async throws
    -> OIDNodeTrustTarget {
        try Task.checkCancellation()
        if let observation = assessment.observation {
            try await self.trustStore.observe(hostname: hostname, state: observation)
            try Task.checkCancellation()
        }
        let target = try assessment.verdict.get()
        try await self.trustStore.commit(target)
        try Task.checkCancellation()
        return target
    }

    private func run(
        joinLink: String,
        origin: URL,
        identity: OIDNodeIdentity,
        description: OIDNodeEnrollmentDescription,
        onVerificationCode: @Sendable (String) async -> Void) async throws -> OIDNodeTrustTarget
    {
        var link = try OIDNodeEnrollmentLink(joinLink)
        try Task.checkCancellation()
        let redemption = try Self.redemption(link: &link, identity: identity, description: description, now: self.now())
        await onVerificationCode(Self.verificationCode(link: link, peerKey: identity.peerKey, description: description))
        let body = OIDCanonicalJSON.object([
            "to": .string("gateway"),
            "payload": .object(["kind": .string("node_redemption"), "redemption": redemption]),
        ]).encoded
        try await self.deliverRedemption(body, origin: origin, auroID: link.auroID, identity: identity)
        var delay: UInt64 = 1
        let started = self.now()
        while true {
            try Task.checkCancellation()
            guard self.now() - started < 3600 else { throw OIDNodeEnrollmentError.timeout }
            let response = try await call(origin: origin, auroID: link.auroID, identity: identity, mail: nil)
            if (200...299).contains(response.status) {
                try await self.trustStore.prepareEnrollment(.init(
                    hostname: link.hostname,
                    auroID: link.auroID,
                    rootFingerprint: link.rootFingerprint,
                    discoveryOrigin: origin,
                    response: response.body,
                    now: self.now()))
                let previous = try await self.trustStore.load(hostname: link.hostname)
                let assessment = try OIDNodeTrust.assess(
                    response: response.body,
                    link: link,
                    discoveryOrigin: origin,
                    peerKey: identity.peerKey,
                    previous: previous,
                    now: self.now())
                return try await self.persist(assessment, hostname: link.hostname)
            }
            guard [403, 404, 429, 503].contains(response.status) else {
                throw OIDNodeEnrollmentError.discoveryRejected(response.status)
            }
            let retry = Self.retryAfter(response.body)
            let wait = max(delay, retry)
            guard wait < 3600, self.now() - started + Int64(wait) < 3600 else {
                throw OIDNodeEnrollmentError.timeout
            }
            try await self.sleep(wait * 1_000_000_000)
            delay = min(delay * 2, 15)
        }
    }

    private func deliverRedemption(
        _ body: Data,
        origin: URL,
        auroID: String,
        identity: OIDNodeIdentity) async throws
    {
        var delay: UInt64 = 1
        for attempt in 0..<5 {
            var retry: UInt64 = 0
            do {
                let response = try await call(origin: origin, auroID: auroID, identity: identity, mail: body)
                if (200...299).contains(response.status) { return }
                guard [429, 503].contains(response.status), attempt < 4 else {
                    throw OIDNodeEnrollmentError.discoveryRejected(response.status)
                }
                retry = Self.retryAfter(response.body)
            } catch let error as URLError {
                guard [
                    .timedOut,
                    .networkConnectionLost,
                    .notConnectedToInternet,
                    .cannotFindHost,
                    .cannotConnectToHost,
                    .dnsLookupFailed,
                ].contains(error.code), attempt < 4
                else { throw error }
            }
            try Task.checkCancellation()
            let wait = max(delay, retry)
            guard wait < 3600 else { throw OIDNodeEnrollmentError.timeout }
            try await self.sleep(wait * 1_000_000_000)
            delay *= 2
        }
    }

    private func call(origin: URL, auroID: String, identity: OIDNodeIdentity, mail: Data?) async throws
    -> OIDNodeEnrollmentHTTPResponse {
        let path = "/v1/auros/\(auroID)/" + (mail == nil ? "node/descriptor" : "mailbox/node")
        guard let url = URL(string: path, relativeTo: origin)?.absoluteURL else {
            throw OIDNodeEnrollmentError.invalidLink
        }
        let method = mail == nil ? "GET" : "POST"
        let body = mail ?? Data()
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.httpMethod = method
        request.httpBody = mail
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        try request.setValue(
            Self.discoverySignature(identity: identity, method: method, path: path, body: body, now: self.now()),
            forHTTPHeaderField: "o-signature")
        try Task.checkCancellation()
        let result = try await http.send(request)
        try Task.checkCancellation()
        guard result.body.count <= 1_048_576 else { throw OIDNodeEnrollmentError.responseTooLarge }
        guard !(300...399).contains(result.status) else { throw OIDNodeEnrollmentError.redirect }
        return result
    }

    static func redemption(
        link: inout OIDNodeEnrollmentLink,
        identity: OIDNodeIdentity,
        description: OIDNodeEnrollmentDescription,
        now: Int64) throws -> OIDCanonicalJSON
    {
        let parts: [String: OIDCanonicalJSON] = [
            "auro_id": .string(link.auroID),
            "invite_id": .string(link.inviteID),
            "peer_key": .string(identity.peerKey),
        ]
        let proofKey = link.consumeSecret { secret in
            HKDF<SHA256>.deriveKey(
                inputKeyMaterial: SymmetricKey(data: secret),
                salt: Data("o/invite/v1".utf8),
                info: Data("proof-key".utf8),
                outputByteCount: 32)
        }
        let proof = HMAC<SHA256>.authenticationCode(
            for: Data("o/node-invite-proof/v1\0".utf8) +
                OIDCanonicalJSON.object(parts).encoded,
            using: proofKey)
        var fields = parts
        fields["proof"] = .string(OIDNodeIdentity.hex(proof))
        fields["description"] = description.json
        fields["requested_at"] = .integer(now)
        let body = OIDCanonicalJSON.object(fields)
        let signature = try identity.sign(Data("o/NodeRedemption/v1\0".utf8) + body.encoded)
        return .object([
            "v": .integer(1),
            "type": .string("NodeRedemption"),
            "body": body,
            "signer": .string(identity.signingKey),
            "alg": .string("ed25519"),
            "sig": .string(OIDNodeIdentity.base64URL(signature)),
        ])
    }

    static func verificationCode(
        link: OIDNodeEnrollmentLink,
        peerKey: String,
        description: OIDNodeEnrollmentDescription) -> String
    {
        let parts = OIDCanonicalJSON.object([
            "auro_id": .string(link.auroID),
            "invite_id": .string(link.inviteID),
            "peer_key": .string(peerKey),
            "description": description.json,
        ])
        let digest = SHA256.hash(data: Data("o/node-verification-code/v1\0".utf8) + parts.encoded)
        let number = digest.prefix(4).reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
        return String(format: "%06u", number % 1_000_000)
    }

    static func discoverySignature(
        identity: OIDNodeIdentity,
        method: String,
        path: String,
        body: Data,
        now: Int64) throws -> String
    {
        let parts = OIDCanonicalJSON.object([
            "body_sha256": .string(OIDNodeIdentity.hex(SHA256.hash(data: body))),
            "method": .string(method.uppercased()),
            "path": .string(path),
            "ts": .integer(now),
        ])
        let signature = try identity.sign(Data("o/discovery-request/v1\0".utf8) + parts.encoded)
        return "keyid=\(identity.signingKey),ts=\(now),sig=\(OIDNodeIdentity.base64URL(signature))"
    }

    private static func retryAfter(_ data: Data) -> UInt64 {
        struct Failure: Decodable {
            struct Details: Decodable { let retry_after: Double? }
            let error: Details
        }
        guard let failure = try? JSONDecoder().decode(Failure.self, from: data),
              let seconds = failure.error.retry_after, seconds.isFinite, seconds > 0 else { return 0 }
        return UInt64(min(seconds.rounded(.up), 3600))
    }
}
