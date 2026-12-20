// swift-tools-version: 6.3
// Package manifest for the Aurotrone macOS companion (menu bar app + IPC library).

import PackageDescription

let package = Package(
    name: "Aurotrone",
    platforms: [
        .macOS("26.2"),
    ],
    products: [
        .library(name: "OIPC", targets: ["OIPC"]),
        .library(name: "ODiscovery", targets: ["ODiscovery"]),
        .executable(name: "Aurotrone", targets: ["Aurotrone"]),
        .executable(name: "o-mac", targets: ["OMacCLI"]),
    ],
    dependencies: [
        .package(url: "https://github.com/sindresorhus/KeyboardShortcuts", exact: "3.1.0"),
        .package(url: "https://github.com/swiftlang/swift-subprocess.git", from: "1.0.0"),
        .package(url: "https://github.com/apple/swift-log.git", from: "1.15.1"),
        .package(url: "https://github.com/sparkle-project/Sparkle", exact: "2.10.1"),
        .package(url: "https://github.com/o/Peekaboo.git", exact: "4.9.6"),
        .package(url: "https://github.com/pointfreeco/swift-concurrency-extras", from: "1.4.1"),
        .package(path: "../shared/OKit"),
        .package(path: "../shared/OMLXTTSProtocol"),
        .package(path: "../shared/OKit/Tests/OWebKitTestSupport"),
        .package(path: "../swabble"),
    ],
    targets: [
        .target(
            name: "OCameraPTZNative",
            path: "Sources/OCameraPTZNative",
            publicHeadersPath: "include",
            linkerSettings: [
                .linkedFramework("CoreFoundation"),
                .linkedFramework("IOKit"),
            ]),
        .target(
            name: "OIPC",
            dependencies: [.product(name: "ONativeState", package: "OKit")],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .target(
            name: "ODiscovery",
            dependencies: [
                .product(name: "OKit", package: "OKit"),
                .product(name: "Subprocess", package: "swift-subprocess"),
            ],
            path: "Sources/ODiscovery",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .executableTarget(
            name: "Aurotrone",
            dependencies: [
                "OIPC",
                "ODiscovery",
                "OCameraPTZNative",
                .product(name: "ONativeState", package: "OKit"),
                .product(name: "OKit", package: "OKit"),
                .product(name: "OChatUI", package: "OKit"),
                .product(name: "OMLXTTSProtocol", package: "OMLXTTSProtocol"),
                .product(name: "OProtocol", package: "OKit"),
                .product(name: "SwabbleKit", package: "swabble"),
                .product(name: "Subprocess", package: "swift-subprocess"),
                .product(name: "Logging", package: "swift-log"),
                .product(name: "Sparkle", package: "Sparkle"),
                .product(name: "PeekabooBridge", package: "Peekaboo"),
                .product(name: "PeekabooAutomationKit", package: "Peekaboo"),
                .product(name: "ConcurrencyExtras", package: "swift-concurrency-extras"),
                .product(name: "KeyboardShortcuts", package: "KeyboardShortcuts"),
            ],
            exclude: [
                "Resources/Info.plist",
                "Resources/Localizable.xcstrings",
            ],
            resources: [
                .copy("Resources/O.icns"),
                .copy("Resources/NativeSessionCatalogs.json"),
                .copy("Resources/AppIcons"),
                .copy("Resources/DeviceModels"),
                .copy("Resources/ProviderIcons"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .executableTarget(
            name: "OMacCLI",
            dependencies: [
                "OIPC",
                "ODiscovery",
                .product(name: "ONativeState", package: "OKit"),
                .product(name: "OKit", package: "OKit"),
                .product(name: "OProtocol", package: "OKit"),
            ],
            path: "Sources/OMacCLI",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .testTarget(
            name: "OIPCTests",
            dependencies: [
                "OIPC",
                .product(name: "ONativeState", package: "OKit"),
                "Aurotrone",
                "OMacCLI",
                "ODiscovery",
                .product(name: "OWebKitTestSupport", package: "OWebKitTestSupport"),
                .product(name: "OChatUI", package: "OKit"),
                .product(name: "OKit", package: "OKit"),
                .product(name: "OMLXTTSProtocol", package: "OMLXTTSProtocol"),
                .product(name: "OProtocol", package: "OKit"),
                .product(name: "SwabbleKit", package: "swabble"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
                .enableExperimentalFeature("SwiftTesting"),
            ]),
    ])
