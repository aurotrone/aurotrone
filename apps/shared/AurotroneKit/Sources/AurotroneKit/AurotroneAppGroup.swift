import Foundation

public enum OAppGroup {
    public static let canonicalIdentifier = "group.ai.ofoundation.app.shared"

    public static var identifier: String {
        let raw = Bundle.main.object(forInfoDictionaryKey: "OAppGroupIdentifier") as? String
        return raw?.trimmedNonEmpty ?? self.canonicalIdentifier
    }
}
