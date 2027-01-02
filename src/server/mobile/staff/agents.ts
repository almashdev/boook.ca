import { agentName, agentState, changeRows, desksOf, knownParts, SOURCE_WORDS, STATUS_WORDS, type AgentKnowledge, type AgentOverview, type KnownLine } from '@almash/kit/agents';
import { acts, badge, card, f, form, list, text, when, type Act, type Doc } from './doc.ts';
import { doc } from './pages.ts';

// The Agents page in the staff app (REQ-050): the same words and buttons as the site's AgentsPanel. staff.ts reads
// app.agent_overview for it and sends every button (do: 'agent') to app.agent_desk_do, which checks who may.
const act = (action: string, label: string, p: Act['p'] = {}, o: Partial<Act> = {}): Act => ({ do: 'agent', label, p: { action, ...p }, ...o });
/** What we tell customers: the same rows and buttons as the site's page. */
function known(k: AgentKnowledge) {
  const { differ, asks, topics, off } = knownParts(k);
  const row = (r: KnownLine, sub: string, ...b: Array<[string, string]>) => ({ key: r.id, title: r.ask, sub, acts: b.map(([a, label]) => act(a, label, { id: r.id }, { tone: 'quiet' as const })) });
  return card('What we tell customers', text('The agents and the website answer from this list. The website says what your team told customers after your Yes.', true),
    list('Nothing yet. Add the first answer below.', [
      ...differ.map((r) => row(r, `Two answers differ. In use: ${r.instead_of ?? 'no answer now'}. Your team said: ${r.answer}`, ['know_on', 'Use the new answer'], ['know_off', 'Keep the one in use'])),
      ...asks.map((r) => row(r, `${r.answer} May the website say this too?`, ['know_on', 'Yes'], ['know_off', 'No, take it away'])),
      ...topics.flatMap(([, rows]) => rows.filter((r) => !r.asks)).map((r) => row(r, r.answer, ['know_off', 'Take away'])),
      ...off.map((r) => row(r, `Taken away: ${r.answer}`, ['know_on', 'Put it back']))]),
    form([f('topic', 'Topic', 'text', { required: true, min: 3, max: 40 }), f('ask', 'What a customer asks', 'text', { required: true, min: 8, max: 200 }), f('answer', 'What we answer', 'long', { required: true, min: 12, max: 500, hint: k.settings.length ? `For a price write its name: ${k.settings.map((t) => `${t.write} ${t.about}`).join(', ')}.` : undefined })], act('know_add', 'Add', { website: 'yes' }), 'Add an answer'));
}
export function agentsDoc(d: AgentOverview): Doc {
  const on = d.roles.filter((r) => r.enabled).flatMap(desksOf), label = (role: string) => agentName(d.roles, role);
  return doc('/staff/agents', 'Agents', { lead: d.admin ? 'Five agents, each with its own work.' : 'The agent of your work. It gives a person what a person must decide.' },
    on.length === 0 ? card(undefined, text(`No agent is switched on. ${d.admin ? 'Switch one on below when it has passed its academy.' : 'An Admin switches them on.'}`))
      : card('Ask an agent', form([f('role', 'Agent', 'select', { required: true, options: on.map((r) => ({ value: r.role, label: label(r.role) })) }), f('title', 'What should it do', 'text', { required: true, min: 3, max: 200 }), f('detail', 'Details (optional)', 'long', { max: 4000 })], act('ask', 'Ask'))),
    ...d.roles.map((r) => card(r.name ? `${r.name}, ${r.label}` : r.label, text(agentState(r)), text(`Last 7 days: ${r.done_7d} done, ${r.handed_back_7d} given to a person, ${r.failed_7d} failed.${r.waiting !== null ? ` Waiting now: ${r.waiting}.` : ''}${r.preview_only ? ' It prepares changes and never makes them.' : ''}`, true), desksOf(r).length > 1 ? text(`Looks after: ${desksOf(r).map((k) => k.label).join(', ')}.`, true) : null,
      d.admin ? acts(r.enabled || (r.has_key && r.academy.trained) ? act('switch', r.enabled ? 'Switch off' : 'Switch on', { role: r.role, on: String(!r.enabled) }, { tone: 'quiet' }) : null,
        ...desksOf(r).map((k) => act('note', desksOf(r).length > 1 ? `Extra instructions, ${k.label}` : 'Extra instructions', { role: k.role }, { tone: 'quiet', fields: [f('note', `For the ${k.label} ${desksOf(r).length > 1 ? 'desk' : 'agent'}`, 'long', { max: 2000, value: k.note ?? '' })] }))) : null)),
    d.admin && d.knowledge ? known(d.knowledge) : null,
    card(d.admin ? 'What the agents did' : 'Your requests', list('Nothing yet.', d.items.map((i) => ({ key: i.id, title: i.title, sub: i.outcome ?? undefined, meta: `${i.number}, ${label(i.role)}, ${SOURCE_WORDS[i.source]}, ${when(i.finished_at ?? i.created_at)}`,
      badges: [badge(STATUS_WORDS[i.status], i.status === 'done' ? 'dark' : i.status === 'handed_back' || i.status === 'failed' ? 'warn' : 'gold')],
      acts: [...(i.status === 'queued' || i.status === 'running' ? [act('cancel', 'Cancel', { id: i.id }, { tone: 'quiet' as const })] : []), ...(d.admin && (i.status === 'failed' || i.status === 'handed_back') ? [act('retry', 'Run again', { id: i.id }, { tone: 'quiet' as const })] : [])] })))),
    d.admin ? card('What the agents changed', list('No changes yet.', changeRows(d).map((c) => ({ key: c.id, title: `${c.what}${c.label ? `: ${c.label}` : ''}`, sub: c.lines.join('. ') || undefined, meta: [c.meta, c.end].filter(Boolean).join('. '),
      acts: c.undo ? [act('undo', 'Undo', { id: c.id }, { tone: 'quiet' as const, confirm: 'Put back what it was before?' })] : [] })))) : null);
}
