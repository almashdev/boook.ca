import { useState } from 'react';
import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Button, Choice, Line, ListPage, M, Note, P, Say, Section, useAct } from './kit';
import type { Setting, EmailRule } from '../../api-admin';
import { EMAIL_WORD, emailRuleName, matches, settingJsonError, settingRows, settingText } from './logic';
import { space } from '../../theme';

export function Settings({ api }: AdminProps) {
  return (
    <ListPage title="Settings" lead={'Prices, fees, limits and wording. Values are JSON: text goes in "quotes", numbers and true or false do not. The site follows within a minute.'} searchable load={api.settings} emptyTitle="No settings."
      header={(d, reload) => <EmailRules api={api} rules={d.email_rules} reload={reload} />}
      build={(d, q) => d.rows.filter((s) => matches(q, s.key, s.label)).map((s) => ({ key: s.key, node: <SettingForm api={api} s={s} /> }))} />
  );
}

function SettingForm({ api, s }: { api: AdminProps['api']; s: Setting }) {
  const [val, setVal] = useState(settingText(s.value)); const a = useAct();
  const bad = settingJsonError(s.key, val);
  return (
    <Section title={s.label}><P quiet>{`${s.key}${s.is_public ? ', shown on the site' : ''}`}</P>
      <M label="Value" value={val} onChangeText={setVal} rows={settingRows(s.value)} style={{ fontFamily: 'Courier', minHeight: 24 * settingRows(s.value) + 16 }} />
      {bad ? <Note kind="warn">{bad}</Note> : null}
      <Button kind="quiet" title="Save" busy={a.busy} disabled={!!bad} onPress={() => a.run(() => api.setSetting(s.key, val), 'Saved.')} /><Say m={a.msg} /></Section>
  );
}

function EmailRules({ api, rules, reload }: { api: AdminProps['api']; rules: EmailRule[]; reload: () => Promise<void> }) {
  return (
    <Section title="Emails to you" lead="Staff emails to an Admin come in one daily email at 07:00, except those you choose to get at once (at most 3 an hour; more wait for the daily email). Security codes, legal notices, pay and receipts always come at once. Everything still shows in the bell.">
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
