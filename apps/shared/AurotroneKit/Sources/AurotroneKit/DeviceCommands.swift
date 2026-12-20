import Foundation

public enum ODeviceCommand: String, Codable, Sendable {
    case status = "device.status"
    case info = "device.info"
}

public enum OBatteryState: String, Codable, Sendable {
    case unknown
    case unplugged
    case charging
    case full
}

public enum OThermalState: String, Codable, Sendable {
    case nominal
    case fair
    case serious
    case critical
}

public enum ONetworkPathStatus: String, Codable, Sendable {
    case satisfied
    case unsatisfied
    case requiresConnection
}

public enum ONetworkInterfaceType: String, Codable, Sendable {
    case wifi
    case cellular
    case wired
    case other
}

public struct OBatteryStatusPayload: Codable, Sendable, Equatable {
    public var level: Double?
    public var levelPercent: Int?
    public var state: OBatteryState
    public var lowPowerModeEnabled: Bool

    public init(
        level: Double?,
        state: OBatteryState,
        lowPowerModeEnabled: Bool,
        levelPercent: Int? = nil)
    {
        self.level = level
        self.levelPercent = levelPercent
        self.state = state
        self.lowPowerModeEnabled = lowPowerModeEnabled
    }
}

public struct OThermalStatusPayload: Codable, Sendable, Equatable {
    public var state: OThermalState

    public init(state: OThermalState) {
        self.state = state
    }
}

public struct OStorageStatusPayload: Codable, Sendable, Equatable {
    public var totalBytes: Int64
    public var freeBytes: Int64
    public var usedBytes: Int64

    public init(totalBytes: Int64, freeBytes: Int64, usedBytes: Int64) {
        self.totalBytes = totalBytes
        self.freeBytes = freeBytes
        self.usedBytes = usedBytes
    }
}

public struct ONetworkStatusPayload: Codable, Sendable, Equatable {
    public var status: ONetworkPathStatus
    public var isExpensive: Bool
    public var isConstrained: Bool
    public var interfaces: [ONetworkInterfaceType]

    public init(
        status: ONetworkPathStatus,
        isExpensive: Bool,
        isConstrained: Bool,
        interfaces: [ONetworkInterfaceType])
    {
        self.status = status
        self.isExpensive = isExpensive
        self.isConstrained = isConstrained
        self.interfaces = interfaces
    }
}

public struct ODeviceStatusPayload: Codable, Sendable, Equatable {
    public var battery: OBatteryStatusPayload
    public var thermal: OThermalStatusPayload
    public var storage: OStorageStatusPayload
    public var network: ONetworkStatusPayload
    public var uptimeSeconds: Double

    public init(
        battery: OBatteryStatusPayload,
        thermal: OThermalStatusPayload,
        storage: OStorageStatusPayload,
        network: ONetworkStatusPayload,
        uptimeSeconds: Double)
    {
        self.battery = battery
        self.thermal = thermal
        self.storage = storage
        self.network = network
        self.uptimeSeconds = uptimeSeconds
    }
}

public struct ODeviceInfoPayload: Codable, Sendable, Equatable {
    public var deviceName: String
    public var modelIdentifier: String
    public var systemName: String
    public var systemVersion: String
    public var appVersion: String
    public var appBuild: String
    public var locale: String

    public init(
        deviceName: String,
        modelIdentifier: String,
        systemName: String,
        systemVersion: String,
        appVersion: String,
        appBuild: String,
        locale: String)
    {
        self.deviceName = deviceName
        self.modelIdentifier = modelIdentifier
        self.systemName = systemName
        self.systemVersion = systemVersion
        self.appVersion = appVersion
        self.appBuild = appBuild
        self.locale = locale
    }
}
