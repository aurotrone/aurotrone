import Foundation

public enum ORemindersCommand: String, Codable, Sendable {
    case list = "reminders.list"
    case add = "reminders.add"
}

public enum OReminderStatusFilter: String, Codable, Sendable {
    case incomplete
    case completed
    case all
}

public struct ORemindersListParams: Codable, Sendable, Equatable {
    public var status: OReminderStatusFilter?
    public var limit: Int?

    public init(status: OReminderStatusFilter? = nil, limit: Int? = nil) {
        self.status = status
        self.limit = limit
    }
}

public struct ORemindersAddParams: Codable, Sendable, Equatable {
    public var title: String
    public var dueISO: String?
    public var notes: String?
    public var listId: String?
    public var listName: String?

    public init(
        title: String,
        dueISO: String? = nil,
        notes: String? = nil,
        listId: String? = nil,
        listName: String? = nil)
    {
        self.title = title
        self.dueISO = dueISO
        self.notes = notes
        self.listId = listId
        self.listName = listName
    }
}

public struct OReminderPayload: Codable, Sendable, Equatable {
    public var identifier: String
    public var title: String
    public var dueISO: String?
    public var completed: Bool
    public var listName: String?
    public var notes: String?

    public init(
        identifier: String,
        title: String,
        dueISO: String? = nil,
        completed: Bool,
        listName: String? = nil,
        notes: String? = nil)
    {
        self.identifier = identifier
        self.title = title
        self.dueISO = dueISO
        self.completed = completed
        self.listName = listName
        self.notes = notes
    }
}

public struct ORemindersListPayload: Codable, Sendable, Equatable {
    public var reminders: [OReminderPayload]

    public init(reminders: [OReminderPayload]) {
        self.reminders = reminders
    }
}

public struct ORemindersAddPayload: Codable, Sendable, Equatable {
    public var reminder: OReminderPayload

    public init(reminder: OReminderPayload) {
        self.reminder = reminder
    }
}
