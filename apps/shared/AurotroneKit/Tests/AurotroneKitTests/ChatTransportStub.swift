@testable import OChatUI

protocol ChatTransportStub: OChatTransport {}

extension ChatTransportStub {
    func requestHealth(timeoutMs _: Int) async throws -> Bool {
        true
    }

    func events() -> AsyncStream<OChatTransportEvent> {
        AsyncStream { $0.finish() }
    }
}

protocol CancellingChatTransportStub: ChatTransportStub {}

extension CancellingChatTransportStub {
    func requestHistory(sessionKey _: String) async throws -> OChatHistoryPayload {
        throw CancellationError()
    }

    func sendMessage(
        sessionKey _: String,
        message _: String,
        thinking _: String,
        idempotencyKey _: String,
        attachments _: [OChatAttachmentPayload]) async throws -> OChatSendResponse
    {
        throw CancellationError()
    }
}
