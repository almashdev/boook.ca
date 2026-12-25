import Link from 'next/link';
import { findList, NEAR, type Found } from '@/server/supply';
import { CardGrid } from './ui';
import { CREDIT, KINDS, type PublicKind } from './words';

/** The local businesses of a kind near Toronto, best filled in and nearest first, for the pages in the main menu. */
export async function LocalNear({ kinds }: { kinds: PublicKind[] }) {
  const lists = await Promise.all(kinds.map((kind) => findList({ kind, ...NEAR, size: 12 }).catch((): Found => ({ total: 0, items: [], town: null }))));
  const shown = kinds.map((kind, i) => ({ words: KINDS[kind], found: lists[i]! })).filter((x) => x.found.total > 0);
  if (!shown.length) return null;
  return (<div className="mb-12 grid gap-10">
    {shown.map(({ words, found }) => (<section key={words.path}>
      <h2 className="text-2xl font-semibold text-[#0A0A0A] mb-4">{words.plural} near Toronto</h2>
      <CardGrid items={found.items} />
      <p className="mt-4"><Link href={`/find/${words.path}/on`} className="underline font-medium">{`All ${words.plural.toLowerCase()} in Ontario`}</Link></p>
    </section>))}
    <p className="text-xs text-gray-600">{CREDIT}</p>
  </div>);
}
