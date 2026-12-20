import Foundation

public struct OCanvasNavigateParams: Codable, Sendable, Equatable {
    public var url: String

    public init(url: String) {
        self.url = url
    }
}

public struct OCanvasPlacement: Codable, Sendable, Equatable {
    public var x: Double?
    public var y: Double?
    public var width: Double?
    public var height: Double?
}

public struct OCanvasPresentParams: Codable, Sendable, Equatable {
    public var url: String?
    public var placement: OCanvasPlacement?

    public init(url: String? = nil, placement: OCanvasPlacement? = nil) {
        self.url = url
        self.placement = placement
    }
}
