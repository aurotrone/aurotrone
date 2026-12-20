import Foundation
import OKit
import OProtocol

/// Shared RPC application layer. Platform adapters retain route acquisition,
/// dispatch fencing, event subscriptions, and their session-target policy.
public protocol OChatGatewayTransport: OChatTransport {
    var chatGatewayAgentID: String? { get }
    func sessionTarget(for sessionKey: String, overrideAgentID: String?) -> OChatSessionTarget
    func requestChatGateway(_ request: OChatGatewayRequest) async throws -> Data
    func requestChatSessionAction(_ request: OChatGatewayRequest) async throws -> Data
}

extension OChatGatewayTransport {
    public var supportsSlashCommandCatalog: Bool {
        true
    }

    public func reactionsRouteLease(
        routeID: UUID,
        access: OChatReactionAccess,
        isCurrent: @escaping @Sendable () async -> Bool,
        request: @escaping @Sendable (OChatGatewayRequest) async throws -> Data)
        -> OChatReactionsRouteLease
    {
        OChatReactionsRouteLease(
            routeID: routeID,
            access: access,
            isCurrent: isCurrent,
            list: { sessionKey, agentID in
                let target = self.sessionTarget(for: sessionKey, overrideAgentID: agentID)
                let data = try await request(OChatGatewayRequests.reactionsList(
                    sessionKey: target.sessionKey,
                    agentID: target.agentID))
                return try OChatGatewayPayloadCodec.decodeReactionsList(data)
            },
            set: { sessionKey, agentID, messageID, emoji, remove in
                let target = self.sessionTarget(for: sessionKey, overrideAgentID: agentID)
                let data = try await request(OChatGatewayRequests.reactionsSet(
                    sessionKey: target.sessionKey,
                    agentID: target.agentID,
                    messageID: messageID,
                    emoji: emoji,
                    remove: remove))
                return try OChatGatewayPayloadCodec.decodeReactionsSet(data)
            })
    }

    public func requestChatSessionAction(_ request: OChatGatewayRequest) async throws -> Data {
        try await self.requestChatGateway(request)
    }

    public func abortRun(sessionKey: String, runId: String) async throws {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        let request = OChatGatewayRequests.abortRun(
            sessionKey: target.sessionKey,
            agentID: target.agentID,
            runID: runId)
        _ = try await self.requestChatGateway(request)
    }

    public func deleteSession(key: String) async throws {
        let target = self.sessionTarget(for: key, overrideAgentID: nil)
        let request = OChatGatewayRequests.deleteSession(
            sessionKey: target.sessionKey,
            agentID: target.agentID)
        _ = try await self.requestChatGateway(request)
    }

    public func setActiveSessionKey(_ sessionKey: String) async throws {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        let request = OChatGatewayRequests.subscribeSessionMessages(
            sessionKey: target.sessionKey,
            agentID: target.agentID)
        _ = try await self.requestChatGateway(request)
    }

    public func resetSession(sessionKey: String) async throws {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        let request = OChatGatewayRequests.resetSession(
            sessionKey: target.sessionKey,
            agentID: target.agentID)
        _ = try await self.requestChatGateway(request)
    }

    public func requestFullMessage(sessionKey: String, messageID: String) async throws -> OChatMessage? {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        let data = try await self.requestChatGateway(OChatGatewayRequests.fullMessage(
            sessionKey: target.sessionKey,
            agentID: target.agentID,
            messageID: messageID))
        let result = try JSONDecoder().decode(ChatMessageGetResult.self, from: data)
        guard result.ok, let encodedMessage = result.message else { return nil }
        return try JSONDecoder().decode(
            OChatMessage.self,
            from: JSONEncoder().encode(encodedMessage))
    }

    public func listCommands(sessionKey: String) async throws -> [OChatCommandChoice] {
        let request = OChatGatewayRequests.commandsList(
            sessionKey: sessionKey,
            fallbackAgentID: self.chatGatewayAgentID)
        let data = try await self.requestChatGateway(request)
        let decoded = try JSONDecoder().decode(CommandsListResult.self, from: data)
        return decoded.commands.map(OChatGatewayPayloadCodec.commandChoice)
    }

    public func listQuestions() async throws -> [QuestionRecord] {
        let data = try await self.requestChatGateway(OChatGatewayRequests.questionList())
        return try JSONDecoder().decode(QuestionListResult.self, from: data).questions
    }

    public func getQuestion(id: String) async throws -> QuestionRecord {
        let data = try await self.requestChatGateway(OChatGatewayRequests.questionGet(id: id))
        return try JSONDecoder().decode(QuestionGetResult.self, from: data).question
    }

    public func resolveQuestion(
        id: String,
        answers: [String: [String]],
        secretStoreAllowedHosts: [String]?) async throws -> QuestionAnswers
    {
        let data = try await self.requestChatGateway(OChatGatewayRequests.resolveQuestion(
            id: id,
            answers: answers,
            secretStoreAllowedHosts: secretStoreAllowedHosts))
        return try OChatGatewayPayloadCodec.decodeQuestionAnswer(data)
    }

    public func cancelQuestion(id: String) async throws {
        _ = try await self.requestChatGateway(
            OChatGatewayRequests.cancelQuestion(id: id))
    }

    public func setSessionThinking(sessionKey: String, thinkingLevel: String) async throws {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        _ = try await self.patchSessionSettings(
            sessionKey: target.sessionKey,
            agentID: target.agentID,
            patch: OChatSessionSettingsPatch(thinkingLevel: .some(thinkingLevel)))
    }

    public func patchSessionModel(
        sessionKey: String,
        agentID: String?,
        model: String?) async throws -> OChatModelPatchResult?
    {
        try await self.patchSessionSettings(
            sessionKey: sessionKey,
            agentID: agentID,
            patch: OChatSessionSettingsPatch(model: .some(model)))
    }

    public func createSession(
        key: String,
        label: String?,
        parentSessionKey: String?,
        worktree: Bool?) async throws -> OChatCreateSessionResponse
    {
        try await self.createSession(
            key: key,
            label: label,
            agentID: nil,
            parentSessionKey: parentSessionKey,
            worktree: worktree,
            worktreeBaseRef: nil)
    }

    public func rewindSession(
        sessionKey: String,
        entryId: String) async throws -> OChatRewindResponse
    {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        let request = OChatGatewayRequests.rewindSession(
            sessionKey: target.sessionKey,
            agentID: target.agentID,
            entryId: entryId)
        let data = try await self.requestChatSessionAction(request)
        return try JSONDecoder().decode(OChatRewindResponse.self, from: data)
    }

    public func forkSession(parentKey: String) async throws -> String {
        try await self.forkSession(parentKey: parentKey, fromLastCompleted: false)
    }

    public func forkSession(parentKey: String, fromLastCompleted: Bool) async throws -> String {
        try await self.forkSession(parentKey: parentKey, fromLastCompleted: fromLastCompleted, agentID: nil)
    }

    public func forkSession(parentKey: String, fromLastCompleted: Bool, agentID: String?) async throws -> String {
        let target = self.sessionTarget(for: parentKey, overrideAgentID: agentID)
        let request = OChatGatewayRequests.forkSession(
            parentSessionKey: target.sessionKey,
            agentID: target.agentID,
            fromLastCompleted: fromLastCompleted)
        let data = try await self.requestChatSessionAction(request)
        return try JSONDecoder().decode(OChatCreateSessionResponse.self, from: data).key
    }

    public func forkSessionAtMessage(
        sessionKey: String,
        entryId: String) async throws -> OChatForkAtMessageResponse
    {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        let request = OChatGatewayRequests.forkAtMessage(
            sessionKey: target.sessionKey,
            agentID: target.agentID,
            entryId: entryId)
        let data = try await self.requestChatSessionAction(request)
        return try JSONDecoder().decode(OChatForkAtMessageResponse.self, from: data)
    }

    public func listSessionBranches(
        sessionKey: String,
        agentID: String?) async throws -> OChatSessionBranchesResponse
    {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: agentID)
        let request = OChatGatewayRequests.listSessionBranches(
            sessionKey: target.sessionKey,
            agentID: target.agentID)
        let data = try await self.requestChatSessionAction(request)
        return try JSONDecoder().decode(OChatSessionBranchesResponse.self, from: data)
    }

    public func switchSessionBranch(sessionKey: String, agentID: String?, leafEntryId: String) async throws {
        let target = self.sessionTarget(for: sessionKey, overrideAgentID: nil)
        let request = OChatGatewayRequests.switchSessionBranch(
            sessionKey: target.sessionKey,
            agentID: agentID ?? target.agentID,
            leafEntryId: leafEntryId)
        _ = try await self.requestChatSessionAction(request)
    }
}
