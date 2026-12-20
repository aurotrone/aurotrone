import Foundation
import Testing
@testable import OKit

struct OIDOwnerResetTests {
    private struct Fixture {
        let now: Int64
        let oldLink: OIDNodeEnrollmentLink
        let newLink: String
        let identity: OIDNodeIdentity
        let original: Data
        let reset: Data
        let origin = URL(string: "https://discovery.example")!

        init() throws {
            let url = try #require(Bundle.module.url(
                forResource: "OIDNodeEnrollment", withExtension: "json", subdirectory: "Fixtures"))
            guard case let .object(fields) = try OIDCanonicalJSON.parse(Data(contentsOf: url)),
                  case let .object(invite) = fields["node_invite"],
                  case let .object(node) = fields["node_key"],
                  case var .object(response) = fields["reset_response"],
                  case var .object(descriptor) = response["descriptor"],
                  case let .object(binding) = descriptor["binding"],
                  case var .object(body) = binding["body"],
                  case let .object(snapshot) = response["snapshot"], let snapshotBody = snapshot["body"]
            else { throw OIDNodeEnrollmentError.malformed }
            self.now = try #require(fields["now"]).number()
            self.oldLink = try OIDNodeEnrollmentLink(#require(invite["link"]).text())
            self.newLink = try #require(fields["reset_invite_link"]).text()
            self.identity = try OIDNodeIdentity(seed:
                OIDNodeIdentity.unhex(#require(node["seed_hex"]).text()))
            self.original = try #require(fields["response"]).encoded
            // Synthetic root-2 from the canonical protocol vectors; the reset signature already
            // names it. The rotating-reset contract replaces K_gw while preserving K_srv.
            let root = try OIDNodeIdentity(seed: OIDNodeIdentity.unhex(
                "3337dbe3c4e7ee713f7f8cf7b1c5c5f19f45b052830c641349d1a2e031298c50"))
            let gateway = try OIDNodeIdentity(seed: Data(repeating: 94, count: 32))
            body["k_gw"] = .string(gateway.signingKey)
            descriptor["binding"] = try OIDStatement.sign("ServerBinding", body: .object(body), signer: root)
            response["descriptor"] = .object(descriptor)
            response["snapshot"] = try OIDStatement.sign(
                "MembershipSnapshot",
                body: snapshotBody,
                signer: gateway)
            self.reset = OIDCanonicalJSON.object(response).encoded
        }

        func previous() throws -> OIDNodeTrustTarget {
            try OIDNodeTrust.assess(
                response: self.original,
                link: self.oldLink,
                discoveryOrigin: self.origin,
                peerKey: self.identity.peerKey,
                previous: nil,
                now: self.now).verdict.get()
        }
    }

    @Test func `retained native pin accepts an explicitly approved successor invitation`() async throws {
        let fixture = try Fixture()
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let database = directory.appendingPathComponent("trust.sqlite")
        let oldID = UUID()
        let old = OIDNodeNativeTrustStore(databaseURL: database, enrollmentID: oldID, assertCurrent: {})
        let previous = try fixture.previous()
        try await old.commit(previous)
        await old.close()
        let current = OIDNodeNativeTrustStore(databaseURL: database, enrollmentID: UUID(), assertCurrent: {})
        let client = OIDNodeEnrollmentClient(
            http: Discovery(response: fixture.reset), trustStore: current, now: { fixture.now })
        let joined = try await client.enroll(
            joinLink: fixture.newLink, discoveryOrigin: fixture.origin.absoluteString,
            identity: fixture.identity,
            description: .init(
                displayName: "Build node",
                platform: "linux",
                commands: ["system.run"],
                caps: ["system"]),
            onVerificationCode: { _ in })
        #expect(try joined.state.rootFingerprint == OIDNodeEnrollmentLink(fixture.newLink).rootFingerprint)
        #expect(joined.state.bindingSequence == 3)
        await current.close()
        let retired = OIDNodeNativeTrustStore(databaseURL: database, enrollmentID: oldID, assertCurrent: {})
        #expect(try await retired.savedEnrollment(hostname: fixture.oldLink.hostname) == nil)
        await #expect(throws: OIDNodeEnrollmentError.rootMismatch) { try await retired.commit(previous) }
        await retired.close()
    }

    @Test func `only a genuine pinned succession retires access and permits explicit trust replacement`() async throws {
        let fixture = try Fixture()
        let previous = try fixture.previous()
        let newRoot = try OIDNodeEnrollmentLink(fixture.newLink).rootFingerprint
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let store = OIDNodeNativeTrustStore(
            databaseURL: directory.appendingPathComponent("trust.sqlite"), enrollmentID: UUID(), assertCurrent: {})
        try await store.commit(previous)
        #expect(throws: OIDNodeEnrollmentError.ownerReset) {
            try OIDNodeTrust.assessRefresh(
                response: fixture.reset,
                hostname: fixture.oldLink.hostname,
                discoveryOrigin: fixture.origin,
                peerKey: fixture.identity.peerKey,
                previous: previous.state,
                now: fixture.now)
        }
        #expect(try await store.load(hostname: fixture.oldLink.hostname) == previous.state)
        // An otherwise genuine descriptor with a substituted reset signature cannot erase trust.
        guard case var .object(response) = try OIDCanonicalJSON.parse(fixture.reset),
              case var .object(descriptor) = response["descriptor"],
              case var .object(reset) = descriptor["reset"],
              case var .object(statement) = reset["statement"]
        else {
            throw OIDNodeEnrollmentError.malformed
        }
        statement["sig"] = .string(OIDNodeIdentity.base64URL(Data(repeating: 0, count: 64)))
        reset["statement"] = .object(statement)
        descriptor["reset"] = .object(reset)
        response["descriptor"] = .object(descriptor)
        let forged = OIDCanonicalJSON.object(response).encoded
        for bytes in [forged, fixture.original] {
            await #expect(throws: OIDNodeEnrollmentError.rootMismatch) {
                try await store.prepareEnrollment(.init(
                    hostname: fixture.oldLink.hostname,
                    clawID: fixture.oldLink.clawID,
                    rootFingerprint: newRoot,
                    discoveryOrigin: fixture.origin,
                    response: bytes,
                    now: fixture.now))
            }
            #expect(try await store.load(hostname: fixture.oldLink.hostname) == previous.state)
        }
        // A key learned from a different/higher binding may not be replaced by an older signer.
        let newerPin = OIDNodeTrustState(
            clawID: previous.state.clawID,
            rootFingerprint: previous.state.rootFingerprint,
            bindingSequence: 4,
            snapshotSequence: previous.state.snapshotSequence,
            snapshotIssuedAt: previous.state.snapshotIssuedAt,
            snapshotBindingSequence: previous.state.snapshotBindingSequence,
            snapshotGatewayKey: previous.state.snapshotGatewayKey,
            bindingGatewayKey: previous.state.bindingGatewayKey)
        #expect(throws: OIDNodeEnrollmentError.rootMismatch) {
            try OIDNodeTrust.assessRefresh(
                response: fixture.reset,
                hostname: fixture.oldLink.hostname,
                discoveryOrigin: fixture.origin,
                peerKey: fixture.identity.peerKey,
                previous: newerPin,
                now: fixture.now)
        }
        await store.close()
    }

    private struct Discovery: OIDNodeEnrollmentHTTP {
        let response: Data
        func send(_ request: URLRequest) async throws -> OIDNodeEnrollmentHTTPResponse {
            .init(
                status: request.httpMethod == "POST" ? 202 : 200,
                body: request.httpMethod == "POST" ? Data() : self.response)
        }
    }
}
