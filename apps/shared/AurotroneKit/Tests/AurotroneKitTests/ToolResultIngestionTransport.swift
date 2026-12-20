@testable import OChatUI

struct ToolResultIngestionTransport: OChatTransport {
    func requestHistory(sessionKey: String) async throws -> OChatHistoryPayload {
        .init(sessionKey: sessionKey, sessionId: nil, messages: [], thinkingLevel: nil)
    }

    func sendMessage(
        sessionKey: String,
        message: String,
        thinking: String,
        idempotencyKey: String,
        attachments: [OChatAttachmentPayload]) async throws -> OChatSendResponse
    {
        .init(runId: idempotencyKey, status: "started")
    }

    func requestHealth(timeoutMs: Int) async throws -> Bool {
        true
    }

    func events() -> AsyncStream<OChatTransportEvent> {
        AsyncStream { $0.finish() }
    }
}
