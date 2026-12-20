import Foundation

public enum OIDDeviceRouteError: LocalizedError, Sendable, Equatable {
    /// The person's sign-in ended and only a new sign-in restores it.
    case signInRequired
    /// The saved sign-in could not be renewed right now; a later check retries it.
    case renewalUnavailable
    /// This device has no saved verification for the claw.
    case trustUnavailable

    public var errorDescription: String? {
        switch self {
        case .signInRequired:
            "Your Aurotrone ID sign-in has ended. Sign in again to reconnect to your claw."
        case .renewalUnavailable:
            "Aurotrone ID can't be reached right now. Aurotrone keeps trying and reconnects when it can."
        case .trustUnavailable:
            "This device's saved connection to your claw is incomplete. Set up the connection again."
        }
    }
}

public enum OIDDeviceRoute {
    /// A Discovery session with this many seconds or fewer left is not used to re-read the claw.
    public static let minimumSessionLifetime: Int64 = 60

    /// Verifies the claw for this device. A node signs the descriptor read itself; otherwise
    /// `session` is asked for the person's Discovery session, which it may renew first. It throws
    /// when the session can't be had right now; nil means the sign-in ended.
    public static func refresh(
        hostname: String,
        discoveryOrigin: URL,
        peer: OIDNodeIdentity,
        admission: OIDAdmission,
        node: OIDNodeIdentity?,
        session: () async throws -> OIDDiscoverySession?,
        store: any OIDNodeTrustStore,
        http: any OIDNodeEnrollmentHTTP = OIDNodeEnrollmentURLSession(),
        now: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970) }) async throws
        -> OIDNodeTrustTarget
    {
        guard let previous = try await store.load(hostname: hostname) else {
            throw OIDDeviceRouteError.trustUnavailable
        }
        var response: Data?
        if let node {
            let path = "/v1/claws/\(previous.clawID)/node/descriptor"
            if let url = URL(string: path, relativeTo: discoveryOrigin)?.absoluteURL {
                var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
                request.httpMethod = "GET"
                try request.setValue(
                    OIDNodeEnrollmentClient.discoverySignature(
                        identity: node, method: "GET", path: path, body: Data(), now: now()),
                    forHTTPHeaderField: "o-signature")
                let result = try await http.send(request)
                if (200...299).contains(result.status) { response = result.body }
            }
        }
        if response == nil {
            guard let session = try await session(),
                  session.expiresAt > now() + Self.minimumSessionLifetime
            else { throw OIDDeviceRouteError.signInRequired }
            do {
                response = try await OIDDiscoveryAccount(origin: discoveryOrigin, http: http, now: now)
                    .descriptorAndSnapshot(session, clawID: previous.clawID)
            } catch OIDNodeEnrollmentError.discoveryRejected(404) where admission == .member {
                throw OIDNodeEnrollmentError.notAdmitted
            }
        }
        try Task.checkCancellation()
        let assessment = try OIDNodeTrust.assessDevice(
            response: response!,
            hostname: hostname,
            pin: (previous.clawID, previous.rootFingerprint),
            discoveryOrigin: discoveryOrigin,
            listed: (peer.peerKey, admission),
            previous: previous,
            now: now())
        if let observation = assessment.observation {
            try await store.observe(hostname: hostname, state: observation)
        }
        let target = try assessment.verdict.get()
        try await store.commit(target)
        return target
    }
}
