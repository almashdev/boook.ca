import { useState } from 'react';
import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Badge, Button, Flag, Line, ListPage, M, N, P, Say, Section, T, sure, useAct, useForm } from './kit';
import type { Academy } from '../../api-admin';
import { matches, optionsOk, passPctOk, scenesText, when } from './logic';
import { space } from '../../theme';

export function AcademySetup({ api }: AdminProps) {
  return (
    <ListPage title="Academy setup" lead="The lessons and quizzes come from the repository (docs/academy). An edit here is kept when new content arrives; the section then shows Edited here." searchable load={api.academy}
      header={(d, reload) => (<View style={{ gap: space.m }}>
        <AcademySettings api={api} d={d} reload={reload} />
        <Section title="Progress">{d.progress.length === 0 ? <P quiet>No staff yet.</P> : d.progress.map((p) => <Line key={p.staff_id} k={`${p.name}, ${p.role}`} v={`Passed ${p.passed} of ${p.total}, ${p.attempts} attempts, last try ${p.last_at ? p.last_at.slice(0, 10) : 'none'}`} />)}</Section>
        <Section title="Paths">{d.paths.length === 0 ? <P quiet>No path yet. Paths come from docs/academy/paths.json.</P> : d.paths.map((p) => <Line key={p.code} k={p.title} v={`for ${p.roles.join(', ')}: ${p.sections.length ? p.sections.join(', ') : 'no sections yet'}`} />)}</Section>
      </View>)}
      build={(d, q, reload) => d.sections.filter((s) => matches(q, s.title, s.slug, s.blurb)).map((s) => ({ key: s.slug, node: <AcademySection api={api} s={s} reload={reload} /> }))} />
  );
}

function AcademySettings({ api, d, reload }: { api: AdminProps['api']; d: Academy; reload: () => Promise<void> }) {
  const { v, set } = useForm({ pass_pct: String(Math.round(d.settings.pass_bps / 100)), gate: d.settings.gate }); const a = useAct(reload);
  return (
    <Section title="Pass mark and gate">
      <N label="Pass mark (%)" value={v.pass_pct} onChangeText={set('pass_pct')} />
      <Flag label="Gate: staff open only the academy and the guide until they pass their path" value={v.gate} onChange={set('gate')} />
      <Button kind="quiet" title="Save settings" busy={a.busy} disabled={!passPctOk(v.pass_pct)} onPress={() => a.run(() => api.saveAcademy({ op: 'settings', pass_pct: v.pass_pct, gate: v.gate }), 'Saved.')} /><Say m={a.msg} />
    </Section>
  );
}

function AcademySection({ api, s, reload }: { api: AdminProps['api']; s: Academy['sections'][number]; reload: () => Promise<void> }) {
  const { v, set } = useForm({ title: s.title, blurb: s.blurb }); const a = useAct(reload);
  return (
    <Section title={s.title}>
      {s.edited ? <Badge kind="warn">Edited here</Badge> : null}
      <T label="Title" value={v.title} onChangeText={set('title')} autoCapitalize="sentences" maxLength={100} /><T label="Blurb" value={v.blurb} onChangeText={set('blurb')} autoCapitalize="sentences" maxLength={400} />
      <Button kind="quiet" title="Save section" busy={a.busy} disabled={!v.title.trim()} onPress={() => a.run(() => api.saveAcademy({ op: 'section', slug: s.slug, ...v }), 'Saved.')} /><Say m={a.msg} />
      {s.lessons.map((l) => <Lesson key={l.id} api={api} l={l} reload={reload} />)}
      {s.questions.map((q) => <Question key={q.id} api={api} q={q} reload={reload} />)}
      <Question api={api} slug={s.slug} reload={reload} />
    </Section>
  );
}

function Lesson({ api, l, reload }: { api: AdminProps['api']; l: Academy['sections'][number]['lessons'][number]; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const { v, set } = useForm({ title: l.title, scenes: scenesText(l.scenes) }); const a = useAct(reload);
  return (
    <View style={{ gap: space.s }}>
      <Button kind="quiet" title={`Lesson ${l.sort + 1}: ${l.title}`} onPress={() => setOpen(!open)} />
      {open ? (<>
        <T label="Title" value={v.title} onChangeText={set('title')} autoCapitalize="sentences" maxLength={100} />
        <M label={'Scenes (one per block; first line the caption, "- " lines are points, "Say:" is read aloud)'} value={v.scenes} onChangeText={set('scenes')} rows={8} autoCapitalize="sentences" />
        <Button kind="quiet" title="Save lesson" busy={a.busy} disabled={!v.title.trim() || !v.scenes.trim()} onPress={() => a.run(() => api.saveAcademy({ op: 'lesson', id: l.id, ...v }), 'Saved.')} /><Say m={a.msg} />
      </>) : null}
    </View>
  );
}

function Question({ api, q, slug, reload }: { api: AdminProps['api']; q?: Academy['sections'][number]['questions'][number]; slug?: string; reload: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const { v, set, reset } = useForm({ prompt: q?.prompt ?? '', options: q?.options.join('\n') ?? '', answer: q ? String(q.answer + 1) : '1', explain: q?.explain ?? '' }); const a = useAct(reload);
  return (
    <View style={{ gap: space.s }}>
      <Button kind="quiet" title={q ? `Question ${q.sort + 1}: ${q.prompt}` : 'Add a question'} onPress={() => setOpen(!open)} />
      {open ? (<>
        <T label="Question" value={v.prompt} onChangeText={set('prompt')} autoCapitalize="sentences" maxLength={400} />
        <M label="Options (one per line, 2 to 6)" value={v.options} onChangeText={set('options')} rows={4} autoCapitalize="sentences" />
        <N label="Right option (its number in the list)" value={v.answer} onChangeText={set('answer')} />
        <T label="Why (shown after a try)" value={v.explain} onChangeText={set('explain')} autoCapitalize="sentences" maxLength={600} />
        <Button kind="quiet" title={q ? 'Save question' : 'Add question'} busy={a.busy} disabled={!v.prompt.trim() || !optionsOk(v.options, v.answer)} onPress={async () => { if (await a.run(() => api.saveAcademy(q ? { op: 'question', id: q.id, ...v } : { op: 'question_add', slug, ...v }), q ? 'Saved.' : 'Added.') && !q) { reset(); setOpen(false); } }} />
        {q ? <Button kind="quiet" title="Delete question" onPress={async () => { if (await sure('Delete this question?', q.prompt, 'Delete')) a.run(() => api.saveAcademy({ op: 'question_delete', id: q.id }), 'Deleted.'); }} /> : null}
        <Say m={a.msg} />
      </>) : null}
    </View>
  );
}
