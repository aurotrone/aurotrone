import Foundation
import OKit

@MainActor
struct MacOIDOwnerToolsConnection {
    private let client: GatewayChannelActor
    private let generation: UInt64
    private let checkRoute: @MainActor () throws -> Void

    static func withConnection<T>(
        endpoint: GatewayConnection.EndpointSnapshot,
        device: MacOIDDevice,
        checkRoute: @escaping @MainActor (UInt64, OIDNodeTunnel) throws -> Void,
        perform: @MainActor (Self) async throws -> T) async throws -> T
    {
        let origin = endpoint.config.url
        guard case let .browser(tunnel) = endpoint.AurotroneIDTransport,
              let authority = endpoint.routeAuthority, endpoint.revision != nil,
              origin.host == device.hostname, origin.absoluteString == "wss://\(device.hostname)/"
        else {
            throw OIDNodeEnrollmentError.wrongHost
        }
        try Task.checkCancellation()
        try checkRoute(authority, tunnel)
        try await tunnel.authenticate()
        let check: @MainActor () throws -> Void = {
            try Task.checkCancellation()
            guard tunnel.isConnected else { throw OIDNodeTransportError.closed }
            try checkRoute(authority, tunnel)
        }
        try check()
        let session = OIDNodeWebSocketSession(tunnel: tunnel, logicalOrigin: origin, role: .operator)
        let client = GatewayChannelActor(
            url: origin,
            token: nil,
            session: WebSocketSessionBox(session: session),
            connectOptions: GatewayConnectOptions(
                role: "operator",
                scopes: ["operator.admin"],
                scopesAreExplicit: true,
                caps: [],
                commands: [],
                permissions: [:],
                clientId: "o-macos",
                clientMode: "ui",
                clientDisplayName: InstanceIdentity.displayName,
                allowStoredDeviceAuth: false))
        do {
            let generation = try await client.connectOnce()
            try check()
            let result = try await perform(Self(client: client, generation: generation, checkRoute: check))
            await client.shutdown()
            return result
        } catch {
            await client.shutdown()
            throw error
        }
    }

    func request(_ method: String, params: [String: AnyCodable]) async throws -> Data {
        guard method == "oId.membership" else { throw OIDNodeEnrollmentError.notAdmitted }
        try self.checkRoute()
        let data = try await self.client.request(
            method: method, params: params, ifCurrentConnectionGeneration: self.generation)
        try self.checkRoute()
        return data
    }
}
