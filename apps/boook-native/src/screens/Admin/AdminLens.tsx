import { CHANNEL_LABEL, pageName, type LensDevice } from '@almash/kit/lens/model';
import type { AdminProps } from './kit';
import { Badge, ListPage, P, Section } from './kit';

// REQ-103: the site's Admin > Lens overview, natively: the last 7 days, the pages where people get stuck and where visits came
// from (AI answer engines named). Replays, heat maps and the live Watch page draw page copies and stay on the website.
export type LensOverview = { totals: { views: number; sessions: number; rage: number; dead: number; avg_depth: number };
  pages: Array<{ path: string; device: LensDevice; views: number; rage: number; dead: number }>; channels: Array<{ channel: string; group: string; sessions: number }> };
export function Lens({ api }: AdminProps) {
  return (
    <ListPage title="Lens" lead="Where people click, where they get stuck and how far they read on the public pages. Replays and the Watch page are on the website." load={api.lens}
      build={(d: LensOverview) => [
        { key: 'totals', node: (
          <Section title="Last 7 days">
            <P>{`${d.totals.views} page ${d.totals.views === 1 ? 'view' : 'views'} in ${d.totals.sessions} ${d.totals.sessions === 1 ? 'visit' : 'visits'}, read ${d.totals.avg_depth}% on average`}</P>
            <P>{`${d.totals.rage} rage clicks, ${d.totals.dead} dead clicks`}</P>
          </Section>) },
        ...d.pages.map((p) => ({ key: `${p.path}|${p.device}`, node: (
          <Section title={pageName(p)}>
            <Badge kind="warn">{`${p.rage} rage, ${p.dead} dead`}</Badge>
            <P quiet>{`${p.views} views`}</P>
          </Section>) })),
        { key: 'channels', node: (
          <Section title="Where visits came from">
            {d.channels.length ? d.channels.map((c) => <P key={c.channel}>{`${CHANNEL_LABEL[c.channel] ?? c.channel}: ${c.sessions}${c.group === 'ai' ? ' (AI answer engine)' : ''}`}</P>) : <P quiet>No visits kept yet.</P>}
          </Section>) }
      ]} />
  );
}
