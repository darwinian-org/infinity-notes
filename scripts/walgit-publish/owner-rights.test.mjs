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

test("a public-domain edition needs no grant to quote it, and a public-domain work still does", async () => {
  const {requiresApprovedGrant} = await import("./owner-rights.mjs");

  // The corpus works from specific editions. Mill's Standard Ebooks text is CC0, so
  // quoting it needs no owner grant; Cleary's translation of Sun Tzu is in copyright even
  // though the underlying work is not, which is exactly why the distinction is per edition.
  assert.equal(requiresApprovedGrant({scope: "quotation_publication", copyrightStatus: "public_domain_edition"}), false);
  assert.equal(requiresApprovedGrant({scope: "quotation_publication", copyrightStatus: "public_domain_work"}), true);
  assert.equal(requiresApprovedGrant({scope: "quotation_publication", copyrightStatus: "in_copyright"}), true);

  // The edition's own artwork travels with the edition; a diagram the project draws is the
  // project's own act and always needs its own decision.
  assert.equal(requiresApprovedGrant({scope: "source_visual_publication", copyrightStatus: "public_domain_edition"}), false);
  assert.equal(requiresApprovedGrant({scope: "derived_diagram_publication", copyrightStatus: "public_domain_edition"}), true);

  // Private processing is always recorded, whatever the status.
  assert.equal(requiresApprovedGrant({scope: "private_processing", copyrightStatus: "public_domain_edition"}), true);

  // An unstated status is the conservative one.
  assert.equal(requiresApprovedGrant({scope: "quotation_publication", copyrightStatus: undefined}), true);
  assert.throws(
    () => requiresApprovedGrant({scope: "quotation_publication", copyrightStatus: "probably fine"}),
    /copyright status/i,
  );
  assert.throws(
    () => requiresApprovedGrant({scope: "invented_scope", copyrightStatus: "in_copyright"}),
    /scope/i,
  );
});

test("a grant may record the copyright status of its edition, and an invented status is refused", async () => {
  const {validateGrantMirror} = await import("./owner-rights.mjs");
  const grant = (extra) => ({
    document: {
      schema_version: 1,
      kind: "rights/grants",
      book_id: "book-x",
      grants: [{
        grant_id: "g-1",
        source_candidate_id: "source-v1",
        scope: "quotation_publication",
        status: "approved",
        basis: "public_domain_edition_statement",
        granted_at: "2026-09-06T00:00:00.000Z",
        ...extra,
      }],
    },
    slug: "book-x",
  });

  const ok = validateGrantMirror(grant({
    copyright_status: "public_domain_edition",
    licence: {identifier: "CC0-1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/", evidence_reference: "source-private/14-15-uncopyright.md"},
  }));
  assert.equal(ok.grants[0].copyright_status, "public_domain_edition");

  // Every grant written before the vocabulary existed stays valid.
  assert.ok(validateGrantMirror(grant({})));

  assert.throws(() => validateGrantMirror(grant({copyright_status: "probably fine"})), /copyright_status/i);
  assert.throws(
    () => validateGrantMirror(grant({copyright_status: "open_licence", licence: {identifier: "CC0-1.0"}})),
    /licence/i,
  );
});
