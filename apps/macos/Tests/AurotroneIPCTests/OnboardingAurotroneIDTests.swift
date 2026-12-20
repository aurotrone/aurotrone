import Foundation
import Testing
@testable import Aurotrone

@MainActor
struct OnboardingOIDTests {
    @Test func `unavailable enrollment cannot start or advance`() {
        let model = OnboardingOIDModel(service: UnavailableOnboardingOIDService())
        #expect(model.unavailableReason != nil)
        #expect(model.begin(.makeReachable) == nil)
        #expect(model.perform(.confirmRecoveryKit) == nil)
        #expect(model.step == .signIn)
        #expect(!model.busy)
    }

    @Test func `node approval stays separate from chat and a failed chat step preserves node approval`() async {
        let service = FixtureService()
        service.next = .chatAccess(auro: "fixture-auro", approvalURL: nil)
        let model = OnboardingOIDModel(service: service)
        await model.begin(.connect)?.value
        #expect(model.step == .chatAccess(auro: "fixture-auro", approvalURL: nil))
        service.fail = true
        await model.perform(.requestChat)?.value
        #expect(model.step == .chatAccess(auro: "fixture-auro", approvalURL: nil))
        #expect(model.error != nil)
        #expect(model.error?.contains("fixture-private-response") == false)
        #expect(!model.busy)
    }

    @Test(arguments: [false, true])
    func `member can withdraw once while waiting for the code or approval`(hasCode: Bool) async {
        let service = FixtureService()
        service.next = hasCode ? .compareV2(auro: "team", code: "ABCD-2345", approver: .auroOwner) :
            .requestV2(auro: "team", member: true)
        let model = OnboardingOIDModel(service: service)
        await model.begin(.connect)?.value
        service.suspend = true
        let confirmation = model.perform(hasCode ? .confirmCode(matches: true) : .askOwner)
        await service.waitUntilStarted()
        model.withdrawApproval()
        model.withdrawApproval()
        #expect(service.withdrawals == 1)
        #expect(model.busy && model.approvalProgress == .withdrawing)
        #expect(model.step == service.next)
        service.pending?.resume(returning: .requestV2(auro: "team", member: true))
        await confirmation?.value
        #expect(model.step == .requestV2(auro: "team", member: true))
        #expect(!model.busy && model.approvalProgress == nil)
    }

    @Test func `cancelled enrollment cannot publish late success`() async {
        let service = FixtureService()
        service.suspend = true
        let model = OnboardingOIDModel(service: service)
        let task = model.begin(.connect)
        await service.waitUntilStarted()
        model.cancel()
        service.pending?.resume(returning: .connected(auro: "fixture-auro"))
        await task?.value
        #expect(model.step == .signIn)
        #expect(!model.busy)
        #expect(model.error == nil)
    }
}

@MainActor
private final class FixtureService: OnboardingOIDService {
    let unavailableReason: String? = nil
    var next: OnboardingOIDStep = .signIn
    var fail = false
    var suspend = false
    var withdrawals = 0
    var pending: CheckedContinuation<OnboardingOIDStep, Never>?
    private var started: CheckedContinuation<Void, Never>?

    func waitUntilStarted() async {
        if self.pending != nil { return }
        await withCheckedContinuation { self.started = $0 }
    }

    func start(_: OnboardingOIDIntent) async throws -> OnboardingOIDStep {
        if self.suspend {
            return await withCheckedContinuation {
                self.pending = $0
                self.started?.resume()
            }
        }
        return self.next
    }

    func perform(_: OnboardingOIDAction) async throws -> OnboardingOIDStep {
        if self.fail { throw NSError(domain: "fixture-private-response", code: 1) }
        return try await self.start(.connect)
    }

    func withdrawApproval() {
        self.withdrawals += 1
    }

    func cancel() {}
}

struct UnavailableOnboardingOIDService: OnboardingOIDService {
    var unavailableReason: String? {
        "Native Aurotrone ID setup is not available in this build. You can continue without it."
    }

    func start(_: OnboardingOIDIntent) async throws -> OnboardingOIDStep {
        throw CocoaError(.featureUnsupported)
    }

    func perform(_: OnboardingOIDAction) async throws -> OnboardingOIDStep {
        throw CocoaError(.featureUnsupported)
    }

    func cancel() {}
}
