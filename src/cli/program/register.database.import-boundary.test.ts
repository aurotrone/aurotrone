import { expect, it } from "vitest";
import { findSourceImportBackedges } from "../../../test/helpers/source-import-closure.js";

it("keeps database registration independent of schema and ownership operation runtimes", () => {
  expect(
    findSourceImportBackedges("src/cli/program/register.database.ts", [
      "src/state/o-agent-schema-inspection.ts",
      "src/state/o-database-preflight.ts",
      "src/state/o-state-db-maintenance.ts",
      "src/state/o-state-ownership-operations.ts",
      "src/state/o-state-ownership.ts",
    ]),
  ).toEqual([]);
});
