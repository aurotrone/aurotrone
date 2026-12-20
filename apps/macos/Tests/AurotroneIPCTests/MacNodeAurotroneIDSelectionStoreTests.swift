import Foundation
import OKit
import Testing
@testable import Aurotrone

@MainActor
struct MacNodeOIDSelectionStoreTests {
    @Test
    func `reopened selection retains enrollment identity but no credentials or dialing authority`() throws {
        let suite = "NodeSelectionTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let database = URL(fileURLWithPath: "/unused-profile/node-enrollment.sqlite")
        let id = UUID()
        let store = MacNodeOIDSelectionStore(defaults: defaults, databaseURL: database)
        #expect(try store.load() == nil)
        store.save(MacNodeOIDTarget(
            hostname: "node.example.invalid",
            enrollmentID: id,
            databaseURL: database,
            identityStore: OIDNodeIdentityKeychainStore(enrollmentID: id)))
        let reopened = try MacNodeOIDSelectionStore(
            defaults: #require(UserDefaults(suiteName: suite)), databaseURL: database)
        let selected = try #require(try reopened.load())
        #expect(selected.hostname == "node.example.invalid")
        #expect(selected.enrollmentID == id)
        #expect(selected.databaseURL == database)
        #expect(selected.clawID == nil)
        #expect(selected.discoveryOrigin == nil)
        #expect(defaults.dictionary(forKey: "o.mac.node.AurotroneID.target")?.keys.sorted() == [
            "enrollmentID", "hostname",
        ])
        reopened.save(nil)
        #expect(try store.load() == nil)
    }

    @Test
    func `restarting a v2 node preserves both selectors without storing route or credential data`() throws {
        let suite = "NodeSelectionV2Tests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        let database = URL(fileURLWithPath: "/unused-profile/node-enrollment.sqlite")
        let id = UUID()
        let target = try MacNodeOIDTarget(
            hostname: "node.example.invalid",
            enrollmentID: id,
            databaseURL: database,
            identityStore: OIDNodeIdentityKeychainStore(enrollmentID: id),
            clawID: "test-claw",
            discoveryOrigin: #require(URL(string: "https://discovery.example.invalid")))
        MacNodeOIDSelectionStore(defaults: defaults, databaseURL: database).save(target)
        let reopened = try MacNodeOIDSelectionStore(
            defaults: #require(UserDefaults(suiteName: suite)), databaseURL: database)
        let selected = try #require(try reopened.load())
        #expect(selected.matches(target))
        #expect(selected.databaseURL == database)
        #expect(defaults.dictionary(forKey: "o.mac.node.AurotroneID.target")?.keys.sorted() == [
            "clawID", "discoveryOrigin", "enrollmentID", "hostname",
        ])
        reopened.save(nil)
        #expect(try reopened.load() == nil)
    }

    @Test(arguments: [
        ["clawID": "test-claw"],
        ["discoveryOrigin": "https://discovery.example.invalid"],
        ["clawID": "", "discoveryOrigin": "https://discovery.example.invalid"],
        ["clawID": "test-claw", "discoveryOrigin": "https://discovery.example.invalid/path"],
    ])
    func `damaged v2 selectors never reopen as legacy or direct`(fields: [String: String]) throws {
        let suite = "NodeSelectionV2InvalidTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        var saved = fields
        saved["hostname"] = "node.example.invalid"
        saved["enrollmentID"] = UUID().uuidString
        defaults.set(saved, forKey: "o.mac.node.AurotroneID.target")
        let store = MacNodeOIDSelectionStore(
            defaults: defaults, databaseURL: URL(fileURLWithPath: "/unused-profile/node-enrollment.sqlite"))
        #expect(throws: MacNodeOIDSelectionStore.LoadError.self) { try store.load() }
    }

    @Test(arguments: ["not-a-uuid", ""])
    func `malformed saved selection is an error rather than an operator fallback`(id: String) throws {
        let suite = "NodeSelectionInvalidTests.\(UUID().uuidString)"
        let defaults = try #require(UserDefaults(suiteName: suite))
        defer { defaults.removePersistentDomain(forName: suite) }
        defaults.set(
            ["hostname": "node.example.invalid", "enrollmentID": id],
            forKey: "o.mac.node.AurotroneID.target")
        let store = MacNodeOIDSelectionStore(
            defaults: defaults, databaseURL: URL(fileURLWithPath: "/unused-profile/node-enrollment.sqlite"))
        #expect(throws: MacNodeOIDSelectionStore.LoadError.self) { try store.load() }
    }
}
