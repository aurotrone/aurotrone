import Foundation
import OKit
import Testing
@testable import OChatUI

/// Tool-result diff metadata rides on `OChatMessage.details`; every
/// field-enumerating message rebuild must carry it or inline diffs silently
/// disappear after cache-warm reconciliation.
@Suite("ChatMessageDetailsPreservation")
struct ChatMessageDetailsPreservationTests {
    private func toolResultMessage(id: UUID = UUID()) -> OChatMessage {
        OChatMessage(
            id: id,
            role: "toolResult",
            content: [
                OChatMessageContent(type: "text", text: "Successfully replaced 1 block(s)."),
            ],
            timestamp: 1,
            transcriptMessageID: "tool-result",
            toolCallId: "call-1",
            toolName: "edit",
            details: AnyCodable(["diff": AnyCodable("+1 added\n-1 removed")]))
    }

    private func systemNoticeMessage(id: UUID = UUID()) -> OChatMessage {
        OChatMessage(
            id: id,
            role: "user",
            content: [
                OChatMessageContent(
                    type: "text",
                    text: "[System] gateway restarted",
                    preview: OChatCanvasPreview(
                        kind: "canvas",
                        surface: "assistant_message",
                        render: "url",
                        title: "Restart details",
                        preferredHeight: 320,
                        url: "/__o__/canvas/restart",
                        viewId: "restart-preview",
                        sandbox: "scripts"),
                    runId: "restart-run"),
            ],
            timestamp: 2,
            provenance: OChatInputProvenance(
                kind: "internal_system",
                sourceTool: "restart-sentinel"))
    }

    @MainActor @Test func `decode pipeline keeps message details`() async throws {
        let payloadData = try JSONEncoder().encode([self.toolResultMessage(), self.systemNoticeMessage()])
        let anyMessages = try JSONDecoder().decode([AnyCodable].self, from: payloadData)
        let activity = try JSONDecoder().decode(
            [OChatHistoryActivity].self,
            from: Data(#"[{"messageId":"tool-result","items":[]}]"#.utf8))
        let decoded = await OChatViewModel.decodeMessages(anyMessages, activity: activity)

        #expect(decoded.first?.activity == [])
        #expect(decoded.last?.activity == nil)
        #expect(decoded.first?.details != nil)
        #expect(decoded.last?.provenance?.sourceTool == "restart-sentinel")
        #expect(decoded.last?.content.first?.preview == self.systemNoticeMessage().content.first?.preview)
        #expect(decoded.last?.content.first?.runId == "restart-run")
    }

    @MainActor @Test func `canonical adoption keeps incoming details`() {
        let incoming = self.toolResultMessage()
        let existing = self.toolResultMessage()

        let adopted = OChatViewModel.adoptingCanonicalMessage(incoming, over: existing)

        #expect(adopted.id == existing.id)
        #expect(adopted.details != nil)

        let incomingNotice = self.systemNoticeMessage()
        let adoptedNotice = OChatViewModel.adoptingCanonicalMessage(
            incomingNotice,
            over: self.systemNoticeMessage())
        #expect(adoptedNotice.provenance == incomingNotice.provenance)
    }
}
