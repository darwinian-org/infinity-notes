import type {SourceUnitViewModel} from "../types";

export function CoverageView({units}: {units: SourceUnitViewModel[]}) {
  const gaps = units.flatMap((unit) => unit.gaps.map((gap) => ({unit, gap})));
  return <section className="evidence-view" aria-labelledby="coverage-title">
    <div className="view-heading"><p className="eyebrow">Coverage pressure</p><h2 id="coverage-title">Material gaps before counts</h2></div>
    <div className="gap-list">{gaps.length ? gaps.map(({unit, gap}) => <article key={`${unit.sourceUnitId}:${gap}`} className="gap-item"><span>{unit.sourceUnitId}</span><h3>{gap}</h3><p>{unit.heading} · {unit.role}</p></article>) : <p>No material gaps are recorded.</p>}</div>
    <div className="coverage-ledger">{units.map((unit) => <article key={unit.sourceUnitId}><h3>{unit.heading}</h3>
      <p><span>{unit.claimIds.length} claim{unit.claimIds.length === 1 ? "" : "s"}</span> · <span>{unit.concepts.length} concept{unit.concepts.length === 1 ? "" : "s"}</span></p>
      {unit.exclusions.length ? <ul>{unit.exclusions.map((item) => <li key={item}>{item}</li>)}</ul> : null}</article>)}</div>
  </section>;
}
