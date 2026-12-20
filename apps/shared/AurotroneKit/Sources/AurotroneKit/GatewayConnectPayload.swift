import Foundation
import OProtocol

enum GatewayConnectPayload {
    static func makeClient(
        options: GatewayConnectOptions,
        displayName: String,
        platform: String) -> [String: OProtocol.AnyCodable]
    {
        var client: [String: OProtocol.AnyCodable] = [
            "id": OProtocol.AnyCodable(options.clientId),
            "displayName": OProtocol.AnyCodable(displayName),
            "version": OProtocol.AnyCodable(
                Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "dev"),
            "platform": OProtocol.AnyCodable(platform),
            "mode": OProtocol.AnyCodable(options.clientMode),
            "instanceId": OProtocol.AnyCodable(InstanceIdentity.instanceId),
            "deviceFamily": OProtocol.AnyCodable(InstanceIdentity.deviceFamily),
        ]
        if let model = InstanceIdentity.modelIdentifier {
            client["modelIdentifier"] = OProtocol.AnyCodable(model)
        }
        return client
    }
}
