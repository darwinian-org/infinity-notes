const BINDING_FIELDS = [
  "grant_id",
  "source_candidate_id",
  "scope",
  "status",
  "basis",
  "granted_at",
];
const ROOT_FIELDS = new Set(["schema_version", "kind", "book_id", "grants"]);
const GRANT_FIELDS = new Set(BINDING_FIELDS);
export const OWNER_GRANT_SCOPES = [
  "private_processing",
  "quotation_publication",
  "source_visual_publication",
  "derived_diagram_publication",
];
const SCOPES = new Set(OWNER_GRANT_SCOPES);
const STATUSES = new Set(["pending", "approved", "denied"]);

export function validateGrantMirror({document, slug}) {
  if (document === null || typeof document !== "object" || Array.isArray(document)) {
    throw new Error("rights grant mirror must be an object");
  }
  const unknownRootField = Object.keys(document).find((field) => !ROOT_FIELDS.has(field));
  if (unknownRootField !== undefined) {
    throw new Error(`unknown grant mirror field: ${unknownRootField}`);
  }
  if (document.schema_version !== 1 || document.kind !== "rights/grants" || document.book_id !== slug) {
    throw new Error("rights grant mirror identity mismatch");
  }
  if (!Array.isArray(document.grants) || document.grants.length === 0) {
    throw new Error("rights grant mirror requires at least one grant");
  }
  const seen = new Set();
  for (const grant of document.grants) {
    const unknownGrantField = Object.keys(grant).find((field) => !GRANT_FIELDS.has(field));
    if (unknownGrantField !== undefined) {
      throw new Error(`unknown grant field: ${unknownGrantField}`);
    }
    if (
      typeof grant.grant_id !== "string" || !grant.grant_id.trim()
      || typeof grant.source_candidate_id !== "string" || !grant.source_candidate_id.trim()
      || !SCOPES.has(grant.scope)
      || !STATUSES.has(grant.status)
    ) {
      throw new Error("invalid grant mirror entry");
    }
    if (
      grant.status === "approved"
      && (
        typeof grant.basis !== "string" || !grant.basis.trim()
        || typeof grant.granted_at !== "string"
        || Number.isNaN(Date.parse(grant.granted_at))
      )
    ) {
      throw new Error("approved grant requires a non-blank basis and valid granted_at");
    }
    const identity = `${grant.source_candidate_id}\0${grant.scope}`;
    if (seen.has(identity)) throw new Error(`duplicate grant binding: ${identity}`);
    seen.add(identity);
  }
  return document;
}

export function validateOwnerGrantBinding({packetGrant, ownerRecord}) {
  if (packetGrant?.status !== "approved" || ownerRecord?.status !== "approved") {
    throw new Error("owner-evidence-missing: approved packet and owner grant records are required");
  }
  for (const field of BINDING_FIELDS) {
    if (packetGrant[field] !== ownerRecord[field]) {
      throw new Error(`owner grant binding mismatch: ${field}`);
    }
  }
  return true;
}
