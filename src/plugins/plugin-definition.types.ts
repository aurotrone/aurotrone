import type { OPluginApi } from "./plugin-api.types.js";
import type { OPluginConfigSchema } from "./plugin-config-schema.types.js";
import type { PluginKind } from "./plugin-kind.types.js";
import type {
  OPluginReloadRegistration,
  OPluginSecurityAuditCollector,
} from "./plugin-registration.types.js";
import type { OPluginNodeHostCommand } from "./types.node-host.js";

export type OPluginDefinition = {
  id?: string;
  name?: string;
  description?: string;
  version?: string;
  /**
   * @deprecated Declare exclusive plugin kind in `o.plugin.json` via
   * manifest `kind`. Runtime-exported `kind` is kept as a compatibility
   * fallback for older plugins and may require loading plugin runtime on
   * metadata-only command paths.
   */
  kind?: PluginKind | PluginKind[];
  configSchema?: OPluginConfigSchema;
  reload?: OPluginReloadRegistration;
  nodeHostCommands?: OPluginNodeHostCommand[];
  securityAuditCollectors?: OPluginSecurityAuditCollector[];
  register?: (api: OPluginApi) => void;
};

export type OPluginModule = OPluginDefinition | ((api: OPluginApi) => void);
