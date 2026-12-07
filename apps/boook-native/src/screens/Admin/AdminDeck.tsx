import type { AdminProps } from './kit';
import { ListPage, P, Section } from './kit';
import { matches, slideLines } from './logic';

export function DeckScreen({ api }: AdminProps) {
  return (
    <ListPage title="Investor deck" searchable load={api.deck} emptyTitle="No release notes yet."
      header={(d) => (d.deck.asOf ? <P quiet>{`As of ${d.deck.asOf}`}</P> : null)}
      build={(d, q) => [
        ...d.deck.slides.map((s, i) => ({ s, i })).filter(({ s }) => matches(q, s.title, ...slideLines(s))).map(({ s, i }) => ({ key: `s${i}`, node: (
          <Section title={s.title}><P quiet>{`${d.deck.business} | ${i + 1} of ${d.deck.slides.length}`}</P>
            {s.kind === 'updates' ? (d.updates.length ? d.updates.slice(0, s.count ?? 3).map((u) => <P key={u.id}>{`${u.title}${u.date ? ` (${u.date})` : ''}: ${u.summary}`}</P>) : <P quiet>No release notes yet.</P>) : slideLines(s).map((l, n) => <P key={n}>{l}</P>)}
            {s.note ? <P quiet>{`Notes: ${s.note}`}</P> : null}</Section>) })),
        { key: 'h-updates', node: <Section title="Investor updates" lead="Written from the release notes in docs/releases, newest first.">{d.updates.length === 0 ? <P quiet>No release notes yet.</P> : null}</Section> },
        ...d.updates.filter((u) => matches(q, u.title, u.summary)).map((u) => ({ key: `u${u.id}`, node: <Section title={`${u.title}${u.date ? ` ${u.date}` : ''}`}>{u.summary ? <P>{u.summary}</P> : null}{u.points.map((p, n) => <P key={n}>{`- ${p}`}</P>)}</Section> }))
      ]} />
  );
}
