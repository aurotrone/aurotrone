import Foundation
import Security

public struct OIDOwnerDeviceKeys: Sendable {
    public let device: OIDNodeIdentity
    public let peer: OIDNodeIdentity
    public let node: OIDNodeIdentity?

    public init(device: OIDNodeIdentity, peer: OIDNodeIdentity, node: OIDNodeIdentity?) {
        self.device = device
        self.peer = peer
        self.node = node
    }
}

public enum OIDOwnerEnrollmentError: Error, Sendable, Equatable {
    case denied
    case expired
    case kitInvalid
    case wrongKit
    case handoffInvalid
}

public struct OIDOwnerEnrolled: Sendable, Equatable {
    public let hostname: String
    public let auroID: String
    public let rootFingerprint: String
    public var memberRole: String?
}

public struct OIDOwnerEnrollmentClient: Sendable {
    static let ownerCapabilities = ["approve_device", "bind", "invite", "manage_members"]

    private let discovery: OIDDiscoveryAccount
    private let deviceStore: any OIDNodeTrustStore
    private let nodeStore: (any OIDNodeTrustStore)?
    private let now: @Sendable () -> Int64
    private let sleep: @Sendable (UInt64) async throws -> Void

    public init(
        discoveryOrigin: URL,
        deviceStore: any OIDNodeTrustStore,
        nodeStore: (any OIDNodeTrustStore)?,
        http: any OIDNodeEnrollmentHTTP = OIDNodeEnrollmentURLSession(),
        now: @escaping @Sendable () -> Int64 = { Int64(Date().timeIntervalSince1970) },
        sleep: @escaping @Sendable (UInt64) async throws -> Void = { try await Task.sleep(nanoseconds: $0) })
    {
        self.discovery = .init(origin: discoveryOrigin, http: http, now: now)
        self.deviceStore = deviceStore
        self.nodeStore = nodeStore
        self.now = now
        self.sleep = sleep
    }

    public func approveFromDevice(
        session: OIDDiscoverySession,
        auro: OIDDiscoveryAuro,
        keys: OIDOwnerDeviceKeys,
        label: String,
        node: OIDNodeEnrollmentDescription?,
        onCode: @escaping @Sendable (String) async -> Void,
        confirmed: @escaping @Sendable () async -> Bool?) async throws -> OIDOwnerEnrolled
    {
        try await self.discovery.bindDevice(session, device: keys.device, peer: keys.peer, label: label)
        let requestID = OIDNodeIdentity.hex(Self.random(16))
        let attempt = OIDSASNewDevice(
            start: Self.sasStart(requestID: requestID, auroID: auro.id, keys: keys, label: label, node: node),
            requestID: requestID)
        let recipient = Self.member(auro) ? "self" : "owners"
        try await self.discovery.send(
            session, device: keys.device, auroID: auro.id, to: recipient, payload: .object([
                "kind": .string("enrollment"),
                "request_id": .string(attempt.requestID),
                "step": .string("start"),
                "data": attempt.startData,
            ]))
        let deadline = self.now() + 330
        var cursor: String?
        var accepted: (sas: OIDSASNewDevice.Accepted, approver: String)?
        var sealed: (nonce: String, ciphertext: String)?
        while self.now() < deadline {
            if let current = accepted, let box = sealed {
                switch await confirmed() {
                case nil: break
                case false?:
                    try? await self.abort(attempt, to: current.approver, session: session, auro: auro, keys: keys)
                    throw OIDOwnerEnrollmentError.denied
                case true?:
                    guard let handoff = current.sas.open(nonce: box.nonce, ciphertext: box.ciphertext) else {
                        throw OIDOwnerEnrollmentError.handoffInvalid
                    }
                    let root = try Self.verifyHandoff(handoff, auro: auro, keys: keys)
                    return try await self.awaitAdmission(
                        session: session, auro: auro, rootFingerprint: root, keys: keys, until: self.now() + 120)
                }
            } else if let current = accepted, await confirmed() == false {
                try? await self.abort(attempt, to: current.approver, session: session, auro: auro, keys: keys)
                throw OIDOwnerEnrollmentError.denied
            }
            let (messages, next) = try await self.discovery.receive(
                session, device: keys.device, auroID: auro.id, after: cursor, wait: sealed == nil ? 10 : 1)
            cursor = next ?? cursor
            for mail in messages where mail.kind == "enrollment" && mail.requestID == attempt.requestID {
                switch mail.step ?? "" {
                case "abort": throw OIDOwnerEnrollmentError.denied
                case "accept" where accepted == nil:
                    guard let ephemeral = mail.data["eph_pub"], let approver = mail.data["device_pub"],
                          let current = try? attempt.accepted(ephemeralE: ephemeral, devicePubE: approver),
                          let approverFingerprint = try? OIDStatement.fingerprint(approver)
                    else { continue }
                    accepted = (current, approverFingerprint)
                    await onCode(current.code)
                    try await self.discovery.send(
                        session, device: keys.device, auroID: auro.id, to: approverFingerprint, payload: .object([
                            "kind": .string("enrollment"),
                            "request_id": .string(attempt.requestID),
                            "step": .string("key"),
                            "data": .object(["eph_pub": .string(attempt.ephemeralPublicHex)]),
                        ]))
                case "sealed" where accepted != nil && sealed == nil:
                    guard let nonce = mail.data["nonce"], let ciphertext = mail.data["ciphertext"] else { continue }
                    sealed = (nonce, ciphertext)
                default: continue
                }
            }
        }
        throw OIDOwnerEnrollmentError.expired
    }

    private func abort(
        _ attempt: OIDSASNewDevice,
        to approver: String,
        session: OIDDiscoverySession,
        auro: OIDDiscoveryAuro,
        keys: OIDOwnerDeviceKeys) async throws
    {
        try await self.discovery.send(
            session, device: keys.device, auroID: auro.id, to: approver, payload: .object([
                "kind": .string("enrollment"),
                "request_id": .string(attempt.requestID),
                "step": .string("abort"),
                "data": .object(["reason": .string("sas_mismatch")]),
            ]))
    }

    public func approveWithRecoveryKit(
        _ kitText: String,
        session: OIDDiscoverySession,
        auro: OIDDiscoveryAuro,
        keys: OIDOwnerDeviceKeys,
        label: String,
        node: OIDNodeEnrollmentDescription?) async throws -> OIDOwnerEnrolled
    {
        let root: OIDNodeIdentity
        do { root = try OIDRecoveryKit.root(kitText) } catch { throw OIDOwnerEnrollmentError.kitInvalid }
        let rootFingerprint = try OIDStatement.fingerprint(root.signingKey)
        let deadline = self.now() + 120
        var seq: Int64
        do {
            seq = try await self.snapshotSequence(session: session, auro: auro, rootFingerprint: rootFingerprint)
        } catch OIDNodeEnrollmentError.rootMismatch {
            throw OIDOwnerEnrollmentError.wrongKit
        }
        try await self.discovery.bindDevice(session, device: keys.device, peer: keys.peer, label: label)
        guard self.now() < deadline else { throw OIDOwnerEnrollmentError.expired }
        let cert = try OIDStatement.sign(
            "OwnerDeviceCert",
            body: .object([
                "device_pub": .string(keys.device.signingKey),
                "peer_keys": .array([.string(keys.peer.peerKey)]),
                "label": .string(label),
                "scope": .string("owner"),
                "caps": .array(Self.ownerCapabilities.map { .string($0) }),
                "issued_at": .integer(self.now()),
                "expires_at": .null,
                "root_epoch": .integer(1),
            ]),
            signer: root)
        let ownFingerprint = try OIDStatement.fingerprint(keys.device.signingKey)
        try await self.sendRootChange(
            cert: cert,
            seq: seq + 1,
            root: root,
            target: (session, auro),
            keys: keys,
            label: label,
            node: node)
        var signedSeq = seq + 1
        var retries = 0
        var pendingRef: Int64?
        var cursor: String?
        var seen = Set<String>()
        while self.now() < deadline {
            if let enrolled = try await self.admitted(
                session: session,
                auro: auro,
                rootFingerprint: rootFingerprint,
                keys: keys)
            {
                return enrolled
            }
            let (messages, next) = try await self.discovery.receive(
                session, device: keys.device, auroID: auro.id, after: cursor, wait: pendingRef == nil ? 5 : 1)
            cursor = next ?? cursor
            for mail in messages where seen.insert(mail.id).inserted {
                guard mail.kind == "notice", mail.event == "seq_conflict", mail.to == ownFingerprint,
                      let text = mail.ref, OIDNodeEnrollmentLink.matches(text, "^(0|[1-9][0-9]{0,14})$"),
                      let ref = Int64(text), ref >= signedSeq else { continue }
                pendingRef = max(pendingRef ?? ref, ref)
            }
            guard let ref = pendingRef else { continue }
            guard retries < 3 else { throw OIDOwnerEnrollmentError.expired }
            seq = try await self.snapshotSequence(session: session, auro: auro, rootFingerprint: rootFingerprint)
            guard seq >= ref else { continue }
            guard self.now() < deadline else { throw OIDOwnerEnrollmentError.expired }
            try await self.sendRootChange(
                cert: cert,
                seq: seq + 1,
                root: root,
                target: (session, auro),
                keys: keys,
                label: label,
                node: node)
            signedSeq = seq + 1
            retries += 1
            pendingRef = nil
        }
        throw OIDOwnerEnrollmentError.expired
    }

    private func sendRootChange(
        cert: OIDCanonicalJSON,
        seq: Int64,
        root: OIDNodeIdentity,
        target: (session: OIDDiscoverySession, auro: OIDDiscoveryAuro),
        keys: OIDOwnerDeviceKeys,
        label: String,
        node: OIDNodeEnrollmentDescription?) async throws
    {
        let (session, auro) = target
        let change = try OIDStatement.sign(
            "MembershipChange",
            body: Self.addOwnerDevice(
                auroID: auro.id,
                seq: seq,
                cert: cert,
                nodeKey: keys.node,
                label: label,
                node: node,
                issuedAt: self.now()),
            signer: root)
        try await self.discovery.send(
            session, device: keys.device, auroID: auro.id, to: "gateway", payload: .object([
                "kind": .string("root_statement"),
                "statements": .array([change]),
            ]))
    }

    static func addOwnerDevice(
        auroID: String,
        seq: Int64,
        cert: OIDCanonicalJSON,
        nodeKey: OIDNodeIdentity?,
        label: String,
        node: OIDNodeEnrollmentDescription?,
        issuedAt: Int64) -> OIDCanonicalJSON
    {
        var target: [String: OIDCanonicalJSON] = ["op": .string("add_owner_device"), "cert": cert]
        if let nodeKey, let node {
            target["node"] = .object([
                "peer_key": .string(nodeKey.peerKey),
                "label": .string(label),
                "description": node.json,
            ])
        }
        return .object([
            "auro_id": .string(auroID),
            "seq": .integer(seq),
            "target": .object(target),
            "issued_at": .integer(issuedAt),
        ])
    }

    static func sasStart(
        requestID: String,
        auroID: String,
        keys: OIDOwnerDeviceKeys,
        label: String,
        node: OIDNodeEnrollmentDescription?) -> OIDCanonicalJSON
    {
        var fields: [String: OIDCanonicalJSON] = [
            "request_id": .string(requestID),
            "auro_id": .string(auroID),
            "device_pub": .string(keys.device.signingKey),
            "peer_key": .string(keys.peer.peerKey),
            "label": .string(label),
        ]
        if let nodeKey = keys.node, let node {
            fields["node"] = .object(["peer_key": .string(nodeKey.peerKey), "description": node.json])
        }
        return .object(fields)
    }

    static func member(_ auro: OIDDiscoveryAuro) -> Bool {
        auro.relationship == "member"
    }

    static func verifyHandoff(
        _ handoff: OIDCanonicalJSON,
        auro: OIDDiscoveryAuro,
        keys: OIDOwnerDeviceKeys) throws -> String
    {
        do {
            let fields = try handoff.fields(["root_pub", "binding", "cert"])
            let root = try fields["root_pub"]!.text()
            let binding = try OIDNodeTrust.envelope(fields["binding"]!, type: "ServerBinding", signer: root)
                .fields(["auro_id", "hostname", "k_srv", "k_gw", "binding_seq", "root_epoch", "issued_at"])
            guard try binding["auro_id"]!.text() == auro.id, try binding["hostname"]!.text() == auro.hostname
            else { throw OIDOwnerEnrollmentError.handoffInvalid }
            if Self.member(auro) {
                guard fields["cert"] == .null else { throw OIDOwnerEnrollmentError.handoffInvalid }
                return try OIDStatement.fingerprint(root)
            }
            let cert = try fields["cert"]!.fields(["v", "type", "body", "signer", "alg", "sig"])["body"]!
                .fields(["device_pub", "peer_keys", "label", "scope", "caps", "issued_at", "expires_at", "root_epoch"])
            guard try cert["device_pub"]!.text() == keys.device.signingKey,
                  try cert["peer_keys"]!.list() == [.string(keys.peer.peerKey)]
            else { throw OIDOwnerEnrollmentError.handoffInvalid }
            return try OIDStatement.fingerprint(root)
        } catch is OIDNodeEnrollmentError {
            throw OIDOwnerEnrollmentError.handoffInvalid
        }
    }

    private func snapshotSequence(
        session: OIDDiscoverySession,
        auro: OIDDiscoveryAuro,
        rootFingerprint: String) async throws -> Int64
    {
        let response = try await self.discovery.descriptorAndSnapshot(session, auroID: auro.id)
        try await self.deviceStore.prepareEnrollment(.init(
            hostname: auro.hostname,
            auroID: auro.id,
            rootFingerprint: rootFingerprint,
            discoveryOrigin: self.discovery.origin,
            response: response,
            now: self.now()))
        return try await OIDNodeTrust.verifiedSnapshotSequence(
            response: response,
            hostname: auro.hostname,
            auroID: auro.id,
            rootFingerprint: rootFingerprint,
            discoveryOrigin: self.discovery.origin,
            previous: self.deviceStore.load(hostname: auro.hostname),
            now: self.now())
    }

    private func awaitAdmission(
        session: OIDDiscoverySession,
        auro: OIDDiscoveryAuro,
        rootFingerprint: String,
        keys: OIDOwnerDeviceKeys,
        until deadline: Int64) async throws -> OIDOwnerEnrolled
    {
        while self.now() < deadline {
            if let enrolled = try await self.admitted(
                session: session,
                auro: auro,
                rootFingerprint: rootFingerprint,
                keys: keys)
            {
                return enrolled
            }
            try await self.sleep(3_000_000_000)
        }
        throw OIDOwnerEnrollmentError.expired
    }

    private func admitted(
        session: OIDDiscoverySession,
        auro: OIDDiscoveryAuro,
        rootFingerprint: String,
        keys: OIDOwnerDeviceKeys) async throws -> OIDOwnerEnrolled?
    {
        let response = try await self.discovery.descriptorAndSnapshot(session, auroID: auro.id)
        try await self.deviceStore.prepareEnrollment(.init(
            hostname: auro.hostname,
            auroID: auro.id,
            rootFingerprint: rootFingerprint,
            discoveryOrigin: self.discovery.origin,
            response: response,
            now: self.now()))
        let device = try await OIDNodeTrust.assessDevice(
            response: response,
            hostname: auro.hostname,
            pin: (auro.id, rootFingerprint),
            discoveryOrigin: self.discovery.origin,
            listed: (keys.peer.peerKey, Self.member(auro) ? .member : .owner),
            previous: self.deviceStore.load(hostname: auro.hostname),
            now: self.now())
        if let observation = device.observation {
            try await self.deviceStore.observe(hostname: auro.hostname, state: observation)
        }
        switch device.verdict {
        case .failure(.notAdmitted), .failure(.staleSnapshot): return nil
        case let .failure(error): throw error
        case let .success(target):
            if let nodeStore, let node = keys.node {
                let nodeTarget = try OIDNodeTrust.assessDevice(
                    response: response,
                    hostname: auro.hostname,
                    pin: (auro.id, rootFingerprint),
                    discoveryOrigin: self.discovery.origin,
                    listed: (node.peerKey, .node),
                    previous: target.state,
                    now: self.now())
                guard case let .success(listed) = nodeTarget.verdict else { return nil }
                try await nodeStore.commit(listed)
            }
            let role = try Self.member(auro)
                ? OIDMemberJoinClient.role(of: keys.peer.peerKey, in: response) : nil
            try await self.deviceStore.commit(target)
            return .init(
                hostname: auro.hostname, auroID: auro.id, rootFingerprint: rootFingerprint, memberRole: role)
        }
    }

    private static func random(_ count: Int) -> Data {
        var bytes = Data(count: count)
        _ = bytes.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, count, $0.baseAddress!) }
        return bytes
    }
}
