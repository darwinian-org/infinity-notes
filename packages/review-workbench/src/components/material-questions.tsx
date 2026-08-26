export function MaterialQuestions({questions}: {questions: string[]}) {
  return <section className="question-panel" aria-labelledby="material-question"><div className="question-index">01</div><div><p className="eyebrow">Material questions</p><h2 id="material-question">{questions[0] ?? "No material question is registered."}</h2>{questions.length > 1 ? <ol>{questions.slice(1).map((question) => <li key={question}>{question}</li>)}</ol> : null}</div></section>;
}
