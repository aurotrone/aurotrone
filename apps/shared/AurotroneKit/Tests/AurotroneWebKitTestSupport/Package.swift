// swift-tools-version: 6.3

import PackageDescription

let package = Package(
    name: "OWebKitTestSupport",
    platforms: [.macOS(.v15)],
    products: [
        .library(name: "OWebKitTestSupport", targets: ["OWebKitTestSupport"]),
    ],
    targets: [
        .target(
            name: "OWebKitTestSupport",
            linkerSettings: [.linkedFramework("WebKit")]),
    ])
