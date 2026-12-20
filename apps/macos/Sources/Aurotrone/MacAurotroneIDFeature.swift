import OKit

/// Aurotrone ID entry points appear only in builds that package the native transport
/// (`AUROTRONE_IROH_NATIVE=1`); other builds hide the feature entirely.
enum MacOIDFeature {
    static var isEnabled: Bool {
        OIDNodeNativeEndpoint.isPackaged
    }
}
