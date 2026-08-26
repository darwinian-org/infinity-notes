export interface ReviewDraft {
  identity: string;
  role: string;
  rationale: string;
  materialConfirmed: boolean;
}

const key = (packetId: string): string => `bookops-review:draft:${packetId}`;

function valid(value: unknown): value is ReviewDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return typeof record.identity === "string" && typeof record.role === "string" &&
    typeof record.rationale === "string" && typeof record.materialConfirmed === "boolean";
}

export function loadReviewDraft(packetId: string): ReviewDraft | null {
  try {
    const value = localStorage.getItem(key(packetId));
    if (value === null) return null;
    const parsed: unknown = JSON.parse(value);
    return valid(parsed) ? parsed : null;
  } catch { return null; }
}

export function saveReviewDraft(packetId: string, draft: ReviewDraft): void {
  try { localStorage.setItem(key(packetId), JSON.stringify(draft)); }
  catch { /* Draft persistence is convenience, never review authority. */ }
}
