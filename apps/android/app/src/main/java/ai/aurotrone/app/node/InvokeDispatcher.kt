package ai.o.app.node

import ai.o.app.gateway.InvokeResult
import ai.o.app.protocol.OCalendarCommand
import ai.o.app.protocol.OCallLogCommand
import ai.o.app.protocol.OCameraCommand
import ai.o.app.protocol.OCapability
import ai.o.app.protocol.OContactsCommand
import ai.o.app.protocol.ODeviceCommand
import ai.o.app.protocol.OLocationCommand
import ai.o.app.protocol.OMobileUiCommand
import ai.o.app.protocol.OMotionCommand
import ai.o.app.protocol.ONotificationsCommand
import ai.o.app.protocol.OPhotosCommand
import ai.o.app.protocol.OSmsCommand
import ai.o.app.protocol.OSystemCommand
import ai.o.app.protocol.OTalkCommand

/** Owns Android command bindings and their live advertised/invoke availability. */
class InvokeDispatcher(
  cameraHandler: CameraHandler,
  locationHandler: LocationHandler,
  deviceHandler: DeviceHandler,
  notificationsHandler: NotificationsHandler,
  systemHandler: SystemHandler,
  talkHandler: TalkHandler,
  photosHandler: PhotosHandler,
  contactsHandler: ContactsHandler,
  calendarHandler: CalendarHandler,
  motionHandler: MotionHandler,
  smsHandler: SmsHandler,
  debugHandler: DebugHandler,
  callLogHandler: CallLogHandler,
  mobileUiHandler: MobileUiHandler,
  private val isForeground: () -> Boolean,
  cameraEnabled: () -> Boolean,
  locationEnabled: () -> Boolean,
  sendSmsAvailable: () -> Boolean,
  private val readSmsAvailable: () -> Boolean,
  smsSearchPossible: () -> Boolean,
  callLogAvailable: () -> Boolean,
  photosAvailable: () -> Boolean,
  installedAppsSharingEnabled: () -> Boolean,
  debugBuild: () -> Boolean,
  motionActivityAvailable: () -> Boolean,
  motionPedometerAvailable: () -> Boolean,
  mobileUiAvailable: () -> Boolean,
  private val voiceWakeAvailable: () -> Boolean,
) {
  private class CommandGate(
    val isAvailable: () -> Boolean,
    val unavailable: InvokeResult,
    val isAdvertised: () -> Boolean = isAvailable,
  )

  private class Command(
    val name: String,
    val invoke: suspend (String?) -> InvokeResult,
    val gate: CommandGate? = null,
    val requiresForeground: Boolean = false,
  )

  private val cameraGate =
    CommandGate(cameraEnabled, nodeInvokeError("CAMERA_DISABLED", "enable Camera in Settings"))
  private val locationGate =
    CommandGate(locationEnabled, nodeInvokeError("LOCATION_DISABLED", "enable Location in Settings"))
  private val motionActivityGate =
    CommandGate(motionActivityAvailable, nodeInvokeError("MOTION_UNAVAILABLE", "accelerometer not available"))
  private val motionPedometerGate =
    CommandGate(motionPedometerAvailable, nodeInvokeError("PEDOMETER_UNAVAILABLE", "step counter not available"))
  private val smsUnavailable = nodeInvokeError("SMS_UNAVAILABLE", "SMS not available on this device")
  private val smsSendGate = CommandGate(sendSmsAvailable, smsUnavailable)
  private val smsSearchGate =
    CommandGate(
      isAvailable = { readSmsAvailable() || smsSearchPossible() },
      unavailable = smsUnavailable,
      // Search is advertised before READ_SMS is granted so its handler can request permission.
      isAdvertised = smsSearchPossible,
    )
  private val callLogGate =
    CommandGate(callLogAvailable, nodeInvokeError("CALL_LOG_UNAVAILABLE", "call log not available on this build"))
  private val photosGate =
    CommandGate(photosAvailable, nodeInvokeError("PHOTOS_UNAVAILABLE", "photos not available on this build"))
  private val installedAppsGate =
    CommandGate(installedAppsSharingEnabled, nodeInvokeError("INSTALLED_APPS_SHARING_DISABLED", "enable Installed Apps in Settings"))
  private val debugGate =
    CommandGate(debugBuild, nodeInvokeError("INVALID_REQUEST", "unknown command"))
  private val mobileUiGate =
    CommandGate(mobileUiAvailable, nodeInvokeError("MOBILE_UI_UNAVAILABLE", "accessibility service is not connected"))

  // Keep protocol ordering stable. The same entries advertise and dispatch each bound handler.
  private val commands =
    listOf(
      Command(OSystemCommand.Notify.rawValue, systemHandler::handleSystemNotify),
      Command(OTalkCommand.PttStart.rawValue, talkHandler::handlePttStart),
      Command(OTalkCommand.PttStop.rawValue, talkHandler::handlePttStop),
      Command(OTalkCommand.PttCancel.rawValue, talkHandler::handlePttCancel),
      Command(OTalkCommand.PttOnce.rawValue, talkHandler::handlePttOnce, requiresForeground = true),
      Command(OCameraCommand.List.rawValue, cameraHandler::handleList, cameraGate, requiresForeground = true),
      Command(OCameraCommand.Snap.rawValue, cameraHandler::handleSnap, cameraGate, requiresForeground = true),
      Command(OCameraCommand.Clip.rawValue, cameraHandler::handleClip, cameraGate, requiresForeground = true),
      Command(OLocationCommand.Get.rawValue, locationHandler::handleLocationGet, locationGate),
      Command(ODeviceCommand.Status.rawValue, deviceHandler::handleDeviceStatus),
      Command(ODeviceCommand.Info.rawValue, deviceHandler::handleDeviceInfo),
      Command(ODeviceCommand.Permissions.rawValue, deviceHandler::handleDevicePermissions),
      Command(ODeviceCommand.Health.rawValue, deviceHandler::handleDeviceHealth),
      Command(ODeviceCommand.Apps.rawValue, deviceHandler::handleDeviceApps, installedAppsGate),
      Command(ONotificationsCommand.List.rawValue, notificationsHandler::handleNotificationsList),
      Command(ONotificationsCommand.Actions.rawValue, notificationsHandler::handleNotificationsActions),
      Command(OPhotosCommand.Latest.rawValue, photosHandler::handlePhotosLatest, photosGate),
      Command(OContactsCommand.Search.rawValue, contactsHandler::handleContactsSearch),
      Command(OContactsCommand.Add.rawValue, contactsHandler::handleContactsAdd),
      Command(OCalendarCommand.Events.rawValue, calendarHandler::handleCalendarEvents),
      Command(OCalendarCommand.Add.rawValue, calendarHandler::handleCalendarAdd),
      Command(OMotionCommand.Activity.rawValue, motionHandler::handleMotionActivity, motionActivityGate),
      Command(OMotionCommand.Pedometer.rawValue, motionHandler::handleMotionPedometer, motionPedometerGate),
      Command(OSmsCommand.Send.rawValue, smsHandler::handleSmsSend, smsSendGate),
      Command(OSmsCommand.Search.rawValue, smsHandler::handleSmsSearch, smsSearchGate),
      Command(OCallLogCommand.Search.rawValue, callLogHandler::handleCallLogSearch, callLogGate),
      Command(OMobileUiCommand.Observe.rawValue, mobileUiHandler::handleObserve, mobileUiGate),
      Command(OMobileUiCommand.Act.rawValue, mobileUiHandler::handleAct, mobileUiGate),
      Command("debug.logs", { debugHandler.handleLogs() }, debugGate),
      Command("debug.ed25519", { debugHandler.handleEd25519() }, debugGate),
    )
  private val commandsByName = commands.associateBy(Command::name)

  suspend fun handleInvoke(
    command: String,
    paramsJson: String?,
  ): InvokeResult {
    val binding = commandsByName[command] ?: return nodeInvokeError("INVALID_REQUEST", "unknown command")
    if (binding.requiresForeground && !isForeground()) {
      return nodeInvokeError("NODE_BACKGROUND_UNAVAILABLE", "command requires foreground")
    }
    val gate = binding.gate
    if (gate != null && !gate.isAvailable()) return gate.unavailable
    return binding.invoke(paramsJson)
  }

  fun buildInvokeCommands(): List<String> = commands.filter { it.gate?.isAdvertised?.invoke() != false }.map(Command::name)

  fun buildCapabilities(): List<String> =
    buildList {
      add(OCapability.Device.rawValue)
      add(OCapability.Notifications.rawValue)
      add(OCapability.System.rawValue)
      if (cameraGate.isAvailable()) add(OCapability.Camera.rawValue)
      // A promptable search alone does not advertise the SMS capability.
      if (smsSendGate.isAvailable() || readSmsAvailable()) add(OCapability.Sms.rawValue)
      add(OCapability.Talk.rawValue)
      if (locationGate.isAvailable()) add(OCapability.Location.rawValue)
      if (photosGate.isAvailable()) add(OCapability.Photos.rawValue)
      add(OCapability.Contacts.rawValue)
      add(OCapability.Calendar.rawValue)
      if (motionActivityGate.isAvailable() || motionPedometerGate.isAvailable()) add(OCapability.Motion.rawValue)
      if (callLogGate.isAvailable()) add(OCapability.CallLog.rawValue)
      if (voiceWakeAvailable()) add(OCapability.VoiceWake.rawValue)
      if (mobileUiGate.isAvailable()) add(OCapability.MobileUI.rawValue)
    }
}

/** Talk-mode command adapter implemented by the voice subsystem. */
interface TalkHandler {
  /** Starts a push-to-talk capture session and keeps it open until stop or cancel. */
  suspend fun handlePttStart(paramsJson: String?): InvokeResult

  /** Finishes the active push-to-talk capture and submits recognized speech. */
  suspend fun handlePttStop(paramsJson: String?): InvokeResult

  /** Aborts the active push-to-talk capture without submitting speech. */
  suspend fun handlePttCancel(paramsJson: String?): InvokeResult

  /** Runs a bounded one-shot push-to-talk capture. */
  suspend fun handlePttOnce(paramsJson: String?): InvokeResult
}
