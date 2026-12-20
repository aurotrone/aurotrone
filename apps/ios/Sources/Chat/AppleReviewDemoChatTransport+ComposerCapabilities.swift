import Foundation
import OChatUI

extension LocalFixtureChatTransport {
    var supportsSlashCommandCatalog: Bool {
        ProcessInfo.processInfo.arguments.contains("--o-slash-catalog-fixture")
    }

    func listCommands(sessionKey _: String) async throws -> [OChatCommandChoice] {
        let commands = ["help", "commands", "tools", "skill", "dashboard", "status", "context", "new", "reset", "stop"]
        return commands.map { name in
            OChatCommandChoice(
                id: name,
                name: name,
                textAliases: ["/\(name)"],
                description: "Show \(name)",
                source: .command,
                acceptsArgs: true)
        } + (1...24).map { index in
            let name = "report-\(index)"
            return OChatCommandChoice(
                id: name,
                name: name,
                textAliases: ["/\(name)"],
                description: "Prepare report \(index)",
                source: .skill,
                acceptsArgs: true)
        }
    }

    var supportsComposerCapabilities: Bool {
        true
    }

    func loadComposerCapabilityCatalog(
        sessionKey _: String,
        agentID _: String?,
        isLocalDraft _: Bool) async -> OChatComposerCapabilityCatalog
    {
        let args = ProcessInfo.processInfo.arguments
        if args.contains("--o-add-slow-catalog") { try? await Task.sleep(for: .seconds(12)) }
        if args.contains("--o-add-empty-catalog") {
            return OChatComposerCapabilityCatalog(
                sessionSettingsAvailable: true, skillsAvailable: true, connectorsAvailable: true)
        }
        return OChatComposerCapabilityCatalog(
            sessionSettingsAvailable: true,
            modelMutationAvailable: ScreenshotFixtureMode.modelSignInScenario != "read-only",
            effortMutationAvailable: true,
            verboseMutationAvailable: true,
            webSearchBaseEnabled: true,
            webSearchAvailable: true,
            skills: [
                OChatComposerSkill(
                    key: "autoreview",
                    name: "Auto Review",
                    description: "Review a change before it lands.",
                    baseEnabled: true,
                    missingDependencies: false,
                    blocked: false),
                OChatComposerSkill(
                    key: "release",
                    name: "Release Aurotrone",
                    description: "Cut, check, and publish a release.",
                    baseEnabled: true,
                    missingDependencies: false,
                    blocked: false),
                OChatComposerSkill(
                    key: "disabled-fixture",
                    name: "Disabled Skill",
                    baseEnabled: false,
                    missingDependencies: false,
                    blocked: false),
            ],
            connectors: [
                OChatComposerConnector(
                    name: "GitHub",
                    baseEnabled: true,
                    tools: [
                        OChatComposerTool(
                            name: "search_code",
                            label: "Search code",
                            description: "Find code across the repositories you can read."),
                        OChatComposerTool(
                            name: "create_issue",
                            label: "Create issue",
                            description: "Open an issue with a title and a body."),
                    ],
                    status: .toolsListed),
                OChatComposerConnector(
                    name: "Linear",
                    baseEnabled: true,
                    tools: [
                        OChatComposerTool(name: "search_issues", label: "Search issues"),
                    ],
                    status: .toolsListed),
            ],
            skillsAvailable: true,
            connectorsAvailable: true,
            toolAccessAvailable: true,
            permissionMutationAvailable: true,
            toolOverrideMutationAvailable: true,
            canSelectFullPermission: true)
    }
}
