import { ago, HEALTH_WORDS, replyHealth, type ReplyChannelRow } from '@almash/kit/reply-watch/model';
import type { AdminProps } from './kit';
import { Badge, ListPage, P, Section } from './kit';

// REQ-108: the site's Admin > Reply channels, natively. Same rows and words as the web table (kit reply-watch model).
export function ReplyChannels({ api }: AdminProps) {
  return (
    <ListPage title="Reply channels" lead="Every message gets a reply within its window. A late one opens a To do." load={api.replyChannels}
      build={(rows: ReplyChannelRow[]) => {
        const now = new Date();
        return rows.map((r) => {
          const h = replyHealth(r);
          return { key: r.channel, node: (
            <Section title={r.label}>
              <Badge kind={h === 'ok' ? 'ok' : h === 'off' ? 'accent' : 'warn'}>{HEALTH_WORDS[h]}</Badge>
              {r.missing && !r.connected ? <P quiet>{r.missing}</P> : null}
              <P>{`Last message in ${ago(r.last_in, now)}, last reply ${ago(r.last_reply, now)}`}</P>
              <P>{`This week: ${r.code_7d} by code, ${r.assistant_7d} by the assistant, ${r.person_7d} by a person`}</P>
              <P>{`Waiting over ${r.window_minutes} min: ${r.unanswered}`}</P>
            </Section>) };
        });
      }} />
  );
}
