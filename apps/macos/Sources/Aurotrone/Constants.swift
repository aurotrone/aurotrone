import Foundation

// Stable identifier used for both the macOS LaunchAgent label and Nix-managed defaults suite.
// nix-o writes app defaults into this suite to survive app bundle identifier churn.
let launchdLabel = "ai.o.mac"
var gatewayLaunchdLabel: String {
    AppProfile.current.gatewayLaunchAgentLabel
}

let nodeLaunchdLabel = "ai.o.node"
let onboardingVersionKey = "o.onboardingVersion"
let onboardingSeenKey = "o.onboardingSeen"
/// Fingerprint of the config file's `gateway` section at the moment the user chose "Set up later".
/// While it matches the file, the app has no primary Gateway; any other writer's edit retires it.
let primaryGatewayDeferredFingerprintKey = "o.primaryGatewayDeferredFingerprint"
let onboardingSystemAgentPendingKey = "o.onboardingSystemAgentPending"
// Pre-rename releases persisted pending activations under the Crestodian key.
let onboardingSystemAgentPendingRetiredKey = "o.onboardingCrestodianPending"
let currentOnboardingVersion = 8
let pauseDefaultsKey = "o.pauseEnabled"
let iconAnimationsEnabledKey = "o.iconAnimationsEnabled"
let swabbleEnabledKey = "o.swabbleEnabled"
let swabbleTriggersKey = "o.swabbleTriggers"
let voiceWakeTriggerChimeKey = "o.voiceWakeTriggerChime"
let voiceWakeSendChimeKey = "o.voiceWakeSendChime"
let showDockIconKey = "o.showDockIcon"
let nativeExperienceEnabledKey = "o.nativeExperienceEnabled"
let appIconStyleKey = "o.appIconStyle"
let defaultVoiceWakeTriggers = ["aurotrone"]
let voiceWakeMaxWords = 32
let voiceWakeMaxWordLength = 64
let voiceWakeMicKey = "o.voiceWakeMicID"
let voiceWakeMicNameKey = "o.voiceWakeMicName"
let voiceWakeLocaleKey = "o.voiceWakeLocaleID"
let voiceWakeAdditionalLocalesKey = "o.voiceWakeAdditionalLocaleIDs"
let voicePushToTalkEnabledKey = "o.voicePushToTalkEnabled"
let voiceWakeTriggersTalkModeKey = "o.voiceWakeTriggersTalkMode"
let talkEnabledKey = "o.talkEnabled"
let talkRealtimeRelayEnabledKey = "o.talkRealtimeRelayEnabled"
let talkPhaseSoundsEnabledKey = "o.talkPhaseSoundsEnabled"
let talkShiftToStopEnabledKey = "o.talkShiftToStopEnabled"
let iconOverrideKey = "o.iconOverride"
let connectionModeKey = "o.connectionMode"
let hostsLocalGatewayWithRemotePrimaryKey = "o.localGateway.hostWithRemotePrimary"
let remoteTargetKey = "o.remoteTarget"
let remoteIdentityKey = "o.remoteIdentity"
let remoteProjectRootKey = "o.remoteProjectRoot"
let remoteCliPathKey = "o.remoteCliPath"
let canvasEnabledKey = "o.canvasEnabled"
let quickChatEnabledKey = "o.quickChatEnabled"
let cameraEnabledKey = "o.cameraEnabled"
let desktopSharingEnabledKey = "o.desktopSharingEnabled"
let computerControlEnabledKey = "o.computerControlEnabled"
let computerControlProviderKey = "o.computerControlProvider"
let cookieSyncEnabledKey = "o.cookieSyncEnabled"
let cookieSyncIntoProfileKey = "o.cookieSyncIntoProfile"
let cookieSyncDomainsKey = "o.cookieSyncDomains"

func isTalkRealtimeRelayEnabled(defaults: UserDefaults = AppDefaults.standard) -> Bool {
    defaults.object(forKey: talkRealtimeRelayEnabledKey) as? Bool ?? false
}

func isComputerControlEnabled(
    defaults: UserDefaults = AppDefaults.standard,
    launchPlan: AppLaunchRuntimePlan = .current) -> Bool
{
    // object(forKey:) preserves an explicit false; bool(forKey:) would conflate it with an unset default.
    let storedValue = defaults.object(forKey: computerControlEnabledKey) as? Bool ?? true
    return launchPlan.resolveComputerControlEnabled(storedValue)
}

let activeComputerPresenceEnabledKey = "o.activeComputerPresenceEnabled"
let locationModeKey = "o.locationMode"
let locationPreciseKey = "o.locationPreciseEnabled"
let peekabooBridgeEnabledKey = "o.peekabooBridgeEnabled"
let deepLinkKeyKey = "o.deepLinkKey"
let cliInstallPromptedVersionKey = "o.cliInstallPromptedVersion"
let cliInstallPolicyKey = "o.cliInstallPolicy"
let cliManagedRestartPendingKey = "o.cliManagedRestartPending"
let postAppUpdateReceiptKey = "o.postAppUpdateReceipt"
let lastLaunchedAppVersionKey = "o.lastLaunchedAppVersion"
let cliValidatedExecutableKey = "o.cliValidatedExecutable"
let cliValidatedVersionKey = "o.cliValidatedVersion"
let macNodeIdentityProfileKey = "o.macNodeIdentityProfile"
let heartbeatsEnabledKey = "o.heartbeatsEnabled"
let debugPaneEnabledKey = "o.debugPaneEnabled"
let debugFileLogEnabledKey = "o.debug.fileLogEnabled"
let appLogLevelKey = "o.debug.appLogLevel"

let nativeConversationForcedKey = "o.chat.useNativeConversation"
