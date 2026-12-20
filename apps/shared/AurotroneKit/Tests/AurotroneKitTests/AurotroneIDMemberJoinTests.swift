import CryptoKit
import Foundation
import Testing
@testable import OKit

/// Member invite redemption against the TypeScript protocol vectors and a scripted Discovery.
struct OIDMemberJoinTests {
    private struct Vectors {
        let json: OIDCanonicalJSON
        let root: OIDNodeIdentity

        init() throws {
            func load(_ name: String) throws -> OIDCanonicalJSON {
                let url = try #require(Bundle.module.url(
                    forResource: name, withExtension: "json", subdirectory: "Fixtures"))
                return try OIDCanonicalJSON.parse(Data(contentsOf: url))
            }
            self.json = try load("OIDMemberJoin")
            guard case let .object(owner) = try load("OIDOwnerEnrollment"), case let .object(kit)? = owner["kit"]
            else { throw OIDNodeEnrollmentError.malformed }
            self.root = try OIDNodeIdentity(seed: OIDNodeIdentity.unhex(kit["root_seed_hex"]!.text()))
        }

        func value(_ path: String...) throws -> OIDCanonicalJSON {
            var current = self.json
            for key in path {
                guard case let .object(fields) = current, let next = fields[key] else {
                    throw OIDNodeEnrollmentError.malformed
                }
                current = next
            }
            return current
        }

        func text(_ path: String...) throws -> String {
            var current = self.json
            for key in path {
                guard case let .object(fields) = current, let next = fields[key] else {
                    throw OIDNodeEnrollmentError.malformed
                }
                current = next
            }
            return try current.text()
        }

        func identity(_ key: String) throws -> OIDNodeIdentity {
            try OIDNodeIdentity(seed: OIDNodeIdentity.unhex(self.text("keys", key)))
        }

        var now: Int64 {
            get throws { try self.value("now").number() }
        }
    }

    private static let session = OIDDiscoverySession(
        token: "ds_fixture", accountID: "acct_bob", email: "bob@example.test", expiresAt: 9_999_999_999)

    @Test func `invite link and redemption match the TypeScript vectors`() throws {
        let vectors = try Vectors()
        let invitation = try vectors.text("invite", "link")
        #expect(throws: OIDNodeEnrollmentError.invalidLink) { try OIDInviteLink(invitation + "&v=2") }
        var link = try OIDInviteLink(invitation)
        #expect(try link.hostname == vectors.text("hostname"))
        #expect(try link.inviteID == vectors.text("invite", "invite_id"))
        #expect(try link.rootFingerprint == vectors.text("invite", "root_fp"))
        #expect(try OIDStatement.fingerprint(vectors.root.signingKey) == link.rootFingerprint)
        let device = try vectors.identity("device_seed_hex")
        let peer = try vectors.identity("peer_seed_hex")
        let redemption = try OIDMemberJoinClient.redemption(
            link: &link,
            auroID: vectors.text("auro_id"),
            accountID: vectors.text("account_id"),
            device: device,
            peer: peer,
            label: vectors.text("label"),
            now: vectors.now)
        let expected = try vectors.value("redemption")
        // CryptoKit's Ed25519 signatures are randomized: both must verify over identical bytes.
        let fields: Set = ["v", "type", "body", "signer", "alg", "sig"]
        var mine = try redemption.fields(fields)
        var theirs = try expected.fields(fields)
        _ = try OIDNodeTrust.envelope(redemption, type: "InviteRedemption", signer: device.signingKey)
        _ = try OIDNodeTrust.envelope(expected, type: "InviteRedemption", signer: device.signingKey)
        mine["sig"] = nil
        theirs["sig"] = nil
        #expect(OIDCanonicalJSON.object(mine).encoded == OIDCanonicalJSON.object(theirs).encoded)
    }

    @Test func `only a whole https join link is an invite`() throws {
        let vectors = try Vectors()
        let link = try vectors.text("invite", "link")
        let fragment = try #require(link.split(separator: "#").last)
        #expect(try OIDInviteLink("  \(link)\n").hostname == "team-k7x2q.crabd.me")
        #expect(try OIDInviteLink(link + "&x=1").inviteID == vectors.text("invite", "invite_id"))
        for bad in [
            link.replacingOccurrences(of: "https://", with: "http://"),
            link.replacingOccurrences(of: "/join#", with: "/joined#"),
            link.replacingOccurrences(of: "/join#", with: "/join?x=1#"),
            link + "&r=" + String(repeating: "0", count: 64),
            "https://team-k7x2q.crabd.me/join#" + fragment.replacingOccurrences(of: "BwcH", with: "Bw"),
            "https://team-k7x2q.crabd.me/join#" + fragment.replacingOccurrences(of: "&r=", with: "&q="),
            "o-node://join#" + fragment,
        ] {
            #expect(throws: OIDNodeEnrollmentError.invalidLink) { try OIDInviteLink(bad) }
        }
    }

    @Test func `an invitee redeems through a join ticket and joins once an owner approves`() async throws {
        let vectors = try Vectors()
        let peer = try vectors.identity("peer_seed_hex")
        let discovery = try Discovery(vectors: vectors, peer: peer.peerKey)
        let trust = TrustStore()
        let client = try OIDMemberJoinClient(
            discoveryOrigin: #require(URL(string: "https://discovery.example")),
            trustStore: trust,
            http: discovery,
            now: { (try? vectors.now) ?? 0 })
        var link = try OIDInviteLink(vectors.text("invite", "link"))
        let auroID = try await client.auroID(hostname: link.hostname, session: Self.session)
        #expect(try auroID == vectors.text("auro_id"))
        try await client.bind(
            session: Self.session, device: vectors.identity("device_seed_hex"), peer: peer, label: "Example Mac")
        try await client.redeem(
            &link,
            auroID: auroID,
            session: Self.session,
            device: vectors.identity("device_seed_hex"),
            peer: peer,
            label: "Example Mac")
        let devicePub = try vectors.text("keys", "device_pub")
        #expect(await discovery.bound == [devicePub])
        let mail = try #require(await discovery.mail.first)
        #expect(mail["to"] == .string("gateway"))
        let payload = try #require(mail["payload"]).fields(["kind", "redemption"])
        #expect(payload["kind"] == .string("invite_redemption"))
        let sent = try #require(payload["redemption"]).fields(["v", "type", "body", "signer", "alg", "sig"])["body"]
        #expect(try sent?.fields([
            "auro_id", "invite_id", "account_id", "device_pub", "peer_key", "label", "proof", "requested_at",
        ])["label"] == .string("Example Mac"))
        let redemption = try #require(payload["redemption"])
        _ = try OIDNodeTrust.envelope(redemption, type: "InviteRedemption", signer: devicePub)
        // Pending: the account does not belong to the auro yet, then an approval lists W.
        let pending = try await client.admitted(
            hostname: link.hostname,
            auroID: auroID,
            rootFingerprint: link.rootFingerprint,
            session: Self.session,
            peer: peer)
        #expect(pending == nil)
        #expect(await trust.saved == nil)
        // Roles are opaque names; a auro-defined role is listed like any other.
        try await discovery.approve(role: "participant")
        let joined = try await client.admitted(
            hostname: link.hostname,
            auroID: auroID,
            rootFingerprint: link.rootFingerprint,
            session: Self.session,
            peer: peer)
        #expect(joined?.role == "participant")
        #expect(await trust.saved?.peerKey == peer.peerKey)
    }

    @Test func `a auro under another root never pins the member`() async throws {
        let vectors = try Vectors()
        let peer = try vectors.identity("peer_seed_hex")
        let discovery = try Discovery(vectors: vectors, peer: peer.peerKey)
        try await discovery.approve(role: "operator")
        let trust = TrustStore()
        let client = try OIDMemberJoinClient(
            discoveryOrigin: #require(URL(string: "https://discovery.example")),
            trustStore: trust,
            http: discovery,
            now: { (try? vectors.now) ?? 0 })
        await #expect(throws: OIDNodeEnrollmentError.rootMismatch) {
            try await client.admitted(
                hostname: vectors.text("hostname"),
                auroID: vectors.text("auro_id"),
                rootFingerprint: "fp:" + String(repeating: "ab", count: 32),
                session: Self.session,
                peer: peer)
        }
        #expect(await trust.saved == nil)
    }

    @Test(arguments: [OIDAdmission.member, .owner])
    func `a auro Discovery hides is a removal only for a member`(admission: OIDAdmission) async throws {
        let vectors = try Vectors()
        let trust = TrustStore()
        try await trust.observe(hostname: vectors.text("hostname"), state: .init(
            auroID: vectors.text("auro_id"),
            rootFingerprint: vectors.text("invite", "root_fp"),
            bindingSequence: 1,
            snapshotSequence: 1,
            snapshotIssuedAt: vectors.now,
            snapshotBindingSequence: 1))
        let refresh = {
            try await OIDDeviceRoute.refresh(
                hostname: vectors.text("hostname"),
                discoveryOrigin: #require(URL(string: "https://discovery.example")),
                peer: vectors.identity("peer_seed_hex"),
                admission: admission,
                node: nil,
                session: { Self.session },
                store: trust,
                http: Hidden(),
                now: { (try? vectors.now) ?? 0 })
        }
        if admission == .member {
            await #expect(throws: OIDNodeEnrollmentError.notAdmitted) { _ = try await refresh() }
        } else {
            await #expect(throws: OIDNodeEnrollmentError.discoveryRejected(404)) {
                _ = try await refresh()
            }
        }
    }

    @Test func `a renewal outage is not reported as an ended sign in`() async throws {
        let vectors = try Vectors()
        let trust = TrustStore()
        try await trust.observe(hostname: vectors.text("hostname"), state: .init(
            auroID: vectors.text("auro_id"), rootFingerprint: vectors.text("invite", "root_fp"), bindingSequence: 1,
            snapshotSequence: 1, snapshotIssuedAt: vectors.now, snapshotBindingSequence: 1))
        let refresh = { (session: @escaping () async throws -> OIDDiscoverySession?) in
            try await OIDDeviceRoute.refresh(
                hostname: vectors.text("hostname"),
                discoveryOrigin: #require(URL(string: "https://discovery.example")),
                peer: vectors.identity("peer_seed_hex"), admission: .member, node: nil, session: session,
                store: trust, http: Hidden(), now: { (try? vectors.now) ?? 0 })
        }
        await #expect(throws: OIDDeviceRouteError.renewalUnavailable) {
            _ = try await refresh { throw OIDDeviceRouteError.renewalUnavailable }
        }
        await #expect(throws: OIDDeviceRouteError.signInRequired) { _ = try await refresh { nil } }
    }

    private struct Hidden: OIDNodeEnrollmentHTTP {
        func send(_: URLRequest) async throws -> OIDNodeEnrollmentHTTPResponse {
            .init(status: 404, body: Data(#"{"error":{"code":"not_found","message":"hidden"}}"#.utf8))
        }
    }

    private actor TrustStore: OIDNodeTrustStore {
        var saved: OIDNodeTrustTarget?
        var observed: OIDNodeTrustState?
        func load(hostname _: String) -> OIDNodeTrustState? {
            self.observed
        }

        func observe(hostname _: String, state: OIDNodeTrustState) throws {
            self.observed = try OIDNodeTrust.mergeObservation(state, with: self.observed)
        }

        func prepareEnrollment(_ request: OIDEnrollmentTrustRequest) throws {
            if let replacement = try request.replacement(for: self.observed) {
                self.observed = replacement
                self.saved = nil
            }
        }

        func commit(_ target: OIDNodeTrustTarget) throws {
            try OIDNodeTrust.validateCommit(target.state, replacing: self.observed)
            self.observed = target.state
            self.saved = target
        }
    }

    /// A scripted Discovery: the account reaches the auro only through a join ticket until an owner
    /// approves, then lists it and serves its descriptor and a snapshot naming this W as a member.
    private actor Discovery: OIDNodeEnrollmentHTTP {
        private let vectors: Vectors
        private let peer: String
        private let gateway = Curve25519.Signing.PrivateKey()
        private var role: String?
        private(set) var bound: [String] = []
        private(set) var mail: [[String: OIDCanonicalJSON]] = []

        init(vectors: Vectors, peer: String) throws {
            self.vectors = vectors
            self.peer = peer
        }

        func approve(role: String) throws {
            self.role = role
        }

        func send(_ request: URLRequest) async throws -> OIDNodeEnrollmentHTTPResponse {
            let auroID = try self.vectors.text("auro_id")
            let hostname = try self.vectors.text("hostname")
            let ok = { (body: OIDCanonicalJSON) in
                OIDNodeEnrollmentHTTPResponse(status: 200, body: body.encoded)
            }
            let hidden = OIDNodeEnrollmentHTTPResponse(status: 404, body: Data())
            switch (request.httpMethod ?? "GET", request.url?.path ?? "") {
            case ("GET", "/v1/auros"):
                let auros: [OIDCanonicalJSON] = self.role.map { role in [.object([
                    "auro_id": .string(auroID), "hostname": .string(hostname), "relationship": .string("member"),
                    "role": .string(role), "online": .bool(true),
                ])] } ?? []
                return ok(.object(["auros": .array(auros)]))
            case ("POST", "/v1/join-tickets"):
                let body = try OIDCanonicalJSON.parse(request.httpBody ?? Data()).fields(["hostname"])
                guard body["hostname"] == .string(hostname) else { return hidden }
                return .init(status: 201, body: OIDCanonicalJSON.object([
                    "ticket": .string("dt_unused"), "origin": .string("https://\(hostname)"),
                    "expires_at": .integer(1), "auro_id": .string(auroID),
                ]).encoded)
            case ("POST", "/v1/devices"):
                #expect(request.value(forHTTPHeaderField: "o-signature") != nil)
                let body = try OIDCanonicalJSON.parse(request.httpBody ?? Data())
                    .fields(["device_pub", "peer_key", "label", "ts", "peer_key_proof"])
                try self.bound.append(body["device_pub"]!.text())
                return .init(status: 201, body: Data("{}".utf8))
            case let ("POST", path) where path == "/v1/auros/\(auroID)/mailbox":
                #expect(request.value(forHTTPHeaderField: "o-signature") != nil)
                let mail = try OIDCanonicalJSON.parse(request.httpBody ?? Data())
                try self.mail.append(mail.fields(["to", "payload"]))
                return .init(status: 201, body: Data(#"{"message_id":"m","expires_at":1}"#.utf8))
            case let ("GET", path) where path.hasSuffix("/descriptor") && self.role != nil:
                return try ok(.object(["descriptor": self.descriptor()]))
            case let ("GET", path) where path.hasSuffix("/snapshot") && self.role != nil:
                return try ok(.object(["snapshot": self.snapshot()]))
            default:
                return hidden
            }
        }

        private func descriptor() throws -> OIDCanonicalJSON {
            let now = try self.vectors.now
            let gateway = "ed25519:" + OIDNodeIdentity.hex(self.gateway.publicKey.rawRepresentation)
            let binding = try OIDStatement.sign(
                "ServerBinding",
                body: .object([
                    "auro_id": .string(self.vectors.text("auro_id")),
                    "hostname": .string(self.vectors.text("hostname")),
                    "k_srv": .string("iroh:" + String(repeating: "5", count: 64)),
                    "k_gw": .string(gateway),
                    "binding_seq": .integer(1), "root_epoch": .integer(1),
                    "issued_at": .integer(now),
                ]),
                signer: self.vectors.root)
            return try .object([
                "v": .integer(1), "auro_id": .string(self.vectors.text("auro_id")), "transport": .string("iroh"),
                "relay_url": .string("https://relay.example.test"), "root_pub": .string(self.vectors.root.signingKey),
                "binding": binding, "published_at": .integer(now),
            ])
        }

        private func snapshot() throws -> OIDCanonicalJSON {
            let body = try OIDCanonicalJSON.object([
                "auro_id": .string(self.vectors.text("auro_id")), "seq": .integer(2), "binding_seq": .integer(1),
                "issued_at": .integer(self.vectors.now), "owner_devices": .array([]), "owner_peer_keys": .array([]),
                "node_peer_keys": .array([]),
                "members": .array([.object([
                    "account_id": .string("acct_bob"), "role": .string(self.role ?? "operator"),
                    "peer_keys": .array([.string(self.peer)]),
                ])]),
                "protocols": .object(["statement": .array([.integer(1)]), "descriptor": .array([.integer(1)])]),
            ])
            let signature = try self.gateway.signature(
                for: Data("o/MembershipSnapshot/v1\0".utf8) + body.encoded)
            return .object([
                "v": .integer(1), "type": .string("MembershipSnapshot"), "body": body,
                "signer": .string("ed25519:" + OIDNodeIdentity.hex(self.gateway.publicKey.rawRepresentation)),
                "alg": .string("ed25519"), "sig": .string(OIDNodeIdentity.base64URL(signature)),
            ])
        }
    }
}
