import Foundation
import OKit

/// This Mac as an Aurotrone ID device of one auro. Preferences select it; D, W and W_node live in
/// their own Keychain items and the pin and restart inputs in the native trust store.
struct MacOIDDevice: Equatable {
    enum Approval: String { case device, recoveryKit, invite, recoveryV2 }

    let hostname: String
    let auroID: String
    let discoveryOrigin: URL
    /// Selects D, W and the device's trust row.
    var deviceEnrollmentID: UUID
    /// Selects W_node and its trust row while this Mac runs tools for the auro.
    var nodeEnrollmentID: UUID?
    let approvedWith: Approval
    /// The invite's role when this Mac joined as a member; nil for an owner device. Members have
    /// no node and none of the owner's device actions.
    var memberRole: String?
    /// The Aurotrone ID account a member device joined for. Only its Discovery session can tell that
    /// the auro no longer lists this member; another account's session is asked to sign in again.
    var memberAccountID: String?
    var ownerAccountID: String?

    func sameOperator(as other: Self) -> Bool {
        var candidate = other
        candidate.nodeEnrollmentID = self.nodeEnrollmentID
        return candidate == self
    }

    var admission: OIDAdmission {
        self.memberRole == nil ? .owner : .member
    }
}

enum MacOIDSignInAgainError: Error, Equatable {
    case differentAccount(auro: String)
}

/// A member join waiting for an owner's approval. D and W are already in the Keychain under
/// `deviceEnrollmentID`; the redemption is with the auro's Gateway.
struct MacOIDPendingJoin: Equatable {
    let hostname: String
    let auroID: String
    let rootFingerprint: String
    let discoveryOrigin: URL
    let deviceEnrollmentID: UUID
    /// The Aurotrone ID account the request was sent for; another account's sign-in does not resume it.
    let accountID: String
    let requestedAt: Date
    var comparisonCode: String?

    /// A redemption no owner decided on expires at the Gateway after seven days.
    func expired(now: Date = Date()) -> Bool {
        now.timeIntervalSince(self.requestedAt) >= 7 * 86400
    }
}

/// Owns which auro this Mac is an owner or member device of, its Discovery session and the Keychain keys.
/// The node worker only ever receives W_node through the node coordinator's selection.
@MainActor
final class MacOIDDeviceStore {
    static let shared = MacOIDDeviceStore(
        defaults: AppDefaults.standard,
        databaseURL: MacNodeOIDSelectionStore.shared.databaseURL)

    private var localRemoval: UUID?
    private var signingIn: Task<Void, Error>?
    private var rejectedAccount = false
    private let defaults: UserDefaults
    private let removalKey = "o.mac.AurotroneID.lastRemoval"
    private let pendingKey = "o.mac.AurotroneID.pendingJoin"
    private let key = "o.mac.AurotroneID.device"
    let databaseURL: URL

    private let sessionStorage: any OIDSessionStorage
    private let renewal: OIDSessionRenewal?
    let http: any OIDNodeEnrollmentHTTP

    init(
        defaults: UserDefaults,
        databaseURL: URL,
        sessionStorage: any OIDSessionStorage = OIDSessionKeychainStore(
            service: AppProfile.current.keychainService(base: "ai.o.aurotrone-id-session")),
        configuration: MacOIDConfiguration? = .current(),
        http: any OIDNodeEnrollmentHTTP = OIDNodeEnrollmentURLSession())
    {
        self.defaults = defaults
        self.databaseURL = databaseURL
        self.sessionStorage = sessionStorage
        self.http = http
        self.renewal = configuration.map {
            OIDSessionRenewal(
                storage: sessionStorage,
                issuer: OIDIssuer(issuer: $0.issuer, clientID: $0.clientID, http: http),
                discovery: OIDDiscoveryAccount(origin: $0.discoveryOrigin, http: http))
        }
    }

    private let pendingRecoveryKey = "o.mac.AurotroneID.pendingRecovery"

    func load() -> MacOIDDevice? {
        self.readDevice(self.key)
    }

    func pendingRecovery() -> MacOIDDevice? {
        guard let pending = self.readDevice(self.pendingRecoveryKey), pending.approvedWith == .recoveryV2,
              pending.deviceEnrollmentID != self.load()?.deviceEnrollmentID else { return nil }
        return pending
    }

    func stageRecovery(_ device: MacOIDDevice, replacing previousID: UUID? = nil) throws {
        try Task.checkCancellation()
        let pending = self.pendingRecovery()
        guard device.approvedWith == .recoveryV2, pending?.deviceEnrollmentID == previousID,
              device.deviceEnrollmentID != previousID else { throw OIDNodeEnrollmentError.notAdmitted }
        if let pending {
            guard pending.hostname == device.hostname, pending.auroID == device.auroID,
                  pending.discoveryOrigin == device.discoveryOrigin
            else { throw OIDNodeEnrollmentError.notAdmitted }
        }
        self.writeDevice(device, key: self.pendingRecoveryKey)
        if let previousID { OIDV2Credential.forget(enrollmentID: previousID) }
    }

    func clearPendingRecovery(_ id: UUID) {
        guard self.readDevice(self.pendingRecoveryKey)?.deviceEnrollmentID == id else { return }
        self.defaults.removeObject(forKey: self.pendingRecoveryKey)
        if self.load()?.deviceEnrollmentID != id { OIDV2Credential.forget(enrollmentID: id) }
    }

    private func readDevice(_ key: String) -> MacOIDDevice? {
        guard let fields = self.defaults.dictionary(forKey: key) as? [String: String],
              let hostname = fields["hostname"], let auroID = fields["auroID"],
              let origin = fields["discoveryOrigin"].flatMap(URL.init(string:)),
              let device = fields["deviceEnrollmentID"].flatMap(UUID.init(uuidString:)),
              let approval = fields["approvedWith"].flatMap(MacOIDDevice.Approval.init(rawValue:))
        else { return nil }
        return .init(
            hostname: hostname,
            auroID: auroID,
            discoveryOrigin: origin,
            deviceEnrollmentID: device,
            nodeEnrollmentID: fields["nodeEnrollmentID"].flatMap(UUID.init(uuidString:)),
            approvedWith: approval,
            memberRole: fields["memberRole"],
            memberAccountID: fields["memberAccountID"],
            ownerAccountID: fields["ownerAccountID"])
    }

    func requiresV2(hostname: String, auroID: String) -> Bool {
        self.v2Devices.contains { $0.hostname == hostname || $0.auroID == auroID }
    }

    var holdsV2: Bool {
        !self.v2Devices.isEmpty
    }

    private var v2Devices: [MacOIDDevice] {
        [self.load(), self.pendingRecovery()].compactMap(\.self).filter { $0.approvedWith == .recoveryV2 }
    }

    func save(_ device: MacOIDDevice?) {
        guard let device else {
            self.defaults.removeObject(forKey: self.key)
            return
        }
        self.writeDevice(device, key: self.key)
        self.clearRemoval()
    }

    private func writeDevice(_ device: MacOIDDevice, key: String) {
        var fields = [
            "hostname": device.hostname,
            "auroID": device.auroID,
            "discoveryOrigin": device.discoveryOrigin.absoluteString,
            "deviceEnrollmentID": device.deviceEnrollmentID.uuidString,
            "approvedWith": device.approvedWith.rawValue,
        ]
        fields["nodeEnrollmentID"] = device.nodeEnrollmentID?.uuidString
        fields["memberRole"] = device.memberRole
        fields["memberAccountID"] = device.memberAccountID
        fields["ownerAccountID"] = device.ownerAccountID
        self.defaults.set(fields, forKey: key)
    }

    func pendingJoin() -> MacOIDPendingJoin? {
        guard let fields = self.defaults.dictionary(forKey: self.pendingKey),
              let hostname = fields["hostname"] as? String, let auroID = fields["auroID"] as? String,
              let root = fields["rootFingerprint"] as? String,
              let origin = (fields["discoveryOrigin"] as? String).flatMap(URL.init(string:)),
              let device = (fields["deviceEnrollmentID"] as? String).flatMap(UUID.init(uuidString:)),
              let account = fields["accountID"] as? String, let requested = fields["requestedAt"] as? Double
        else { return nil }
        return .init(
            hostname: hostname,
            auroID: auroID,
            rootFingerprint: root,
            discoveryOrigin: origin,
            deviceEnrollmentID: device,
            accountID: account,
            requestedAt: Date(timeIntervalSince1970: requested),
            comparisonCode: fields["comparisonCode"] as? String)
    }

    func savePendingJoin(_ join: MacOIDPendingJoin?) {
        guard let join else {
            self.defaults.removeObject(forKey: self.pendingKey)
            return
        }
        var fields: [String: Any] = [
            "hostname": join.hostname, "auroID": join.auroID, "rootFingerprint": join.rootFingerprint,
            "discoveryOrigin": join.discoveryOrigin.absoluteString,
            "deviceEnrollmentID": join.deviceEnrollmentID.uuidString, "accountID": join.accountID,
            "requestedAt": join.requestedAt.timeIntervalSince1970,
        ]
        fields["comparisonCode"] = join.comparisonCode
        self.defaults.set(fields, forKey: self.pendingKey)
    }

    struct PendingNode {
        let id: UUID
        let origin: URL
        let join: OIDV2Join
    }

    private func pendingNodeKey(owner: UUID?) -> String {
        owner.map { "o.mac.AurotroneID.pendingTools." + $0.uuidString } ?? "o.mac.AurotroneID.pendingNode"
    }

    func stageNode(_ node: PendingNode, owner: UUID? = nil) throws {
        let key = self.pendingNodeKey(owner: owner)
        let current = self.defaults.dictionary(forKey: key)?["id"] as? String
        guard current == nil || current == node.id.uuidString else { throw OIDNodeEnrollmentError.notAdmitted }
        try node.join.savePending(id: node.id, origin: node.origin)
        self.defaults.set(["id": node.id.uuidString, "origin": node.origin.absoluteString], forKey: key)
    }

    func pendingNode(owner: UUID? = nil) throws -> PendingNode? {
        let key = self.pendingNodeKey(owner: owner)
        guard let fields = self.defaults.dictionary(forKey: key) as? [String: String],
              let id = fields["id"].flatMap(UUID.init(uuidString:)), let text = fields["origin"] else { return nil }
        let origin = try OIDNodeEnrollmentLink.discoveryOrigin(text)
        let join = try OIDV2Join.resume(id: id, origin: origin)
        _ = try join.nodeDescription()
        return .init(id: id, origin: origin, join: join)
    }

    func clearPendingNode(_ id: UUID, owner: UUID? = nil) {
        let key = self.pendingNodeKey(owner: owner)
        guard self.defaults.dictionary(forKey: key)?["id"] as? String == id.uuidString else { return }
        self.defaults.removeObject(forKey: key)
        OIDV2Join.forgetPending(id: id)
    }

    func movePendingTools(from previous: UUID, to next: UUID) {
        let key = self.pendingNodeKey(owner: previous)
        guard let fields = self.defaults.dictionary(forKey: key) else { return }
        self.defaults.set(fields, forKey: self.pendingNodeKey(owner: next))
        self.defaults.removeObject(forKey: key)
    }

    func lastRemoval() -> MacOIDRemoval? {
        guard let fields = self.defaults.dictionary(forKey: self.removalKey),
              let hostname = fields["hostname"] as? String,
              let timestamp = fields["timestamp"] as? Double,
              let origin = (fields["origin"] as? String).flatMap(MacOIDRemoval.Origin.init(rawValue:))
        else { return nil }
        return .init(
            hostname: hostname,
            date: Date(timeIntervalSince1970: timestamp),
            origin: origin,
            member: fields["member"] as? Bool ?? false)
    }

    func clearRemoval() {
        self.defaults.removeObject(forKey: self.removalKey)
    }

    /// Retain the local intent while the signed revocation and its lost-response verification run.
    func beginLocalRemoval(_ device: MacOIDDevice) {
        self.localRemoval = device.deviceEnrollmentID
    }

    func endLocalRemoval(_ device: MacOIDDevice) {
        if self.localRemoval == device.deviceEnrollmentID { self.localRemoval = nil }
    }

    /// Both local removal and a verified remote removal retire the same device-local state.
    func remove(
        _ device: MacOIDDevice,
        origin: MacOIDRemoval.Origin,
        now: Date = Date(),
        stopRoute: () -> Void = { MacOIDOperatorRoute.shared.stop() },
        deselectNode: (() -> Void)? = nil,
        forgetKeys: ((MacOIDDevice) async -> Void)? = nil,
        clearPrimary: () -> Void = { try? AppStateStore.shared.setPrimaryGateway(.clear) }) async
    {
        guard let current = self.load(), current.deviceEnrollmentID == device.deviceEnrollmentID else { return }
        let device = current
        let removal = MacOIDRemoval(
            hostname: device.hostname,
            date: now,
            origin: self.localRemoval == device.deviceEnrollmentID ? .here : origin,
            member: device.memberRole != nil)
        self.defaults.set([
            "hostname": removal.hostname, "shortName": removal.shortName,
            "timestamp": removal.date.timeIntervalSince1970, "origin": removal.origin.rawValue,
            "member": removal.member,
        ], forKey: self.removalKey)
        stopRoute()
        if let deselectNode {
            deselectNode()
        } else if let nodeID = device.nodeEnrollmentID {
            MacNodeModeCoordinator.shared.deselectOIDTarget(enrollmentID: nodeID)
        }
        if let pending = try? self.pendingNode(owner: device.deviceEnrollmentID) {
            self.clearPendingNode(pending.id, owner: device.deviceEnrollmentID)
        }
        self.save(nil)
        clearPrimary()
        if let forgetKeys {
            await forgetKeys(device)
        } else {
            await self.signOut()
            await self.forgetKeys(device)
        }
    }

    /// The node coordinator's selection for this device's W_node, if it runs tools.
    func nodeTarget(_ device: MacOIDDevice) -> MacNodeOIDTarget? {
        guard device.memberRole == nil, device.memberAccountID == nil else { return nil }
        return device.nodeEnrollmentID.map {
            MacNodeOIDTarget(
                hostname: device.hostname,
                enrollmentID: $0,
                databaseURL: self.databaseURL,
                identityStore: OIDNodeIdentityKeychainStore(enrollmentID: $0, purpose: .node),
                auroID: device.approvedWith == .recoveryV2 ? device.auroID : nil,
                discoveryOrigin: device.approvedWith == .recoveryV2 ? device.discoveryOrigin : nil)
        }
    }

    /// What the operator route dials with: W, re-verified against the pin before every dial. The
    /// node key and Discovery session are read again for each verification, so turning tools on or
    /// off, or signing in again, takes effect without replacing the route.
    func operatorEnrollment() -> MacOIDOperatorEnrollment? {
        guard let device = self.load() else { return nil }
        let databaseURL = self.databaseURL
        return .init(id: device.deviceEnrollmentID, hostname: device.hostname) {
            if device.approvedWith == .recoveryV2 {
                let store = OIDNodeNativeTrustStore(
                    databaseURL: databaseURL,
                    enrollmentID: device.deviceEnrollmentID,
                    assertCurrent: {})
                let enrolled = try await OIDV2Credential.restore(
                    enrollmentID: device.deviceEnrollmentID,
                    hostname: device.hostname,
                    auroID: device.auroID,
                    discoveryOrigin: device.discoveryOrigin,
                    store: store)
                await store.close()
                guard enrolled.matchesOperator(memberAccountID: device.memberAccountID),
                      (device.memberRole == nil) == (device.memberAccountID == nil)
                else {
                    throw OIDNodeEnrollmentError.notAdmitted
                }
                let route = await MacOIDV2Route(store: self, device: device, channel: enrolled.channel)
                return MacOIDOperatorCredential(
                    identity: enrolled.identity,
                    verifiedTarget: { (enrolled.serverKey, enrolled.relayURL) },
                    close: {},
                    verifiedChannel: { try await route.resolve() },
                    signMembership: { statement in
                        try route.requireSelected()
                        return try enrolled.channel.dashboardMembershipProof(statement)
                    })
            }
            let peer = try await OIDNodeIdentity.loadOrCreate(store: OIDNodeIdentityKeychainStore(
                enrollmentID: device.deviceEnrollmentID, purpose: .devicePeer))
            let store = OIDNodeNativeTrustStore(
                databaseURL: databaseURL, enrollmentID: device.deviceEnrollmentID, assertCurrent: {})
            return MacOIDOperatorCredential(
                identity: peer,
                verifiedTarget: {
                    let nodeID = await MainActor.run { self.load()?.nodeEnrollmentID }
                    let node = try await nodeID.asyncMap {
                        try await OIDNodeIdentity.loadOrCreate(
                            store: OIDNodeIdentityKeychainStore(enrollmentID: $0, purpose: .node))
                    }
                    var used: OIDDiscoverySession?
                    do {
                        let target = try await OIDDeviceRoute.refresh(
                            hostname: device.hostname,
                            discoveryOrigin: device.discoveryOrigin,
                            peer: peer,
                            admission: device.admission,
                            node: node,
                            session: {
                                used = try await self.renewedSession(for: device)
                                return used
                            },
                            store: store)
                        return (target.serverKey, target.relayURL)
                    } catch let error as OIDNodeEnrollmentError
                        where error == .notAdmitted || error == .ownerReset
                    {
                        await self.remove(device, origin: .elsewhere)
                        throw error
                    } catch OIDNodeEnrollmentError.discoveryRejected(401) {
                        if let used { _ = await self.renewal?.refused(used) }
                        throw OIDNodeEnrollmentError.discoveryRejected(401)
                    }
                },
                close: { await store.close() })
        }
    }

    /// D for this device's own membership writes; it never crosses the node bridge.
    func deviceKey(_ device: MacOIDDevice) async throws -> OIDNodeIdentity {
        guard device.approvedWith != .recoveryV2 else { throw OIDNodeEnrollmentError.unsupportedVersion }
        return try await OIDNodeIdentity.loadOrCreate(store: OIDNodeIdentityKeychainStore(
            enrollmentID: device.deviceEnrollmentID, purpose: .device))
    }

    /// Deletes only the retired enrollment's keys, not a newly joined device's preferences.
    private func forgetKeys(_ device: MacOIDDevice) async {
        await Self.forgetKeys(device: device.deviceEnrollmentID, node: device.nodeEnrollmentID)
    }

    /// Deletes D and W (and W_node) of one enrollment from the Keychain.
    static func forgetKeys(device: UUID, node: UUID? = nil) async {
        OIDV2Credential.forget(enrollmentID: device)
        var stores = [
            OIDNodeIdentityKeychainStore(enrollmentID: device, purpose: .device),
            OIDNodeIdentityKeychainStore(enrollmentID: device, purpose: .devicePeer),
        ]
        if let node {
            OIDV2Credential.forget(enrollmentID: node)
            stores.append(OIDNodeIdentityKeychainStore(enrollmentID: node, purpose: .node))
        }
        for store in stores {
            try? await store.delete()
        }
    }

    // MARK: Discovery session (Keychain, device-only; it authenticates the person to Discovery only)

    func session() -> OIDDiscoverySession? {
        guard let session = self.sessionStorage.load(), session.expiresAt > Int64(Date().timeIntervalSince1970)
        else { return nil }
        return session
    }

    func session(for device: MacOIDDevice) -> OIDDiscoverySession? {
        self.session().flatMap { Self.readable($0, by: device) }
    }

    /// Like `session(for:)`, renewing the saved session first when it is missing or about to end.
    /// Throws `renewalUnavailable` while a saved refresh token can still renew it later.
    func renewedSession(for device: MacOIDDevice) async throws -> OIDDiscoverySession? {
        guard let renewal = self.renewal else { return self.session(for: device) }
        let now = Int64(Date().timeIntervalSince1970)
        if let session = await renewal.session().flatMap({ Self.readable($0, by: device) }),
           session.expiresAt > now + OIDDeviceRoute.minimumSessionLifetime
        {
            return session
        }
        guard self.signInEnded(for: device) else { throw OIDDeviceRouteError.renewalUnavailable }
        return nil
    }

    /// Whether only a new sign-in lets `device` re-read its auro. A v1 owner device with a node key
    /// reads the auro without a session; a v2 device always reads it with a session.
    func needsSignIn(_ device: MacOIDDevice) -> Bool {
        (device.approvedWith == .recoveryV2 || device.nodeEnrollmentID == nil) && self.signInEnded(for: device)
    }

    private func signInEnded(for device: MacOIDDevice) -> Bool {
        Self.signInEnded(saved: self.sessionStorage.load(), device: device, now: Int64(Date().timeIntervalSince1970))
    }

    /// Renewal deletes the saved session once the issuer refuses its refresh token and keeps it
    /// through an outage, so a saved refresh token means the sign-in has not ended.
    nonisolated static func signInEnded(
        saved: OIDDiscoverySession?,
        device: MacOIDDevice,
        now: Int64) -> Bool
    {
        guard let saved = saved.flatMap({ Self.readable($0, by: device) }) else { return true }
        return saved.refreshToken == nil && saved.expiresAt <= now + OIDDeviceRoute.minimumSessionLifetime
    }

    /// Signs the person in again for this device's auro and reconnects. A sign-in already running
    /// is joined rather than started twice.
    func signInAgain() async throws {
        try await self.signInAgain(authenticate: { freshLogin in
            guard let configuration = MacOIDConfiguration.current() else {
                throw OIDDeviceRouteError.signInRequired
            }
            let tokens = try await MacOIDSignIn(configuration: configuration).signIn(freshLogin: freshLogin)
            return try await OIDDiscoveryAccount(origin: configuration.discoveryOrigin)
                .createSession(idToken: tokens.idToken, refreshToken: tokens.refreshToken)
        }, reconnect: {
            MacOIDOperatorRoute.shared.stop()
            await GatewayEndpointStore.shared.refresh()
        })
    }

    func signInAgain(
        authenticate: @escaping @MainActor (Bool) async throws -> OIDDiscoverySession,
        reconnect: @escaping @MainActor () async -> Void) async throws
    {
        if let signingIn = self.signingIn { return try await signingIn.value }
        let task = Task { @MainActor in
            defer { self.signingIn = nil }
            let session = try await authenticate(self.rejectedAccount)
            if let device = self.load(), Self.readable(session, by: device) == nil {
                self.rejectedAccount = true
                throw MacOIDSignInAgainError.differentAccount(auro: device.hostname)
            }
            self.rejectedAccount = false
            self.saveSession(session)
            await reconnect()
        }
        self.signingIn = task
        try await task.value
    }

    func renewalDeferred(afterRefusalOf session: OIDDiscoverySession) async -> Bool {
        guard let renewal = self.renewal, await renewal.refused(session) == nil,
              let saved = self.sessionStorage.load() else { return false }
        return saved.token == session.token && saved.refreshToken != nil
    }

    private nonisolated static func readable(
        _ session: OIDDiscoverySession,
        by device: MacOIDDevice) -> OIDDiscoverySession?
    {
        if let account = device.memberAccountID ?? device.ownerAccountID,
           !account.utf8.elementsEqual(session.accountID.utf8) { return nil }
        return session
    }

    /// Saves a newly signed-in session with its refresh token, replacing any earlier one. A
    /// replaced refresh token is revoked at the issuer in the background.
    func saveSession(_ session: OIDDiscoverySession?) {
        guard let renewal = self.renewal else { return self.sessionStorage.save(session) }
        renewal.replace(with: session)
    }

    /// Revokes the refresh token at the issuer, then deletes it and the session.
    func signOut() async {
        guard let renewal = self.renewal else { return self.saveSession(nil) }
        await renewal.signOut()
    }
}

@MainActor
final class MacOIDV2Route {
    private let store: MacOIDDeviceStore
    private var device: MacOIDDevice
    private let route: OIDV2DialRoute
    private let retire: @MainActor (MacOIDDevice) async -> Void

    init(
        store: MacOIDDeviceStore,
        device: MacOIDDevice,
        channel: OIDV2Channel,
        retire: (@MainActor (MacOIDDevice) async -> Void)? = nil)
    {
        self.store = store
        self.device = device
        self.route = OIDV2DialRoute(channel)
        self.retire = retire ?? { [store] in await store.remove($0, origin: .elsewhere) }
    }

    func requireSelected() throws {
        guard self.store.load()?.sameOperator(as: self.device) == true else { throw CancellationError() }
    }

    func resolve() async throws -> OIDV2Channel {
        try await self.resolve { try await self.persist($0) }
    }

    func resolve(persist: @Sendable (OIDV2Auro) async throws -> Void) async throws -> OIDV2Channel {
        try self.requireSelected()
        let session: OIDDiscoverySession?
        do {
            session = try await self.store.renewedSession(for: self.device)
        } catch OIDDeviceRouteError.renewalUnavailable {
            session = nil
        }
        try self.requireSelected()
        let discovery = OIDDiscoveryAccount(origin: self.device.discoveryOrigin, http: self.store.http)
        let channel: OIDV2Channel
        do {
            channel = try await self.route.resolve(session: session, discovery: discovery, persist: persist)
        } catch OIDNodeEnrollmentError.discoveryRejected(401) {
            guard let session, await self.store.renewalDeferred(afterRefusalOf: session) else {
                throw OIDNodeEnrollmentError.discoveryRejected(401)
            }
            try Task.checkCancellation()
            channel = try await self.route.resolve(session: nil, discovery: discovery, persist: persist)
        } catch let error as OIDNodeEnrollmentError where error == .notAdmitted || error == .ownerReset {
            await self.retire(self.device)
            throw error
        }
        try self.requireSelected()
        return channel
    }

    private func persist(_ auro: OIDV2Auro) async throws {
        let previous = self.device
        let id = try await OIDV2Credential.updateRoute(
            .discovered(auro),
            enrollmentID: previous.deviceEnrollmentID,
            hostname: previous.hostname,
            auroID: previous.auroID,
            discoveryOrigin: previous.discoveryOrigin,
            databaseURL: self.store.databaseURL)
        guard id != previous.deviceEnrollmentID else { return }
        guard let current = self.store.load(), current.sameOperator(as: previous), !Task.isCancelled else {
            OIDV2Credential.forget(enrollmentID: id)
            throw CancellationError()
        }
        self.device = current
        self.device.deviceEnrollmentID = id
        self.device.memberRole = auro.memberRole
        self.store.save(self.device)
        self.store.movePendingTools(from: previous.deviceEnrollmentID, to: id)
        MacOIDOperatorRoute.shared.didRefreshRoute(from: previous.deviceEnrollmentID, to: id)
        OIDV2Credential.forget(enrollmentID: previous.deviceEnrollmentID)
    }
}

extension Optional {
    fileprivate func asyncMap<T>(_ transform: (Wrapped) async throws -> T) async rethrows -> T? {
        guard let self else { return nil }
        return try await transform(self)
    }
}
