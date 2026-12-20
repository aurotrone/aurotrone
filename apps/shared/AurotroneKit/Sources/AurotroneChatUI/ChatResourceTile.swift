#if os(iOS)
import OKit
import SwiftUI

public struct ChatResourceTile<Lead: View, Detail: View, Trailing: View>: View {
    @ScaledMetric(relativeTo: .footnote) private var leadSide: CGFloat = 36
    let name: String
    let official: Bool
    let nameLineLimit: Int
    let lead: Lead
    let detail: Detail
    let trailing: Trailing

    public init(
        name: String,
        nameLineLimit: Int = 1,
        official: Bool = false,
        @ViewBuilder lead: () -> Lead,
        @ViewBuilder detail: () -> Detail,
        @ViewBuilder trailing: () -> Trailing = { EmptyView() })
    {
        self.official = official
        self.name = name
        self.nameLineLimit = nameLineLimit
        self.lead = lead()
        self.detail = detail()
        self.trailing = trailing()
    }

    public var body: some View {
        let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)
        HStack(spacing: 10) {
            self.lead
                .foregroundStyle(Color(uiColor: OIOSBrand.secondaryText))
                .frame(width: self.leadSide, height: self.leadSide)
                .background(
                    OChatTheme.assistantText.opacity(0.07),
                    in: RoundedRectangle(cornerRadius: 7, style: .continuous))
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text(verbatim: self.name).lineLimit(self.nameLineLimit)
                    if self.official {
                        Image(systemName: "checkmark.seal.fill")
                            .foregroundStyle(OChatTheme.accent)
                            .accessibilityLabel("Official")
                    }
                }
                .font(OChatTypography.body(size: 13, weight: .medium, relativeTo: .footnote))
                .foregroundStyle(OChatTheme.assistantText)
                self.detail
                    .font(OChatTypography.caption)
                    .foregroundStyle(Color(uiColor: OIOSBrand.tertiaryText))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            self.trailing
                .foregroundStyle(Color(uiColor: OIOSBrand.tertiaryText))
        }
        .padding(.vertical, 9)
        .padding(.leading, 9)
        .padding(.trailing, 12)
        .background(Color(uiColor: OIOSBrand.raisedSurface), in: shape)
        .overlay(shape.strokeBorder(Color(uiColor: OIOSBrand.border), lineWidth: 1))
        .contentShape(shape)
    }
}
#endif
