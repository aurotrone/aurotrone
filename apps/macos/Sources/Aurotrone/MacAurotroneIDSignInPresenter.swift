import AppKit
import SwiftUI

/// The Settings, dashboard recovery and menu entry points share one sign-in sheet.
@MainActor
final class MacOIDSignInPresenter: NSObject, NSWindowDelegate {
    static let shared = MacOIDSignInPresenter()
    private var window: NSWindow?

    func present() {
        if let window = self.window {
            AppActivation.shared.makeKeyAndOrderFront(window: window)
            return
        }
        let model = OnboardingOIDModel(
            service: OnboardingOIDSignInService(),
            onJoined: { [weak self] auro in
                try MacOIDJoinCompletion.finish(auro: auro)
                self?.close()
            })
        let window = NSWindow(
            contentRect: .zero, styleMask: [.titled, .closable], backing: .buffered, defer: false)
        window.delegate = self
        window.title = "Aurotrone ID"
        window.isReleasedWhenClosed = false
        window.contentView = NSHostingView(rootView: OnboardingOIDView(
            model: model, onClose: { [weak self] in self?.close() }))
        window.center()
        self.window = window
        model.begin(.connect)
        if let parent = NSApp.keyWindow {
            parent.beginSheet(window) { [weak self] _ in self?.close() }
        } else {
            AppActivation.shared.makeKeyAndOrderFront(window: window)
        }
    }

    func windowWillClose(_ notification: Notification) {
        self.close()
    }

    private func close() {
        guard let window = self.window else { return }
        self.window = nil
        window.sheetParent?.endSheet(window)
        window.contentView = nil
        window.close()
    }
}
