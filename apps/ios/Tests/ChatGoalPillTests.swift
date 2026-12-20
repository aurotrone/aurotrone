import Testing
@testable import Aurotrone
@testable import OChatUI

@MainActor
struct ChatGoalPillTests {
    private func model(_ status: OChatSessionGoal.Status) -> OChatViewModel {
        let model = OChatViewModel(
            sessionKey: "main", transport: LocalFixtureChatTransport(fixture: .appScreenshots))
        var row = OChatSessionEntry(key: "main", sessionId: "session")
        row.goal = OChatSessionGoal(id: "goal", objective: "Draft", status: status, createdAt: 1, updatedAt: 1)
        model.sessions = [row]
        model.sessionId = "session"
        model.healthOK = true
        return model
    }

    @Test func `menu follows goal and reply status`() throws {
        for status: OChatSessionGoal.Status in [
            .active,
            .paused,
            .blocked,
            .budgetLimited,
            .usageLimited,
            .complete,
        ] {
            let model = self.model(status)
            let target = try #require(ChatGoalPillTarget(model))
            #expect(target.allows(.pause, in: model) == (status == .active))
            #expect(target.allows(.resume, in: model) == (status != .active))
            model.isSending = true
            #expect(!target.allows(.resume, in: model))
            #expect(target.allows(.clear, in: model))
        }
    }

    @Test func `reconnect keeps failure feedback but invalidates the old menu`() throws {
        let model = self.model(.active)
        let target = try #require(ChatGoalPillTarget(model))
        model.invalidateSessionMetadataReadiness()
        #expect(!target.allows(.pause, in: model))
        #expect(target.matchesGoal(in: model))
        model.healthOK = false
        #expect(target.matchesGoal(in: model))
        model.sessions[0].goal = nil
        #expect(!target.matchesGoal(in: model))
    }

    @Test func `stale menu cannot change another goal or session`() throws {
        let model = self.model(.active)
        let target = try #require(ChatGoalPillTarget(model))
        model.healthOK = false
        #expect(!target.allows(.clear, in: model))
        model.healthOK = true
        model.goalActivity.pending = true
        #expect(!target.allows(.pause, in: model))
        model.goalActivity.pending = false
        model.goalActivity.operation = OChatGoalMutation(
            action: .pause, sessionKey: "main", agentID: nil, sessionID: "session", goalID: "goal")
        #expect(!target.allows(.clear, in: model))
        model.goalActivity.operation = nil
        #expect(target.allows(.clear, in: model))
        model.sessions[0].goal = OChatSessionGoal(
            id: "replacement", objective: "Draft", status: .active, createdAt: 2, updatedAt: 2)
        #expect(!target.allows(.clear, in: model))
        let replacement = try #require(ChatGoalPillTarget(model))
        model.sessionGeneration += 1
        #expect(!replacement.allows(.clear, in: model))
        #expect(!replacement.matchesGoal(in: model))
    }
}
