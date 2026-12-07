import { View } from 'react-native';
import type { AdminProps } from './kit';
import { Button, Choice, Flag, ListPage, N, Say, Section, T, useAct, useForm } from './kit';
import type { TaxRule } from '../../api-admin';
import { matches, taxBody, taxCodeOk, taxTitle } from './logic';
import { space } from '../../theme';

export function Taxes({ api }: AdminProps) {
  return (
    <ListPage title="Taxes" lead="Have your accountant confirm these rates before the first paid stay. Changes apply to new offers only." searchable load={api.taxes} emptyTitle="No tax rules yet."
      header={(d, reload) => <AddTax api={api} cities={d.cities} reload={reload} />}
      build={(d, q, reload) => d.rules.filter((r) => matches(q, r.label, r.code, taxTitle(r, d.cities))).map((r) => ({ key: r.id, node: <TaxForm api={api} r={r} title={taxTitle(r, d.cities)} reload={reload} /> }))} />
  );
}

const BASES: Array<[string, string]> = [['nights', 'Nights only'], ['all', 'Nights and fees']];

function TaxForm({ api, r, title, reload }: { api: AdminProps['api']; r: TaxRule; title: string; reload: () => Promise<void> }) {
  const { v, set } = useForm({ label: r.label, rate: String(r.rate_bps / 100), base: r.base, max_nights: r.max_nights === null ? '' : String(r.max_nights), active: r.active }); const a = useAct(reload);
  return (
    <Section title={title}>
      <T label="Name on the offer" value={v.label} onChangeText={set('label')} autoCapitalize="sentences" />
      <N label="Rate %" value={v.rate} onChangeText={set('rate')} />
      <Choice label="Charged on" value={v.base} options={BASES} onChange={set('base')} />
      <N label="Up to nights" placeholder="Any" value={v.max_nights} onChangeText={set('max_nights')} />
      <Flag label="On" value={v.active} onChange={set('active')} />
      <Button kind="quiet" title="Save" busy={a.busy} disabled={!v.label.trim() || v.rate === ''} onPress={() => a.run(() => api.saveTax(taxBody(v, r.id)), 'Saved.')} /><Say m={a.msg} />
    </Section>
  );
}

function AddTax({ api, cities, reload }: { api: AdminProps['api']; cities: Array<{ id: string; name: string }>; reload: () => Promise<void> }) {
  const { v, set, reset } = useForm({ city_id: '', code: '', label: '', rate: '', base: 'nights', max_nights: '', active: false }); const a = useAct(reload);
  return (
    <View style={{ gap: space.m }}>
      <Section title="Add a tax">
        <Choice label="City" value={v.city_id} options={[['', 'Every city'], ...cities.map((c): [string, string] => [c.id, c.name])]} onChange={set('city_id')} />
        <T label="Code" placeholder="mat" value={v.code} onChangeText={set('code')} />
        <T label="Name on the offer" value={v.label} onChangeText={set('label')} autoCapitalize="sentences" />
        <N label="Rate %" value={v.rate} onChangeText={set('rate')} />
        <Choice label="Charged on" value={v.base} options={BASES} onChange={set('base')} />
        <N label="Up to nights" placeholder="Any" value={v.max_nights} onChangeText={set('max_nights')} />
        <Button title="Add" busy={a.busy} disabled={!taxCodeOk(v.code) || !v.label.trim() || v.rate === ''} onPress={async () => { if (await a.run(() => api.saveTax(taxBody(v, '', v.city_id, v.code)), 'Added.')) reset(); }} /><Say m={a.msg} />
      </Section>
    </View>
  );
}
