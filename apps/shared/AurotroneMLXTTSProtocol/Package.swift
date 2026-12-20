// swift-tools-version: 6.3

import PackageDescription

let package = Package(
    name: "OMLXTTSProtocol",
    platforms: [
        .macOS(.v15),
    ],
    products: [
        .library(name: "OMLXTTSProtocol", targets: ["OMLXTTSProtocol"]),
    ],
    targets: [
        .target(name: "OMLXTTSProtocol"),
        .testTarget(
            name: "OMLXTTSProtocolTests",
            dependencies: ["OMLXTTSProtocol"]),
    ])
