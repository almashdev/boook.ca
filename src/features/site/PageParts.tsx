// Two parts that every page of something to rent has (REQ-122): who the visitor rents from, and how booking works.
export function FactGrid({ rows, label }: { rows: Array<[string, string]>; label: string }) {
  return <dl aria-label={label} className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 border-t border-gray-200">{rows.map(([k, v]) => <div key={k} className="min-w-0 border-b border-gray-200 py-3"><dt className="text-sm text-gray-600">{k}</dt><dd className="font-medium text-[#0A0A0A] [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>;
}
export function HostBox({ rows, children }: { rows: Array<[string, string]>; children?: React.ReactNode }) {
  return <section aria-labelledby="host-h" className="mb-8" data-testid="host"><h2 id="host-h" className="text-xl font-bold text-[#0A0A0A] mb-3">Who you rent from</h2><FactGrid rows={rows} label="Who you rent from" />{children}</section>;
}
export function BookSteps({ steps, children }: { steps: Array<[string, string]>; children?: React.ReactNode }) {
  return (<section aria-labelledby="steps-h" className="mb-8" data-testid="steps"><h2 id="steps-h" className="text-xl font-bold text-[#0A0A0A] mb-3">How booking works</h2>
    <ol className="grid gap-4 sm:grid-cols-3">{steps.map(([name, text], i) => <li key={name} className="border-t-2 border-[#C9A84C] pt-3"><p className="font-semibold text-[#0A0A0A]"><span aria-hidden="true">{i + 1}. </span>{name}</p><p className="text-sm text-gray-700 mt-1">{text}</p></li>)}</ol>{children}</section>);
}
