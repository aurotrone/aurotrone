import CryptoKit
import Foundation

@available(macOS 26, iOS 26, watchOS 26, tvOS 26, visionOS 26, *)
struct OIDV2Target: Sendable {
    typealias JSON = OIDCanonicalJSON
    let binding: JSON
    let context: OIDClientRecoveryContext
    let hostname: String
    let relayURL: URL
    let route: OIDV2Route
    let recoveryKey: String
    private let grant: [String: JSON]
    private let grantDigest: String

    init(_ approval: JSON) throws {
        let fields = try approval.fields(["binding", "grant", "routeText", "relayUrl", "previousRoute"])
        guard let binding = fields["binding"],
              case let .object(body) = binding, let hostname = try body["hostname"]?.text(),
              OIDNodeEnrollmentLink.validHostname(hostname), !hostname.contains(":"),
              let digest = try body["grantDigest"]?.text()
        else { throw OIDNodeEnrollmentError.malformed }
        let grant = try fields["grant"]!.fields(
            ["clawId", "generation", "accountId", "role", "rootPin", "bindingDigest", "recoveryKey"],
            optional: ["grantId", "scopeDigest"])
        guard let role = try OIDClientRecoveryContext.Role(rawValue: grant["role"]!.text()),
              (grant["grantId"] == nil) == (grant["scopeDigest"] == nil),
              role == .owner || grant["grantId"] != nil
        else {
            throw OIDNodeEnrollmentError.notAdmitted
        }
        let context = try OIDClientRecoveryContext(
            role: role,
            clawID: grant["clawId"]!.text(),
            generation: grant["generation"]!.text(),
            rootPin: grant["rootPin"]!.text(),
            accountID: grant["accountId"]!.text())
        let bindingDigest = try grant["bindingDigest"]!.text()
        var previous: OIDV2Route?
        if let saved = fields["previousRoute"], saved != .null {
            let prior = try saved.fields(["text", "checkpoint", "serverKey", "predecessor"])
            let verified = try OIDV2Route(
                binding: binding,
                bindingDigest: bindingDigest,
                context: context,
                hostname: hostname,
                text: prior["text"]!.text(),
                predecessor: prior["predecessor"]!)
            guard prior["checkpoint"] == verified.checkpoint, prior["serverKey"] == .string(verified.serverKey) else {
                throw OIDNodeEnrollmentError.rollback
            }
            previous = verified
        }
        self.route = try OIDV2Route(
            binding: binding,
            bindingDigest: bindingDigest,
            context: context,
            hostname: hostname,
            text: fields["routeText"]!.text(),
            previous: previous)
        self.relayURL = try OIDNodeEnrollmentLink.routingURL(fields["relayUrl"]!.text(), originOnly: true)
        self.recoveryKey = try grant["recoveryKey"]!.text()
        if role == .owner || !self.recoveryKey.isEmpty {
            guard role != .node else { throw OIDNodeEnrollmentError.notAdmitted }
            _ = try OIDNodeIdentity.decodeBase64URL(self.recoveryKey, count: 2592)
        }
        self.context = context
        self.hostname = hostname
        self.binding = binding
        self.grant = grant
        self.grantDigest = digest
    }

    func verifyGrant(id: String, scope: String) throws {
        guard OIDClientRecoveryContext.validField(id) else { throw OIDNodeEnrollmentError.malformed }
        _ = try OIDNodeIdentity.decodeBase64URL(scope, count: 32)
        if let approved = self.grant["grantId"] {
            guard approved.encoded == JSON.string(id).encoded, self.grant["scopeDigest"] == .string(scope) else {
                throw OIDNodeEnrollmentError.notAdmitted
            }
            return
        }
        let subject = JSON.object([
            "accountId": .string(self.context.accountID), "role": .string("owner"), "grantId": .string(id),
            "scopeDigest": .string(scope), "recoveryKey": .string(self.recoveryKey), "devices": .array([]),
        ])
        let snapshot = JSON.object([
            "v": .integer(2), "kind": .string("grant-snapshot"), "clawId": .string(self.context.clawID),
            "generation": .string(self.context.generation), "rootPin": .string(self.context.rootPin),
            "subjects": .array([subject]), "nodes": .array([]),
        ])
        let digest = SHA256.hash(data: Data("o/grant-snapshot/v2\0".utf8) + snapshot.encoded)
        guard OIDNodeIdentity.base64URL(Data(digest)) == self.grantDigest else {
            throw OIDNodeEnrollmentError.notAdmitted
        }
    }

    func verifiedRoute(_ text: String) throws -> OIDV2Route {
        if text.utf8.elementsEqual(self.route.text.utf8) { return self.route }
        return try OIDV2Route(
            binding: self.binding,
            bindingDigest: self.route.bindingDigest,
            context: self.context,
            hostname: self.hostname,
            text: text,
            previous: self.route)
    }
}
