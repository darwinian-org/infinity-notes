import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";

function approvedGrant() {
  return {
    grant_id: "grant-private-source-v1",
    source_candidate_id: "source-v1",
    scope: "private_processing",
    status: "approved",
    basis: "Steward-recorded lawful private processing authority.",
    granted_at: "2026-08-31T00:00:00.000Z",
  };
}

test("validateOwnerGrantBinding accepts an exact approved private owner record", async () => {
  const {validateOwnerGrantBinding} = await import("./owner-rights.mjs");
  const packetGrant = approvedGrant();
  const ownerRecord = structuredClone(packetGrant);
  assert.equal(validateOwnerGrantBinding({packetGrant, ownerRecord}), true);
});

test("rights-grants schema is closed with frozen scope and status enums", () => {
  const schema = JSON.parse(readFileSync(new URL("./rights-grants.schema.json", import.meta.url), "utf8"));
  assert.equal(schema.additionalProperties, false);
  assert.equal(schema.$defs.grant.additionalProperties, false);
  assert.deepEqual(schema.$defs.grant.properties.scope.enum, [
    "private_processing",
    "quotation_publication",
    "source_visual_publication",
    "derived_diagram_publication",
  ]);
  assert.deepEqual(schema.$defs.grant.properties.status.enum, ["pending", "approved", "denied"]);
});

test("validateGrantMirror rejects hollow approved grants", async () => {
  const {validateGrantMirror} = await import("./owner-rights.mjs");
  assert.throws(() => validateGrantMirror({
    slug: "book-x",
    document: {
      schema_version: 1,
      kind: "rights/grants",
      book_id: "book-x",
      grants: [{
        grant_id: "grant-private-source-v1",
        source_candidate_id: "source-v1",
        scope: "private_processing",
        status: "approved",
        basis: null,
        granted_at: null,
      }],
    },
  }), /approved grant.*basis.*granted_at/i);
});

test("validateOwnerGrantBinding refuses missing or drifted private authority", async () => {
  const {validateOwnerGrantBinding} = await import("./owner-rights.mjs");
  const packetGrant = approvedGrant();
  assert.throws(
    () => validateOwnerGrantBinding({packetGrant, ownerRecord: null}),
    /owner-evidence-missing/i,
  );
  for (const [field, value] of [
    ["grant_id", "different-grant"],
    ["source_candidate_id", "source-v2"],
    ["scope", "quotation_publication"],
    ["status", "denied"],
    ["basis", "Different basis"],
    ["granted_at", "2026-08-30T00:00:00.000Z"],
  ]) {
    const ownerRecord = {...approvedGrant(), [field]: value};
    assert.throws(
      () => validateOwnerGrantBinding({packetGrant, ownerRecord}),
      field === "status" ? /owner-evidence-missing/i : new RegExp(`binding mismatch: ${field}`),
      field,
    );
  }
});
