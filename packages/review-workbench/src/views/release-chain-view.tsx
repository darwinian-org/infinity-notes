export interface ReleaseStep {kind: string; status: "verified" | "pending" | "not-started"; hash: string | null}

export function ReleaseChainView({steps}: {steps: ReleaseStep[]}) {
  const next = steps.find((step) => step.status !== "verified");
  return <section className="evidence-view release-chain" aria-labelledby="release-chain-title"><div className="view-heading"><p className="eyebrow">Read-only release evidence</p><h2 id="release-chain-title">{next ? `Next: ${next.kind}` : "Terminal closure verified"}</h2></div>
    <ol>{steps.map((step, index) => <li className={`release-step ${step.status}`} key={step.kind}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{step.kind}</strong><small>{step.status}</small>{step.hash ? <code>{step.hash.slice(0, 16)}</code> : null}</div></li>)}</ol>
    <p className="authority-note dark">Release transitions remain executable only through reviewed ReleaseOps inputs.</p>
  </section>;
}
