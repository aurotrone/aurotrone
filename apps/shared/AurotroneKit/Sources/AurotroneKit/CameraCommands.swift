import Foundation

public enum OCameraCommand: String, Codable, Sendable {
    case list = "camera.list"
    case snap = "camera.snap"
    case clip = "camera.clip"
    case ptzStatus = "camera.ptz.status"
    case ptzControl = "camera.ptz.control"
}

public enum OCameraPTZOperation: String, Codable, Sendable {
    case set
    case move
    case home
}

public struct OCameraPTZAxisValues: Codable, Sendable, Equatable {
    public var panDegrees: Double?
    public var tiltDegrees: Double?
    public var zoomPercent: Double?

    public init(
        panDegrees: Double? = nil,
        tiltDegrees: Double? = nil,
        zoomPercent: Double? = nil)
    {
        self.panDegrees = panDegrees
        self.tiltDegrees = tiltDegrees
        self.zoomPercent = zoomPercent
    }
}

public struct OCameraPTZStatusParams: Codable, Sendable, Equatable {
    public var deviceId: String

    public init(deviceId: String) {
        self.deviceId = deviceId
    }
}

public struct OCameraPTZControlParams: Codable, Sendable, Equatable {
    public var deviceId: String
    public var operation: OCameraPTZOperation
    public var target: OCameraPTZAxisValues?
    public var delta: OCameraPTZAxisValues?

    public init(
        deviceId: String,
        operation: OCameraPTZOperation,
        target: OCameraPTZAxisValues? = nil,
        delta: OCameraPTZAxisValues? = nil)
    {
        self.deviceId = deviceId
        self.operation = operation
        self.target = target
        self.delta = delta
    }
}

public enum OCameraFacing: String, Codable, Sendable {
    case back
    case front
}

public enum OCameraImageFormat: String, Codable, Sendable {
    case jpg
    case jpeg
}

public enum OCameraVideoFormat: String, Codable, Sendable {
    case mp4
}

public struct OCameraSnapParams: Codable, Sendable, Equatable {
    public var facing: OCameraFacing?
    public var maxWidth: Int?
    public var quality: Double?
    public var format: OCameraImageFormat?
    public var deviceId: String?
    public var delayMs: Int?

    public init(
        facing: OCameraFacing? = nil,
        maxWidth: Int? = nil,
        quality: Double? = nil,
        format: OCameraImageFormat? = nil,
        deviceId: String? = nil,
        delayMs: Int? = nil)
    {
        self.facing = facing
        self.maxWidth = maxWidth
        self.quality = quality
        self.format = format
        self.deviceId = deviceId
        self.delayMs = delayMs
    }
}

public struct OCameraClipParams: Codable, Sendable, Equatable {
    public var facing: OCameraFacing?
    public var durationMs: Int?
    public var includeAudio: Bool?
    public var format: OCameraVideoFormat?
    public var deviceId: String?

    public init(
        facing: OCameraFacing? = nil,
        durationMs: Int? = nil,
        includeAudio: Bool? = nil,
        format: OCameraVideoFormat? = nil,
        deviceId: String? = nil)
    {
        self.facing = facing
        self.durationMs = durationMs
        self.includeAudio = includeAudio
        self.format = format
        self.deviceId = deviceId
    }
}
