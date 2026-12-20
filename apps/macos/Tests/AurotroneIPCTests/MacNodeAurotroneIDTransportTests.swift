import CryptoKit
import Foundation
import Synchronization
import Testing
@testable import Aurotrone
@testable import OKit

struct MacNodeOIDTransportTests {
    @Test
    func `v2 redials resolve the signed server key each time and require tunnel 2`() async throws {
        let relay = try #require(URL(string: "https://relay.example.invalid"))
        let keys = try OIDV2Keys()
        let initial = try Self.v2Channel(keys: keys, serverByte: "ab")
        let rotated = try Self.v2Channel(keys: keys, serverByte: "cd", previous: initial.route)
        let current = Mutex(initial)
        let endpoint = RecordingEndpoint()
        let authority = MacNodeOIDRouteAuthority()
        let tunnel = MacNodeOIDTransport.makeV2Tunnel(
            endpoint: endpoint,
            relayURL: relay,
            authority: authority,
            verifiedChannel: { current.withLock { $0 } },
            onRetired: { _ in Issue.record("A dial failure must not remove the node") })
        await #expect(throws: DialObserved.self) { try await tunnel.authenticate() }
        current.withLock { $0 = rotated }
        await #expect(throws: DialObserved.self) { _ = try await tunnel.openStream() }
        #expect(await endpoint.keys == [initial.route.serverKey, rotated.route.serverKey])
        #expect(await endpoint.alpns == Array(repeating: Data("o/tunnel/2".utf8), count: 2))
        #expect(await endpoint.relays == [relay, relay])
        authority.revoke()
        await #expect(throws: CancellationError.self) { try await tunnel.authenticate() }
        #expect(await endpoint.keys.count == 2)
        await tunnel.shutdown()
        #expect(await endpoint.stopped)
    }

    @Test(arguments: [
        OIDNodeEnrollmentError.notAdmitted, .ownerReset, .unavailable, .badSignature,
        .discoveryRejected(429), .discoveryRejected(503),
    ])
    func `only confirmed node removal or owner reset retires a v2 selection`(
        reason: OIDNodeEnrollmentError) async throws
    {
        let relay = try #require(URL(string: "https://relay.example.invalid"))
        let retired = Mutex<[OIDNodeEnrollmentError]>([])
        let endpoint = RecordingEndpoint()
        let tunnel = MacNodeOIDTransport.makeV2Tunnel(
            endpoint: endpoint,
            relayURL: relay,
            authority: MacNodeOIDRouteAuthority(),
            verifiedChannel: { throw reason },
            onRetired: { reason in retired.withLock { $0.append(reason) } })
        await #expect(throws: reason) { try await tunnel.authenticate() }
        let expected = reason == .ownerReset || reason == .notAdmitted ? [reason] : []
        #expect(retired.withLock { $0 } == expected)
        #expect(await endpoint.keys.isEmpty)
        await tunnel.shutdown()
    }

    @Test(arguments: [403, 404, 410])
    func `a delisted node route reports node removal rather than owner reset`(status: Int) async throws {
        let relay = try #require(URL(string: "https://relay.example.invalid"))
        let retired = Mutex<[OIDNodeEnrollmentError]>([])
        let endpoint = RecordingEndpoint()
        let tunnel = MacNodeOIDTransport.makeV2Tunnel(
            endpoint: endpoint,
            relayURL: relay,
            authority: MacNodeOIDRouteAuthority(),
            verifiedChannel: { throw OIDNodeEnrollmentError.discoveryRejected(status) },
            onRetired: { reason in retired.withLock { $0.append(reason) } })
        await #expect(throws: OIDNodeEnrollmentError.notAdmitted) { try await tunnel.authenticate() }
        #expect(retired.withLock { $0 } == [.notAdmitted])
        #expect(await endpoint.keys.isEmpty)
        await tunnel.shutdown()
    }

    @Test
    func `a Discovery network failure does not expose the node route capability or retire the node`() async throws {
        let url = try #require(URL(string: "https://discovery.example.invalid/node-route/private"))
        let relay = try #require(URL(string: "https://relay.example.invalid"))
        let endpoint = RecordingEndpoint()
        let tunnel = MacNodeOIDTransport.makeV2Tunnel(
            endpoint: endpoint,
            relayURL: relay,
            authority: MacNodeOIDRouteAuthority(),
            verifiedChannel: { throw URLError(.timedOut, userInfo: [NSURLErrorFailingURLErrorKey: url]) },
            onRetired: { _ in Issue.record("Offline node removed") })
        await #expect(throws: OIDNodeEnrollmentError.unavailable) { try await tunnel.authenticate() }
        #expect(await endpoint.keys.isEmpty)
        await tunnel.shutdown()
    }

    @Test
    func `a retired route cannot remove its successor after a suspended lookup`() async throws {
        let relay = try #require(URL(string: "https://relay.example.invalid"))
        let endpoint = RecordingEndpoint()
        let authority = MacNodeOIDRouteAuthority()
        let tunnel = MacNodeOIDTransport.makeV2Tunnel(
            endpoint: endpoint,
            relayURL: relay,
            authority: authority,
            verifiedChannel: {
                authority.revoke()
                throw OIDNodeEnrollmentError.notAdmitted
            },
            onRetired: { _ in Issue.record("Stale retirement") })
        await #expect(throws: CancellationError.self) { try await tunnel.authenticate() }
        #expect(await endpoint.keys.isEmpty)
        await tunnel.shutdown()
    }

    static func v2Channel(
        keys: OIDV2Keys,
        serverByte: String,
        role: OIDClientRecoveryContext.Role = .node,
        accountID: String = "",
        previous: OIDV2Route? = nil) throws -> OIDV2Channel
    {
        typealias JSON = OIDCanonicalJSON
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent()
            .appendingPathComponent("../../../../packages/o-id-protocol/fixtures/v2/grant-publication.json")
        guard case let .object(vector) = try JSON.parse(Data(contentsOf: url.standardizedFileURL)),
              case let .string(receipt) = vector["receipt"],
              case let .object(setup) = try JSON.parse(Data(receipt.utf8)),
              case let .object(binding) = setup["binding"], case let .string(pin) = binding["rootPin"],
              case let .object(checkpoint) = vector["checkpoint"],
              case let .string(digest) = checkpoint["bindingDigest"]
        else { throw OIDNodeEnrollmentError.malformed }
        let context = OIDClientRecoveryContext(
            role: role, clawID: "test-claw", generation: "g1", rootPin: pin, accountID: accountID)
        let gateway = try MLDSA87.PrivateKey(seedRepresentation: Data(repeating: 1, count: 32), publicKey: nil)
        var route: [String: JSON] = [
            "v": .integer(2), "kind": .string("discovery-route"), "profile": .string("ML-DSA-87"),
            "serverKey": .string("iroh:" + String(repeating: serverByte, count: 32)), "bindingDigest": .string(digest),
            "revision": .integer((previous?.revision ?? -1) + 1),
            "predecessorDigest": previous.map { .string($0.routeDigest) } ?? .null,
        ]
        let message = Data("o/discovery-route/v2\0".utf8) + JSON.object(route).encoded
        route["signature"] = try .string(OIDNodeIdentity.base64URL(gateway.signature(for: message)))
        let verified = try OIDV2Route(
            binding: .object(binding),
            bindingDigest: digest,
            context: context,
            hostname: "claw.example.test",
            text: JSON.object(route).canonical,
            previous: previous)
        return OIDV2Channel(
            device: keys.device,
            context: context,
            route: verified,
            grantID: "node-grant",
            scopeDigest: OIDNodeIdentity.base64URL(Data(repeating: 4, count: 32)),
            clientKey: keys.peer.peerKey)
    }

    @Test
    func `verified relay change retires the old route before dialing and permits a replacement`() async throws {
        let oldRelay = try #require(URL(string: "https://relay-a.example.invalid/"))
        let newRelay = try #require(URL(string: "https://relay-b.example.invalid/"))
        let target = Mutex((serverKey: "server-a", relayURL: oldRelay))
        let invalidations = Mutex(0)
        let endpoint = RecordingEndpoint()
        let tunnel = MacNodeOIDTransport.makeTunnel(
            endpoint: endpoint,
            relayURL: oldRelay,
            verifiedTarget: { target.withLock { $0 } },
            onInvalidated: { invalidations.withLock { $0 += 1 } })
        await #expect(throws: DialObserved.self) { _ = try await tunnel.openStream() }
        #expect(invalidations.withLock { $0 } == 0)

        target.withLock { $0 = ("server-b", newRelay) }
        await #expect(throws: OIDNodeTransportError.closed) { _ = try await tunnel.openStream() }
        #expect(invalidations.withLock { $0 } == 1)
        #expect(await endpoint.relays == [oldRelay])
        #expect(await endpoint.keys == ["server-a"])
        await tunnel.shutdown()
        #expect(await endpoint.stopped)

        let replacementEndpoint = RecordingEndpoint()
        let replacement = MacNodeOIDTransport.makeTunnel(
            endpoint: replacementEndpoint,
            relayURL: newRelay,
            verifiedTarget: { target.withLock { $0 } },
            onInvalidated: { invalidations.withLock { $0 += 1 } })
        await #expect(throws: DialObserved.self) { _ = try await replacement.openStream() }
        #expect(await replacementEndpoint.relays == [newRelay])
        #expect(await replacementEndpoint.keys == ["server-b"])
        #expect(invalidations.withLock { $0 } == 1)
        await replacement.shutdown()
    }
}

private enum DialObserved: Error { case reached }

private actor RecordingEndpoint: OIDNodeEndpoint {
    var relays: [URL] = []
    var keys: [String] = []
    var alpns: [Data] = []
    var stopped = false

    func connect(serverKey: String, relayURL: URL, alpn: Data) async throws -> any OIDNodeConnection {
        self.relays.append(relayURL)
        self.keys.append(serverKey)
        self.alpns.append(alpn)
        throw DialObserved.reached
    }

    func relayStatus() async -> [OIDNodeRelayStatus] {
        []
    }

    func shutdown() async {
        self.stopped = true
    }
}
