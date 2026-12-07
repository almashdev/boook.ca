import type { AdminProps } from './kit';
import { ListPage, P, Section } from './kit';
import { auditLine, matches } from './logic';

export function Logs({ api }: AdminProps) {
  return (
    <ListPage title="Logs" lead="Every sign-in and every change made through the portal or the hub, newest first. Rows cannot be changed or removed." searchable load={api.logs} emptyTitle="Nothing logged yet"
      build={(rows, q) => rows.filter((l) => matches(q, l.actor, l.action, l.subject, l.via, l.target)).map((l) => { const x = auditLine(l); return { key: String(l.id), node: <Section title={x.title}><P quiet>{x.detail}</P></Section> }; })} />
  );
}
