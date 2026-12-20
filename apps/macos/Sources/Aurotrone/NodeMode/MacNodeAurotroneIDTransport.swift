import Foundation
import OKit
import Synchronization

/// Restart inputs select the existing enrollment and identity, never grant a dial.
struct MacNodeOIDTarget: Sendable {
    let hostname: String
    let enrollmentID: UUID
    let databaseURL: URL
    let identityStore: any OIDNodeIdentityStore
    let clawID: String?
    let discoveryOrigin: URL?

    init(
        hostname: String,
        enrollmentID: UUID,
        databaseURL: URL,
        identityStore: any OIDNodeIdentityStore,
        clawID: String? = nil,
        discoveryOrigin: URL? = nil)
    {
        self.hostname = hostname
        self.enrollmentID = enrollmentID
        self.databaseURL = databaseURL
        self.identityStore = identityStore
        self.clawID = clawID
        self.discoveryOrigin = discoveryOrigin
    }

    func restoreV2(in store: OIDNodeNativeTrustStore) async throws
        -> (clawID: String, origin: URL, credential: OIDV2Credential)?
    {
        guard self.clawID != nil || self.discoveryOrigin != nil else { return nil }
        guard let clawID, let discoveryOrigin else { throw OIDNodeEnrollmentError.invalidIdentity }
        let credential = try await OIDV2Credential.restore(
            enrollmentID: self.enrollmentID,
            hostname: self.hostname,
            clawID: clawID,
            discoveryOrigin: discoveryOrigin,
            store: store)
        guard credential.isNode else { throw OIDNodeEnrollmentError.invalidIdentity }
        return (clawID, discoveryOrigin, credential)
    }

    func matches(_ other: Self) -> Bool {
        self.enrollmentID == other.enrollmentID && self.hostname == other.hostname &&
            self.clawID == other.clawID && self.discoveryOrigin == other.discoveryOrigin
    }
}

/// Synchronous guard shared with SQLite while the coordinator retires a route.
final class MacNodeOIDRouteAuthority: Sendable {
    private let current = Mutex(true)

    func revoke() {
        self.current.withLock { $0 = false }
    }

    func check() throws {
        try Task.checkCancellation()
        guard self.current.withLock({ $0 }) else { throw CancellationError() }
    }
}

/// Resources for one node route. The node coordinator owns their lifetime; operator
/// connections never receive this session or the node's identity.
final class MacNodeOIDTransport: Sendable {
    let logicalOrigin: URL
    let clawID: String
    let sessionBox: WebSocketSessionBox
    let workerGatewayURL: String
    private let tunnel: OIDNodeTunnel
    private let bridge: MacNodeOIDBridge
    private let trustStore: OIDNodeNativeTrustStore

    private init(
        logicalOrigin: URL,
        clawID: String,
        tunnel: OIDNodeTunnel,
        bridge: MacNodeOIDBridge,
        trustStore: OIDNodeNativeTrustStore)
    {
        self.logicalOrigin = logicalOrigin
        self.clawID = clawID
        self.trustStore = trustStore
        self.tunnel = tunnel
        self.bridge = bridge
        self.workerGatewayURL = bridge.gatewayURL
        self.sessionBox = WebSocketSessionBox(session: OIDNodeWebSocketSession(
            tunnel: tunnel, logicalOrigin: logicalOrigin))
    }

    static func prepare(
        selection: MacNodeOIDTarget,
        authority: MacNodeOIDRouteAuthority,
        onInvalidated: @escaping @Sendable () -> Void,
        onRetired: @escaping @Sendable (OIDNodeEnrollmentError) -> Void) async throws
        -> MacNodeOIDTransport
    {
        guard let origin = URL(string: "wss://\(selection.hostname)/") else {
            throw OIDNodeEnrollmentError.wrongHost
        }
        let store = OIDNodeNativeTrustStore(
            databaseURL: selection.databaseURL,
            enrollmentID: selection.enrollmentID,
            assertCurrent: { try authority.check() })
        do {
            let (clawID, tunnel) = try await self.prepareTunnel(
                selection: selection,
                trustStore: store,
                authority: authority,
                onInvalidated: onInvalidated,
                onRetired: onRetired)
            do {
                if selection.clawID != nil { try await tunnel.authenticate() }
                try authority.check()
                let bridge = try await MacNodeOIDBridge.start(
                    tunnel: tunnel,
                    logicalOrigin: origin,
                    onUnexpectedStop: onInvalidated)
                do {
                    try authority.check()
                } catch {
                    await bridge.shutdown()
                    throw error
                }
                return MacNodeOIDTransport(
                    logicalOrigin: origin,
                    clawID: clawID,
                    tunnel: tunnel,
                    bridge: bridge,
                    trustStore: store)
            } catch {
                await tunnel.shutdown()
                throw error
            }
        } catch {
            await store.close()
            throw error
        }
    }

    private static func prepareTunnel(
        selection: MacNodeOIDTarget,
        trustStore: OIDNodeNativeTrustStore,
        authority: MacNodeOIDRouteAuthority,
        onInvalidated: @escaping @Sendable () -> Void,
        onRetired: @escaping @Sendable (OIDNodeEnrollmentError) -> Void) async throws
        -> (String, OIDNodeTunnel)
    {
        let hostname = selection.hostname
        if let v2 = try await selection.restoreV2(in: trustStore) {
            try authority.check()
            let endpoint = try await OIDNodeNativeEndpoint.bind(
                identity: v2.credential.identity, relayURL: v2.credential.relayURL)
            let discovery = OIDDiscoveryAccount(origin: v2.origin)
            return (v2.clawID, self.makeV2Tunnel(
                endpoint: endpoint,
                relayURL: v2.credential.relayURL,
                authority: authority,
                verifiedChannel: {
                    try await v2.credential.resolveNodeChannel(
                        discovery: discovery, assertCurrent: { try authority.check() })
                },
                onRetired: onRetired))
        }
        guard let enrollment = try await trustStore.savedEnrollment(hostname: hostname),
              enrollment.enrollmentID == selection.enrollmentID
        else { throw OIDNodeEnrollmentError.notAdmitted }
        let identity = try await OIDNodeIdentity.loadOrCreate(store: selection.identityStore)
        let client = OIDNodeEnrollmentClient(trustStore: trustStore)
        let target: OIDNodeTrustTarget
        do {
            target = try await client.refresh(hostname: hostname, enrollment: enrollment, identity: identity)
        } catch OIDNodeEnrollmentError.ownerReset {
            onRetired(.ownerReset)
            throw OIDNodeEnrollmentError.ownerReset
        }
        try authority.check()
        let endpoint = try await OIDNodeNativeEndpoint.bind(identity: identity, relayURL: target.relayURL)
        let tunnel = self.makeTunnel(
            endpoint: endpoint,
            relayURL: target.relayURL,
            verifiedTarget: {
                let refreshed = try await client.refresh(hostname: hostname, enrollment: enrollment, identity: identity)
                return (refreshed.serverKey, refreshed.relayURL)
            },
            onInvalidated: onInvalidated,
            onOwnerReset: { onRetired(.ownerReset) })
        return (target.state.clawID, tunnel)
    }

    static func makeV2Tunnel(
        endpoint: any OIDNodeEndpoint,
        relayURL: URL,
        authority: MacNodeOIDRouteAuthority,
        verifiedChannel: @escaping @Sendable () async throws -> OIDV2Channel,
        onRetired: @escaping @Sendable (OIDNodeEnrollmentError) -> Void) -> OIDNodeTunnel
    {
        OIDNodeTunnel(
            endpoint: endpoint,
            verifiedChannel: {
                try authority.check()
                do {
                    let channel = try await verifiedChannel()
                    try authority.check()
                    return channel
                } catch let error as OIDNodeEnrollmentError {
                    try authority.check()
                    let reason: OIDNodeEnrollmentError
                    switch error {
                    case .ownerReset, .notAdmitted:
                        reason = error
                    case .discoveryRejected(403), .discoveryRejected(404), .discoveryRejected(410):
                        reason = .notAdmitted
                    default:
                        throw error
                    }
                    onRetired(reason)
                    throw reason
                } catch is URLError {
                    try authority.check()
                    throw OIDNodeEnrollmentError.unavailable
                }
            }, relayURL: relayURL)
    }

    static func makeTunnel(
        endpoint: any OIDNodeEndpoint,
        relayURL: URL,
        verifiedTarget: @escaping @Sendable () async throws -> (serverKey: String, relayURL: URL),
        onInvalidated: @escaping @Sendable () -> Void,
        onOwnerReset: @escaping @Sendable () -> Void = {}) -> OIDNodeTunnel
    {
        OIDNodeTunnel(
            endpoint: endpoint,
            verifiedServerKey: {
                let refreshed: (serverKey: String, relayURL: URL)
                do { refreshed = try await verifiedTarget() } catch {
                    if error as? OIDNodeEnrollmentError == .ownerReset { onOwnerReset() }
                    throw error
                }
                // The endpoint and tunnel bind one relay; the coordinator must replace both.
                guard refreshed.relayURL == relayURL else {
                    onInvalidated()
                    throw OIDNodeTransportError.closed
                }
                return refreshed.serverKey
            }, relayURL: relayURL)
    }

    func shutdown() async {
        // Release upstream reads before draining the local bridge's accepted handlers.
        await self.tunnel.shutdown()
        await self.bridge.shutdown()
        await self.trustStore.close()
    }
}
