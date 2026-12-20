#if os(iOS)
import OKit
import SwiftUI

/// A decision that waits in the chat: a question, an approval or a plan. The title says what is being decided;
/// the content holds the choices or the request; the footer holds at most one quiet action and one filled one.
public struct ODecisionCard<Trailing: View, Content: View, Footer: View>: View {
    private let title: Text
    private let error: String?
    private let trailing: Trailing
    private let content: Content
    private let footer: Footer

    public init(
        _ title: Text,
        error: String? = nil,
        @ViewBuilder trailing: () -> Trailing,
        @ViewBuilder content: () -> Content,
        @ViewBuilder footer: () -> Footer)
    {
        self.title = title
        self.error = error
        self.trailing = trailing()
        self.content = content()
        self.footer = footer()
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                self.title
                    .font(OChatTypography.display(
                        size: ODecisionCardMetrics.textSize,
                        weight: .semibold,
                        relativeTo: .subheadline))
                    .foregroundStyle(Color(uiColor: OIOSBrand.strongText))
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .accessibilityAddTraits(.isHeader)
                self.trailing
                    .font(OChatTypography.body(size: 13, weight: .regular, relativeTo: .footnote))
                    .monospacedDigit()
                    .foregroundStyle(Color(uiColor: OIOSBrand.tertiaryText))
            }
            .padding(.horizontal, 2)
            .padding(.top, 2)
            .padding(.bottom, 10)
            self.content
            if let error {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Image(systemName: "exclamationmark.circle")
                        .font(.system(size: 12, weight: .medium))
                        .accessibilityHidden(true)
                    Text(verbatim: error)
                        .font(OChatTypography.body(size: 13, weight: .regular, relativeTo: .footnote))
                        .fixedSize(horizontal: false, vertical: true)
                }
                .foregroundStyle(Color(uiColor: OIOSBrand.danger))
                .padding(.horizontal, 2)
                .padding(.top, 10)
            }
            HStack(spacing: 6) { self.footer }
                .frame(maxWidth: .infinity, alignment: .trailing)
                .padding(.top, 12)
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .AurotroneDecisionSurface()
    }
}

public enum ODecisionCardMetrics {
    /// The card's corner. The cell inside it keeps 10, so the corners stay concentric over the 12 pt margin.
    public static let cornerRadius: CGFloat = 22
    public static let wellRadius: CGFloat = 10
    public static let rowHeight: CGFloat = 44
    /// The card reads at the transcript's size, like the message beside it.
    public static let textSize: CGFloat = OChatTypography.transcriptBodySize
    public static let buttonHeight: CGFloat = 34
}

extension View {
    func AurotroneDecisionSurface() -> some View {
        self.background(
            Color(uiColor: OIOSBrand.raisedSurface),
            in: RoundedRectangle(cornerRadius: ODecisionCardMetrics.cornerRadius, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: ODecisionCardMetrics.cornerRadius, style: .continuous)
                    .strokeBorder(Color(uiColor: OIOSBrand.border), lineWidth: 1)
                    .allowsHitTesting(false)
            }
    }

    /// The card's inner cell: the choices, the command or the request.
    public func AurotroneDecisionWell() -> some View {
        self.background(
            Color(uiColor: OIOSBrand.mutedSurface),
            in: RoundedRectangle(cornerRadius: ODecisionCardMetrics.wellRadius, style: .continuous))
            .clipShape(RoundedRectangle(cornerRadius: ODecisionCardMetrics.wellRadius, style: .continuous))
    }
}

/// The footer's two buttons at the transcript's size: the quiet one is text only, the filled one is ink.
public struct ODecisionButtonStyle: ButtonStyle {
    private let isProminent: Bool
    @Environment(\.isEnabled) private var isEnabled

    public static var quiet: Self {
        Self(isProminent: false)
    }

    public static var prominent: Self {
        Self(isProminent: true)
    }

    private init(isProminent: Bool) {
        self.isProminent = isProminent
    }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(OChatTypography.body(
                size: ODecisionCardMetrics.textSize,
                weight: .medium,
                relativeTo: .subheadline))
            .lineLimit(1)
            .padding(.horizontal, self.isProminent ? 14 : 10)
            .frame(minHeight: ODecisionCardMetrics.buttonHeight)
            .foregroundStyle(Color(uiColor: self.isProminent ? OIOSBrand.prominentForeground : OIOSBrand
                    .strongText))
            .background {
                if self.isProminent {
                    Capsule().fill(Color(uiColor: OIOSBrand.prominentFill))
                }
            }
            // The touch area stays 44 pt tall over the smaller capsule; the layout keeps the capsule's height.
            .frame(minHeight: ODecisionCardMetrics.rowHeight)
            .contentShape(Rectangle())
            .padding(.vertical, (ODecisionCardMetrics.buttonHeight - ODecisionCardMetrics.rowHeight) / 2)
            .opacity(self.isEnabled ? (configuration.isPressed ? 0.7 : 1) : 0.38)
    }
}
#endif
