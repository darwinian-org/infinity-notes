const BINDING_FIELDS = [
  "grant_id",
  "source_candidate_id",
  "scope",
  "status",
  "basis",
  "granted_at",
];
const ROOT_FIELDS = new Set(["schema_version", "kind", "book_id", "grants"]);
const GRANT_FIELDS = new Set([...BINDING_FIELDS, "copyright_status", "licence"]);
/**
 * The copyright standing of the exact edition a candidate names. The distinction is per
 * edition, not per work: a translation or an editor's apparatus can be in copyright while
 * the underlying work is not, which is why quoting Mill's CC0 Standard Ebooks text needs
 * no grant while quoting Cleary's Sun Tzu does.
 */
export const COPYRIGHT_STATUSES = [
  "in_copyright",
  "public_domain_work",
  "public_domain_edition",
  "open_licence",
];
const COPYRIGHT_STATUS_SET = new Set(COPYRIGHT_STATUSES);
// Scopes an edition's own standing can satisfy without an owner grant. private_processing
// is always recorded because it states which copy was handled; derived_diagram_publication
// is always the project's own act and never travels with the edition.
const EDITION_SATISFIED_SCOPES = new Set(["quotation_publication", "source_visual_publication"]);
// An edition anyone may redistribute: the text is out of copyright in this setting of it,
// or its licence permits it. A public_domain_work in a copyrighted edition is not one.
export const EDITION_FREE_STATUSES = new Set(["public_domain_edition", "open_licence"]);

/**
 * Whether publishing under `scope` needs an approved owner grant. An unstated status is
 * treated as in copyright, so silence is never a permission.
 */
export function requiresApprovedGrant({scope, copyrightStatus}) {
  if (!SCOPES.has(scope)) throw new Error(`unknown grant scope: ${String(scope)}`);
  if (copyrightStatus === undefined || copyrightStatus === null) return true;
  if (!COPYRIGHT_STATUS_SET.has(copyrightStatus)) {
    throw new Error(`unknown copyright status: ${String(copyrightStatus)}`);
  }
  return !(EDITION_FREE_STATUSES.has(copyrightStatus) && EDITION_SATISFIED_SCOPES.has(scope));
}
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
    if (Object.hasOwn(grant, "copyright_status") && !COPYRIGHT_STATUS_SET.has(grant.copyright_status)) {
      throw new Error(`grant ${grant.grant_id} has an unknown copyright_status: ${String(grant.copyright_status)}`);
    }
    if (Object.hasOwn(grant, "licence") && grant.licence !== null) {
      const licence = grant.licence;
      const licenceFields = new Set(["identifier", "url", "evidence_reference"]);
      if (
        typeof licence !== "object" || Array.isArray(licence)
        || Object.keys(licence).some((field) => !licenceFields.has(field))
        || typeof licence.identifier !== "string" || !licence.identifier.trim()
        || typeof licence.evidence_reference !== "string" || !licence.evidence_reference.trim()
      ) {
        throw new Error(`grant ${grant.grant_id} licence must name an identifier and the evidence it rests on`);
      }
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
