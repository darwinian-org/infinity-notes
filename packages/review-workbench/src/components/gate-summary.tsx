import type {ReviewSessionViewModel} from "../types";

const gateTitle = (gateId: string): string => gateId === "gap-accepted"
  ? "Gap acceptance"
  : gateId.split("-").map((part) => `${part[0]?.toUpperCase() ?? ""}${part.slice(1)}`).join(" ");

export function GateSummary({session}: {session: ReviewSessionViewModel}) {
  const changed = session.changedArtifacts.length;
  return <header className="review-mast"><div><p className="eyebrow">BookOps · human review</p><h1>{gateTitle(session.gateId)}</h1><p className="book-title">{session.title}</p></div>
    <dl className="gate-meta"><div><dt>Current prerequisite</dt><dd>{session.prerequisiteGate ?? "Source intake"}</dd></div><div><dt>Changed evidence</dt><dd>{changed} changed artifact{changed === 1 ? "" : "s"}</dd></div><div><dt>Packet</dt><dd>{session.packetId.slice(0, 16)}</dd></div><div><dt>Public preview</dt><dd>{session.publicPreviewEligible ? "Eligible" : "Local only"}</dd></div></dl>
  </header>;
}
