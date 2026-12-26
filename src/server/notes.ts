import 'server-only';
import { cache } from 'react';
import { blogTick, aiAsk, syncSeedTexts, type BlogStore, type Post, type PostStatus } from '@almash/kit/blog';
import { aiAvailable } from '@almash/kit/ai';
import { rpc } from '@/lib/db/repo';
import { env } from './env';
import { NOTES } from '@/features/notes/config';
import { NOTE_SEEDS } from '@/features/notes/seeds';

// REQ-085: the quiet blog's reads and writes. The database functions are for the server only (migration 0070).
type Row = Record<string, unknown>;
const toPost = (r: Row): Post => ({
  slug: String(r.slug), title: String(r.title), description: String(r.description), bodyMd: String(r.body_md), topicId: String(r.topic_id), personaId: String(r.persona_id),
  tags: (r.tags as string[]) ?? [], status: r.status as PostStatus, links: (r.links as string[]) ?? [], publishedAt: r.published_at ? new Date(r.published_at as string).toISOString() : null,
  updatedAt: new Date(r.updated_at as string).toISOString(), source: r.source as Post['source']
});

export const notesStore: BlogStore = {
  async list(o) { return (await rpc<Row[]>('note_list')).map(toPost).filter((p) => !o?.status || p.status === o.status); },
  async get(slug) { const r = await rpc<Row | null>('note_get', { p_slug: slug }); return r ? toPost(r) : null; },
  async save(p) {
    await rpc('note_save', { p: { slug: p.slug, title: p.title, description: p.description, body_md: p.bodyMd, topic_id: p.topicId, persona_id: p.personaId, tags: [...p.tags], status: p.status,
      links: [...p.links], published_at: p.publishedAt, source: p.source } });
  }
};

export const publishedNotes = cache(() => notesStore.list({ status: 'published' }).catch(() => [] as Post[]));
export const publishedNote = cache(async (slug: string) => { const p = /^[a-z0-9][a-z0-9-]{1,119}$/.test(slug) ? await notesStore.get(slug).catch(() => null) : null; return p?.status === 'published' ? p : null; });

let running = false, trouble: string | null = null;
/** The notes job: new seed posts at once, then one model-written post when the cadence allows. The model is slow, so the write runs in the
 *  background and never overlaps itself; the tick returns after the seeds. */
export async function runNotes(): Promise<{ seeded: number; writing: boolean }> {
  const seeded = await syncSeedTexts(notesStore, NOTE_SEEDS);
  if (!aiAvailable(env) || running) return { seeded, writing: running };
  // the write ends after this job returned: what went wrong is this run's answer. A topic that failed rests for 30 days (0233).
  const last = trouble; trouble = null;
  if (last) throw new Error(`the last note was not written: ${last}`);
  running = true;
  const rest = new Set(await rpc<string[]>('note_resting'));
  void blogTick({ cfg: { ...NOTES, topics: NOTES.topics.filter((t) => !rest.has(t.id)) }, store: notesStore, seeds: {}, ask: aiAsk(env) })
    .then(async ({ write: w }) => { if (w.done === 'failed') { trouble = w.message ?? 'its text did not pass our checks'; await rpc('note_rest_add', { p_topic: w.topicId, p_why: (w.message ?? w.problems.join('; ')).slice(0, 300) }); } else if (w.done === 'error') trouble = w.message; })
    .catch(() => { trouble = 'it could not be saved'; }).finally(() => { running = false; });
  return { seeded, writing: true };
}
