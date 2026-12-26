import { useState } from 'react';
import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Button, Choice, Flag, Line, ListPage, M, N, P, Say, Section, T, useAct } from './kit';
import type { Control } from '../../../../../src/lib/settings-form';
import type { Setting, EmailRule } from '../../api-admin';
import { EMAIL_WORD, emailRuleName, matches, settingPart, settingStart, settingTick } from './logic';
import { space } from '../../theme';

export function Settings({ api }: AdminProps) {
  return (
    <ListPage title="Settings" lead="Prices, fees, limits and wording. The site follows within a minute of a save." searchable load={api.settings} emptyTitle="No settings."
      header={(d, reload) => <EmailRules api={api} rules={d.email_rules} reload={reload} />}
      build={(d, q) => d.rows.filter((s) => matches(q, s.key.replace(/_/g, ' '), s.form.label, s.form.help, s.form.topic)).sort((a, b) => a.form.topic.localeCompare(b.form.topic) || a.form.label.localeCompare(b.form.label)).map((s) => ({ key: s.key, node: <SettingCard key={JSON.stringify(s.value)} api={api} s={s} /> }))} />
  );
}

type Value = Control['value'];
/** One setting with ordinary controls: the server says which (src/lib/settings-form.ts) and reads them back. */
function SettingCard({ api, s }: { api: AdminProps['api']; s: Setting }) {
  const f = s.form;
  const [v, setV] = useState<Record<string, Value>>(() => settingStart(f.controls)); const a = useAct();
  const set = (name: string) => (x: Value) => setV((o) => ({ ...o, [name]: x }));
  return (
    <Section title={f.label} lead={[f.help, f.shown && 'Shown on the site.'].filter(Boolean).join(' ')}><P quiet>{f.topic}</P>
      {f.locked ? <P>{String(f.controls[0]?.value || 'Not set yet')}</P> : (<>
        {f.controls.map((c, i) => { const part = settingPart(f.controls, i); return <View key={c.name} style={{ gap: space.xs }}>{part ? <P>{part}</P> : null}<ControlBox c={c} value={v[c.name] ?? ''} set={set(c.name)} /></View>; })}
        <Button kind="quiet" title="Save" busy={a.busy} onPress={() => a.run(() => api.setSetting(s.key, v), 'Saved.')} /><Say m={a.msg} /></>)}
    </Section>
  );
}
function ControlBox({ c, value, set }: { c: Control; value: Value; set: (v: Value) => void }) {
  const label = c.unit ? `${c.label} (${c.unit})` : c.label;
  if (c.kind === 'switch') return <Flag label={c.label} value={value === true} onChange={set} />;
  if (c.kind === 'checks') return <View>{c.options!.map((o) => <Flag key={o.value} label={o.label} value={(value as string[]).includes(o.value)} onChange={() => set(settingTick(value as string[], o.value))} />)}</View>;
  if (c.kind === 'select') return <Choice label={c.label} value={String(value)} options={c.options!.map((o) => [o.value, o.label] as [string, string])} onChange={set} />;
  if (c.kind === 'lines' || c.kind === 'long') return <M label={c.label} value={String(value)} onChangeText={set} rows={4} />;
  if (c.kind === 'number' || c.kind === 'money') return (c.min ?? 0) < 0 ? <T label={label} value={String(value)} onChangeText={set} keyboardType="numbers-and-punctuation" /> : <N label={label} value={String(value)} onChangeText={set} />;
  return <T label={c.kind === 'time' ? `${c.label} (24 hours, 16:00)` : label} value={String(value)} onChangeText={set} />;
}

function EmailRules({ api, rules, reload }: { api: AdminProps['api']; rules: EmailRule[]; reload: () => Promise<void> }) {
  return (
    <Section title="Emails to you" lead="Staff emails to an Admin come in one daily email at 7:00 a.m., except those you choose to get at once (at most 3 an hour; more wait for the daily email). Security codes, legal notices, pay and receipts always come at once. Everything still shows in the bell.">
      {rules.length === 0 ? <P quiet>No staff emails yet.</P> : rules.map((r) => <Rule key={r.template} api={api} r={r} reload={reload} />)}
    </Section>
  );
}

function Rule({ api, r, reload }: { api: AdminProps['api']; r: EmailRule; reload: () => Promise<void> }) {
  const a = useAct(reload);
  if (r.locked) return <Line k={emailRuleName(r)} v="Always at once" />;
  return (
    <View style={{ gap: space.xs }}>
      <Choice label={emailRuleName(r)} value={r.mine ?? ''} options={[['', `Default (${EMAIL_WORD[r.default]})`], ['now', EMAIL_WORD.now], ['digest', EMAIL_WORD.digest], ['off', EMAIL_WORD.off]]} onChange={(m) => a.run(() => api.setEmailRule(r.template, m), 'Saved.')} /><Say m={a.msg} />
    </View>
  );
}
