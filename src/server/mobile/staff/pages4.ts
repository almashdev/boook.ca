/* eslint-disable @typescript-eslint/no-explicit-any */
import { PAGE_B } from './pages2.ts';
import { PAGE_C, plain } from './pages3.ts';
import { PAGE } from './pages.ts';
import { PAGE_E } from './pages5.ts';
import { acts, badge, card, f, form, list, text, type Block, type Doc } from './doc.ts';
import { doc, type Page } from './pages.ts';

type J = any;
// Guides and Academy come from the kit's learn module (not the door), so staff.ts reads them and these builders draw them.
export const guideDoc = (guides: J[], portal?: string): Doc => doc('/staff/guide', 'Guide', { lead: 'How to use the portal, step by step.' },
  ...guides.filter((g) => !portal || g.portal === portal).map((g): Block => card(g.title, text(g.blurb, true), ...g.sections.map((s: J): Block => card(s.title, text(s.blurb, true), text(plain(s.html))))))) ;
const sceneText = (s: J) => [s.caption, s.say, ...(s.points ?? []).map((p: string) => `• ${p}`), s.visual?.heading ? `${s.visual.heading}: ${s.visual.alt}` : ''].filter(Boolean).join('\n');
export const academyHomeDoc = (h: J): Doc => doc('/staff/academy', 'Academy', { lead: `Short lessons and a quiz for each section. The pass mark is ${Math.round(h.pass_bps / 100)}%.`, search: true },
  ...h.paths.map((p: J): Block => card(`${p.title}${p.mine ? ' (yours)' : ''}`, text(p.blurb, true), list('', p.sections.map((s: J) => ({ key: s.slug, title: s.title, sub: `${s.blurb} ${s.lessons} lessons, ${s.questions} questions${s.best_bps !== null ? `. Best ${Math.round(s.best_bps / 100)}%` : ''}`, badges: [badge(s.status, s.status === 'passed' ? 'dark' : s.status === 'locked' ? 'plain' : 'gold')], go: s.status === 'locked' ? undefined : `/staff/academy/${s.slug}` }))))));
export const academySectionDoc = (s: J): Doc => doc(`/staff/academy/${s.slug}`, s.title, { lead: s.blurb, badges: [badge(s.status, s.status === 'passed' ? 'dark' : 'gold')] },
  ...s.lessons.map((l: J): Block => card(l.title, ...l.scenes.map((sc: J) => text(sceneText(sc))), l.seen ? text('Read.', true) : acts({ do: 'learn_seen', label: 'I have read this lesson', p: { lesson: l.id, slug: s.slug }, tone: 'quiet' }))),
  s.last ? card('Your last try', text(`${s.last.correct} of ${s.last.total} right, ${Math.round(s.last.score_bps / 100)}%. ${s.last.passed ? 'Passed.' : `Pass mark ${Math.round(s.pass_bps / 100)}%.`}`), ...(s.last.results ?? []).filter((r: J) => !r.right).map((r: J) => text(r.explain, true))) : null,
  card('Quiz', form(s.questions.map((q: J, i: number) => f(`a_${i}`, q.prompt, 'select', { required: true, options: q.options.map((o: string, k: number) => ({ value: String(k), label: o })) })), { do: 'learn_quiz', label: 'Send your answers', p: { slug: s.slug } })));
export const REGISTRY: Record<string, Page> = { ...PAGE, ...PAGE_B, ...PAGE_C, ...PAGE_E };
