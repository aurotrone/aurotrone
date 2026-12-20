import type { EngineConnection } from "../infra/sql-connection.js";
import type { OStateReadCommand } from "../state/o-state-read.types.js";
import { readTemplateInventoryInDatabase } from "./inventory-read.kernel.js";

type TemplateStateReadCommand = Extract<OStateReadCommand, { type: "templates.inventory" }>;

export function readTemplateStateCommandInDatabase(
  db: EngineConnection,
  command: TemplateStateReadCommand,
) {
  return { type: command.type, inventory: readTemplateInventoryInDatabase(db) };
}
