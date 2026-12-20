import ActivityKit
import AppIntents
import SwiftUI
import WidgetKit

/// The agent's avatar, one status mark and one line, in the Dynamic Island, on the Lock Screen and
/// in StandBy.
struct OLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: OActivityAttributes.self) { context in
            let model = Model(context: context)
            OActivityLockScreenView(
                presentation: model.presentation,
                avatar: model.avatar,
                badge: model.badge,
                samples: model.samples,
                controls: model.controls)
                .activityBackgroundTint(OActivityPalette.lockBackground)
                .activitySystemActionForegroundColor(OActivityPalette.ink)
                .widgetURL(model.link)
        } dynamicIsland: { context in
            let model = Model(context: context)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    OActivityAvatar(
                        image: model.avatar,
                        badge: model.badge,
                        size: OActivityMetrics.expandedAvatar,
                        dims: model.presentation.dimsAvatar)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    OActivityExpandedBodyView(
                        presentation: model.presentation,
                        samples: model.samples,
                        controls: model.controls)
                }
            } compactLeading: {
                OActivityAvatar(
                    image: model.avatar,
                    badge: model.badge,
                    size: OActivityMetrics.compactAvatar,
                    dims: model.presentation.dimsAvatar)
            } compactTrailing: {
                OActivityMarkView(mark: model.presentation.compactMark, samples: model.samples)
            } minimal: {
                OActivityAvatar(
                    image: model.avatar,
                    badge: model.badge,
                    size: OActivityMetrics.compactAvatar,
                    dims: model.presentation.dimsAvatar,
                    tone: model.presentation.minimalTone)
            }
            // The board's insets: 20 pt at the sides, 12 above the avatar, 18 below the last row.
            // The system's larger defaults would push two rows of buttons past the 160 pt limit.
            .contentMargins(.horizontal, 20, for: .expanded)
            .contentMargins(.top, 12, for: .expanded)
            .contentMargins(.bottom, 18, for: .expanded)
            .widgetURL(model.link)
            .keylineTint(model.presentation.minimalTone.map(OActivityPalette.tone))
        }
    }
}

/// Everything one render needs, read once from the context.
private struct Model {
    let presentation: OActivityPresentation
    let avatar: UIImage?
    let badge: String
    let samples: [Double]
    let sessionKey: String
    let link: URL?
    let state: OActivityAttributes.ContentState

    init(context: ActivityViewContext<OActivityAttributes>) {
        self.sessionKey = context.attributes.sessionKey
        self.state = context.state
        self.presentation = OActivityPresentation(state: context.state, isStale: context.isStale)
        self.avatar = OActivityAvatarStore.image(named: context.state.avatarFile)
        self.badge = context.state.badge ?? Self.initials(context.attributes.agentName)
        self.samples = (context.state.voiceSamples ?? []).map { Double($0) / 255 }
        self.link = OActivityLink.url(sessionKey: context.attributes.sessionKey)
    }

    private static func initials(_ name: String) -> String {
        let words = name.split { $0.isWhitespace || $0 == "-" || $0 == "_" }
        let value = words.prefix(2).compactMap(\.first).map(String.init).joined()
        return value.isEmpty ? "OC" : value.uppercased()
    }

    var controls: OActivityControls<AnyView, AnyView, AnyView, AnyView> {
        let state = self.state
        let link = self.link
        return OActivityControls(
            action: { action in
                switch action {
                case .deny, .allowOnce:
                    let decision: OActivityDecision = action == .deny ? .deny : .allowOnce
                    return AnyView(Button(intent: OActivityApprovalIntent(
                        approvalID: state.approvalID ?? "",
                        decision: decision))
                    {
                        OActivityButtonLabel(title: action.title, primary: action.isPrimary)
                    }
                    .buttonStyle(.plain))
                case let .option(number, _):
                    return AnyView(Button(intent: OActivityAnswerIntent(
                        questionID: state.questionID ?? "",
                        optionNumber: number))
                    {
                        OActivityButtonLabel(title: action.title, primary: action.isPrimary)
                    }
                    .buttonStyle(.plain))
                case .review, .answer:
                    // Review and Answer open the session, where the request waits.
                    let label = OActivityButtonLabel(title: action.title, primary: true)
                    guard let link else { return AnyView(label) }
                    return AnyView(Link(destination: link) { label })
                }
            },
            mute: { isMuted, size in
                AnyView(Button(intent: OActivityMuteIntent()) {
                    OActivityRoundButtonLabel(kind: .mute(on: isMuted), size: size)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(isMuted ? Text("Unmute") : Text("Mute")))
            },
            endCall: { size in
                AnyView(Button(intent: OActivityEndCallIntent()) {
                    OActivityRoundButtonLabel(kind: .endCall, size: size)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Text("End call")))
            },
            stop: {
                AnyView(Button(intent: OActivityStopWorkIntent(sessionKey: self.sessionKey)) {
                    OActivityStopLabel()
                }
                .buttonStyle(.plain))
            })
    }
}
