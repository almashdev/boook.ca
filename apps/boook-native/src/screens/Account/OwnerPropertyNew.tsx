import { useState } from 'react';
import { Button, Field, P } from '../../ui';
import { AddressHits } from '../AddressHits';
import { account } from './store';
import { Chips, Page, Section, State, useAction, useLoad, useMsg, useNav } from './common';
import { PROPERTY_TYPES, checkNewProperty } from './logic';

// Address first: the street address and the city make the draft; the rooms, the words and the photos come next.
export function OwnerPropertyNew() {
  const { go } = useNav(); const cities = useLoad(() => account.cities());
  const [address, setAddress] = useState(''); const [city, setCity] = useState('toronto'); const [type, setType] = useState('condo'); const [, setM, note] = useMsg(); const { busy, run } = useAction(setM);
  return (
    <Page title="Add a property" lead="Start with the address. It stays private: guests see only the area until their stay is signed and paid.">
      <Section>
        <Field label="Street address, with the unit number" value={address} onChangeText={setAddress} autoComplete="street-address" maxLength={300} />
        <AddressHits value={address} ask={account.addresses} onPick={(h) => { setAddress(h.label); if (h.city_id && cities.data?.some((x) => x.id === h.city_id)) setCity(h.city_id); }} />
        <P>City</P><State l={cities}>{(list) => <Chips label="City" value={city} options={list.map((x) => [x.id, x.name] as [string, string])} onChange={setCity} />}</State>
        <P>Kind of property</P><Chips label="Kind of property" value={type} options={PROPERTY_TYPES} onChange={setType} />{note}
        <Button kind="accent" title="Start this property" busy={busy} onPress={() => { const v = checkNewProperty(address, city); if (!v.ok) return setM({ kind: 'bad', text: v.error });
          return run(() => account.addProperty({ address, city_id: city, property_type: type }), 'Saved.').then((r) => { if (r.ok) go({ portal: 'owner', screen: 'property', id: r.data.id }); }); }} />
      </Section>
    </Page>
  );
}
