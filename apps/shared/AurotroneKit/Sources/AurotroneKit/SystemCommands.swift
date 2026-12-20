import Foundation

public enum OSystemCommand: String, Codable, Sendable {
    case run = "system.run"
    case which = "system.which"
    case notify = "system.notify"
    case execApprovalsGet = "system.execApprovals.get"
    case execApprovalsSet = "system.execApprovals.set"
}

public enum OFileSystemCommand: String, Codable, Sendable {
    case listDir = "fs.listDir"
}

public enum ONotificationPriority: String, Codable, Sendable {
    case passive
    case active
    case timeSensitive
}

public enum ONotificationDelivery: String, Codable, Sendable {
    case system
    case overlay
    case auto
}

public struct OSystemNotifyParams: Codable, Sendable, Equatable {
    public var title: String
    public var body: String
    public var sound: String?
    public var priority: ONotificationPriority?
    public var delivery: ONotificationDelivery?

    public init(
        title: String,
        body: String,
        sound: String? = nil,
        priority: ONotificationPriority? = nil,
        delivery: ONotificationDelivery? = nil)
    {
        self.title = title
        self.body = body
        self.sound = sound
        self.priority = priority
        self.delivery = delivery
    }
}
