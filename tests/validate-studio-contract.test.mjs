import test from "node:test";
import assert from "node:assert/strict";
import { validateStudioContract } from "../scripts/validate-studio-contract.mjs";

test("AI Travel Content Studio schema, functions, and prompt contract are consistent", () => {
  assert.deepEqual(validateStudioContract(), []);
});
