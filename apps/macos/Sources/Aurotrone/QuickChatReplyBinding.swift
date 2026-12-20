import Observation
import OChatUI

@MainActor
@Observable
final class QuickChatReplyBinding {
    typealias ViewModelFactory = @MainActor (OChatSessionTarget) -> OChatViewModel

    private(set) var route: OChatSessionTarget?
    private(set) var isExpanded = false
    private(set) var viewModel: OChatViewModel?
    private(set) var isPastingReply = false
    private(set) var pasteStatusMessage: String?
    private(set) var disclosureRevision: UInt64 = 0
    @ObservationIgnored private var preparedRoute: OChatSessionTarget?

    @ObservationIgnored private let viewModelFactory: ViewModelFactory

    init(viewModelFactory: @escaping ViewModelFactory = QuickChatReplyBinding.makeViewModel) {
        self.viewModelFactory = viewModelFactory
    }

    /// Prepare the reply consumer before dispatch while keeping it hidden until show(route:).
    /// Subscription starts asynchronously; full snapshots and history bootstrap recover earlier turns.
    func prepare(route: OChatSessionTarget) {
        guard self.preparedRoute != route else { return }
        self.preparedRoute = route
        self.viewModel = self.viewModelFactory(route)
    }

    func show(route: OChatSessionTarget) {
        self.prepare(route: route)
        self.route = route
        self.isExpanded = true
        self.disclosureRevision &+= 1
    }

    func rebindIfActive(route: OChatSessionTarget?) {
        guard self.preparedRoute != nil, self.preparedRoute != route else { return }
        if self.isExpanded, let route {
            self.show(route: route)
        } else {
            self.clear()
        }
    }

    func hide() {
        self.isExpanded = false
        self.disclosureRevision &+= 1
    }

    func clear() {
        self.disclosureRevision &+= 1
        self.route = nil
        self.isExpanded = false
        self.preparedRoute = nil
        self.viewModel = nil
        self.isPastingReply = false
        self.pasteStatusMessage = nil
    }

    func beginPaste() -> Bool {
        guard !self.isPastingReply else { return false }
        self.isPastingReply = true
        self.pasteStatusMessage = nil
        return true
    }

    func finishPaste(message: String? = nil) {
        self.isPastingReply = false
        self.pasteStatusMessage = message
    }

    static func makeViewModel(route: OChatSessionTarget) -> OChatViewModel {
        let transport = MacGatewayChatTransport(defaultGlobalAgentID: route.agentID)
        return OChatViewModel(
            sessionKey: route.sessionKey,
            transport: transport,
            activeAgentId: route.agentID)
    }
}
