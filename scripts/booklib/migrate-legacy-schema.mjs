// Legacy one-off migration is retained only as a fail-closed compatibility
// marker. It previously wrote human approvals and reviewer identities without
// a bound human decision, so it cannot remain an executable remediation path.
console.error(
  "migrate-legacy-schema: removed as an evidence-fabrication path; " +
  "schema migration must be planned through BookOps and approvals must be authored through human review",
);
process.exitCode = 1;
