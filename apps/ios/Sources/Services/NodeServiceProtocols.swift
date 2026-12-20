import CoreLocation
import Foundation
import OKit

struct OCameraSnapResult: Encodable, Sendable {
    let format: String
    let base64: String
    let width: Int
    let height: Int
}

struct OCameraClipResult: Encodable, Sendable {
    let format: String
    let base64: String
    let durationMs: Int
    let hasAudio: Bool
}

struct OCameraDeviceInfo: Codable, Sendable {
    var id: String
    var name: String
    var position: String
    var deviceType: String
}

protocol CameraServicing: Sendable {
    func listDevices() async -> [OCameraDeviceInfo]
    func snap(
        params: OCameraSnapParams,
        defaultFacing: OCameraFacing) async throws -> OCameraSnapResult
    func clip(
        params: OCameraClipParams,
        defaultFacing: OCameraFacing) async throws -> OCameraClipResult
}

protocol ScreenRecordingServicing: Sendable {
    func record(
        screenIndex: Int?,
        durationMs: Int?,
        fps: Double?,
        includeAudio: Bool?,
        outPath: String?) async throws -> String
}

@MainActor
protocol LocationServicing: Sendable {
    func authorizationStatus() -> CLAuthorizationStatus
    func accuracyAuthorization() -> CLAccuracyAuthorization
    func authorizationSnapshot() -> LocationAuthorizationSnapshot
    func ensureAuthorization(
        mode: OLocationMode,
        isCurrent: @MainActor () -> Bool) async -> CLAuthorizationStatus
    func currentLocation(
        params: OLocationGetParams,
        desiredAccuracy: OLocationAccuracy,
        maxAgeMs: Int?,
        timeoutMs: Int?) async throws -> CLLocation
    func setBackgroundLocationUpdatesEnabled(_ enabled: Bool)
    func setAuthorizationChangeHandler(
        _ handler: @escaping @MainActor @Sendable (LocationAuthorizationSnapshot) -> Void)
    func startMonitoringSignificantLocationChanges(onUpdate: @escaping @Sendable (CLLocation) -> Void)
    func stopMonitoringSignificantLocationChanges()
}

@MainActor
protocol DeviceStatusServicing: Sendable {
    func status() async throws -> ODeviceStatusPayload
    func info() -> ODeviceInfoPayload
}

protocol PhotosServicing: Sendable {
    func latest(params: OPhotosLatestParams) async throws -> OPhotosLatestPayload
}

protocol ContactsServicing: Sendable {
    func search(params: OContactsSearchParams) async throws -> OContactsSearchPayload
    func add(params: OContactsAddParams) async throws -> OContactsAddPayload
}

protocol CalendarServicing: Sendable {
    func events(params: OCalendarEventsParams) async throws -> OCalendarEventsPayload
    func add(params: OCalendarAddParams) async throws -> OCalendarAddPayload
}

protocol RemindersServicing: Sendable {
    func list(params: ORemindersListParams) async throws -> ORemindersListPayload
    func add(params: ORemindersAddParams) async throws -> ORemindersAddPayload
}

protocol MotionServicing: Sendable {
    func activities(params: OMotionActivityParams) async throws -> OMotionActivityPayload
    func pedometer(params: OPedometerParams) async throws -> OPedometerPayload
}

typealias WatchMessagingStatus = OWatchStatusPayload

struct WatchExecApprovalResolveEvent: Codable, Equatable, Sendable {
    var replyId: String
    var approvalId: String
    var gatewayStableID: String?
    var decision: OWatchExecApprovalDecision
    var sentAtMs: Int64?
    var transport: String
}

typealias WatchExecApprovalSnapshotRequestItem = OWatchExecApprovalSnapshotRequestItem

struct WatchExecApprovalSnapshotRequestEvent: Equatable, Sendable {
    var requestId: String
    var gatewayStableID: String?
    var heldApprovals: [WatchExecApprovalSnapshotRequestItem] = []
    var sentAtMs: Int64?
    var transport: String
}

struct WatchAppSnapshotRequestEvent: Equatable, Sendable {
    var requestId: String
    var sentAtMs: Int64?
    var transport: String
}

struct WatchAppCommandEvent: Codable, Equatable, Sendable {
    var commandId: String
    var command: OWatchAppCommand
    var sessionKey: String?
    var gatewayStableID: String?
    var text: String?
    var sentAtMs: Int64?
    var transport: String
}

typealias WatchNotificationSendResult = OWatchNotifyPayload

protocol WatchMessagingServicing: AnyObject, Sendable {
    func status() async -> WatchMessagingStatus
    func setStatusHandler(_ handler: (@Sendable (WatchMessagingStatus) -> Void)?)
    func setChatDeliveryHandler(
        _ handler: (@Sendable (OWatchChatDeliveryCommand) async throws -> Void)?)
    func setChatDeliveryReceiptAckHandler(
        _ handler: (@Sendable (OWatchChatDeliveryReceiptAck) async throws -> Void)?)
    func setLegacyChatRejectedHandler(_ handler: (@Sendable () -> Void)?)
    func setExecApprovalResolveHandler(_ handler: (@Sendable (WatchExecApprovalResolveEvent) -> Void)?)
    func setExecApprovalSnapshotRequestHandler(
        _ handler: (@Sendable (WatchExecApprovalSnapshotRequestEvent) -> Void)?)
    func setAppSnapshotRequestHandler(_ handler: (@Sendable (WatchAppSnapshotRequestEvent) -> Void)?)
    func setAppCommandHandler(_ handler: (@Sendable (WatchAppCommandEvent) -> Void)?)
    func sendDirectNodeSetup(setupCode: String) async throws -> WatchNotificationSendResult
    func sendNotification(
        id: String,
        params: OWatchNotifyParams,
        gatewayStableID: String?,
        chatDeliveryContext: OWatchChatDeliveryContext?) async throws -> WatchNotificationSendResult
    func sendExecApprovalPrompt(
        _ message: OWatchExecApprovalPromptMessage) async throws -> WatchNotificationSendResult
    func sendExecApprovalResolved(
        _ message: OWatchExecApprovalResolvedMessage) async throws -> WatchNotificationSendResult
    func sendExecApprovalExpired(
        _ message: OWatchExecApprovalExpiredMessage) async throws -> WatchNotificationSendResult
    func syncExecApprovalSnapshot(
        _ message: OWatchExecApprovalSnapshotMessage) async throws -> WatchNotificationSendResult
    func syncAppSnapshot(
        _ message: OWatchAppSnapshotMessage) async throws -> WatchNotificationSendResult
    func sendChatDeliveryReceipt(
        _ receipt: OWatchChatDeliveryReceipt) async throws -> WatchNotificationSendResult
}
