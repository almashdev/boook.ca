// Loading skeletons shaped like what is coming (owner design rule: never a bare spinner). One per kind of page; each
// route's loading.tsx picks the one that matches. Screen readers hear one "Loading" status. The shimmer stops under
// prefers-reduced-motion (globals.css, .sk).
const Sr = () => <span className="sr-only" role="status">Loading</span>;
const Bar = ({ w, h = 'h-4', className = '' }: { w: string; h?: string; className?: string }) => <span className={`sk block ${h} ${className}`} style={{ width: w }} />;
export function SkeletonCards({ n = 6 }: { n?: number }) {
  return (<div className="container mx-auto px-4 pt-28 pb-16" aria-busy="true"><Sr /><Bar w="16rem" h="h-8" className="mb-6 max-w-full" />
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">{Array.from({ length: n }, (_, i) => <div key={i} className="grid gap-2"><span className="sk block aspect-[4/3] w-full" /><Bar w="80%" /><Bar w="40%" /></div>)}</div></div>);
}
export function SkeletonPage({ portal = false }: { portal?: boolean }) {
  return (<div className={portal ? '' : 'container mx-auto px-4 max-w-3xl pt-28 pb-16'} aria-busy="true"><Sr /><Bar w="18rem" h="h-8" className="mb-4 max-w-full" />
    <div className="grid gap-3 border border-[rgb(0_0_0/0.08)] p-5">{['90%', '70%', '85%', '60%'].map((w) => <Bar key={w} w={w} />)}<Bar w="8rem" h="h-10" className="mt-2" /></div></div>);
}
export function SkeletonTable({ rows = 8 }: { rows?: number }) {
  return (<div aria-busy="true"><Sr /><Bar w="14rem" h="h-8" className="mb-5 max-w-full" /><div className="grid gap-2">{Array.from({ length: rows }, (_, i) => <span key={i} className="sk block h-11 w-full" />)}</div></div>);
}
