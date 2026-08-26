export const FAMILY_USAGE: Readonly<Record<string, string>> = {
  runtime: "bookops runtime doctor|audit|repair|reconcile|import [--apply]",
  migrate: "bookops migrate propose|seed|apply|adopt|repair-history [options]",
  batch: "bookops batch authorize|create|show|show-authorization|revoke|close [options]",
  coordinator: "bookops coordinator run|step|status [options]",
  assignment: "bookops assignment show|settle [options]",
  blocker: "bookops blocker list|resolve [options]",
  checkpoint: "bookops checkpoint create|list|restore|rehearse [options]",
  review: "bookops review open|status|close|finish|packet|record|verify|apply-gap [options]",
  release: "bookops release reconcile|status [options]",
};

export function topLevelUsage(): string {
  return [
    "usage: bookops <command> [options]",
    "",
    "operator command families:",
    ...Object.values(FAMILY_USAGE).map((line) => `  ${line.replace(/^bookops /, "")}`),
    "  scan <workspace> [--presentation <id>]",
    "  fleet [--examples <path>] [--refresh] [--summary]",
    "  work [--summary]",
    "  dashboard",
    "  capabilities [--json]",
    "  doctor | status [--json] | version    compatibility aliases",
    "",
    "Plans and help are read-only. Mutations require an explicit --apply after",
    "the private runtime boundary and coordinator authority are proven.",
  ].join("\n");
}
