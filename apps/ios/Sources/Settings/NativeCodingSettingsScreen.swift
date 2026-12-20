import OChatUI
import SwiftUI

/// Settings › Coding: which pull request pills the chat shows, and where this device opens pull requests.
struct NativeCodingSettingsScreen: View {
    @AppStorage(OPullRequestPillFilter.defaultsKey)
    private var pullRequestPills = OPullRequestPillFilter.all
    @AppStorage(OPullRequestOpenTarget.defaultsKey)
    private var openPullRequestsIn = OPullRequestOpenTarget.Aurotrone

    var body: some View {
        Form {
            Section {
                Picker(selection: self.$pullRequestPills) {
                    Text("All").font(OType.body).tag(OPullRequestPillFilter.all)
                    Text("Open and drafts").font(OType.body).tag(OPullRequestPillFilter.openAndDrafts)
                    Text("None").font(OType.body).tag(OPullRequestPillFilter.none)
                } label: {
                    Text("Pull request pills").font(SettingsType.label)
                }
                .settingsMenuPicker()
                .accessibilityIdentifier("coding-pull-request-pills")

                Picker(selection: self.$openPullRequestsIn) {
                    Text("Aurotrone").font(OType.body).tag(OPullRequestOpenTarget.Aurotrone)
                    Text("GitHub").font(OType.body).tag(OPullRequestOpenTarget.gitHub)
                } label: {
                    Text("Open pull requests in").font(SettingsType.label)
                }
                .settingsMenuPicker()
                .accessibilityIdentifier("coding-open-pull-requests")
            }
        }
        .navigationTitle("Coding")
    }
}
