import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { FIVE, bookHref } from '../../../../src/lib/offer.ts';
import type { IconName } from '../icon-paths';
import { biometricOn, setBiometric } from '../session';
import { turnOffAlerts, turnOnAlerts } from '../push';
import { Button, Card, Columns, H1, H2, Note, P, Row, Screen, useTheme } from '../ui';
import { space } from '../theme';
import { flows } from '../screens/Flows/flowsApi';
import { GAME_TEXT } from '../../../../src/features/games/words.ts';
import { MODE_WORDS, type Mode } from './modes';
import { usePerson } from './person';
import { goto, type Nav } from './router';

// The Account tab, the same screen on every side of the app: this side's other pages, the other sides this person has,
// phone alerts and unlock, the whole site grouped in a few menus, and sign out. Links are site addresses (nav/routes.ts).
type Link = [label: string, href: string];
const MODE_ICON: Record<Mode, IconName> = { guest: 'home', owner: 'building', staff: 'dashboard', investor: 'chart', partner: 'partner' };
const MINE: Partial<Record<Mode, Link[]>> = {
  guest: [['Your profile', '/account/profile'], ['Your listings', '/account/listings'], ['Your rewards', '/account/rewards'], ['How we keep you posted', '/account/notifications']],
  owner: [['Documents', '/owner/documents'], ['Updates', '/owner/updates'], ['Your profile', '/owner/profile'], ['Add a property', '/owner/properties/new'], ['How we keep you posted', '/account/notifications']]
};
/** The site's menus and footer (src/features/site/menu.ts, footer.tsx), in groups of at most seven. */
export const SITE_MENUS: Array<{ title: string; icon: IconName; links: Link[] }> = [
  { title: 'Book', icon: 'search', links: [...FIVE.map((k): Link => [k.label, bookHref(k.type)]), ['Local businesses', '/find'], ['Cars for rent now', '/cars-for-rent']] },
  { title: 'Browse by type', icon: 'home', links: [['Stays by type and size', '/stays'], ['Rentals by place', '/rentals'], ['Boats and jet skis', '/boats'], ['Car rentals', '/cars'], ['Cars by make and model', '/car-models'], ['Chauffeur service', '/chauffeur'], ['With your stay', '/services']] },
  { title: 'Find what fits', icon: 'pin', links: [['Pick a kind, we pick the place', '/pick'], ['By place', '/in'], ['By occasion', '/for'], ['Compare', '/compare'], ['Boat and jet ski licence', '/guides/boat-and-jet-ski-licence-ontario']] },
  { title: 'For owners and partners', icon: 'building', links: [['For owners', '/owners'], ['List your property', '/list-your-property'], ['Post a listing', '/post-a-listing'], ['How to list and price', '/host'], ['Toronto rental rules', '/guides/toronto-short-term-rental-rules'], ['Owner guide', '/owners/guide'], ['Referral partners', '/partners']] },
  { title: 'Help and guides', icon: 'book', links: [['How it works', '/how-it-works'], ['Questions and answers', '/faq'], ['Answers before you book', '/answers'], ['Guest guide', '/guide'], ['Guides', '/guides'], ['BOOOK Rewards', '/rewards'], ['Cancellations', '/cancellation-policy'], ['Contact', '/contact']] },
  { title: 'About BOOOK', icon: 'file', links: [['About', '/about'], ['Careers', '/careers'], ['Partner guide', '/partners/guide'], ['Notes', '/notes'], ['Terms', '/terms'], ['Privacy', '/privacy']] }
];

/** A heading that opens its links in place, so the screen starts with a few choices. */
function Fold({ title, icon, links, open, toggle, go }: { title: string; icon: IconName; links: Link[]; open: boolean; toggle: () => void; go: (h: string) => void }) {
  return <Card><Row title={title} icon={icon} trailing={open ? 'Close' : `${links.length}`} onPress={toggle} />{open ? links.map(([l, h]) => <Row key={h} title={l} onPress={() => go(h)} />) : null}</Card>;
}

export function Account() {
  const p = usePerson(); const { c } = useTheme(); const nav = useNavigation() as unknown as Nav;
  const go = (h: string) => goto(nav, h);
  const [bio, setBio] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; message: string } | null>(null); const [open, setOpen] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [game, setGame] = useState(false); const [gifts, setGifts] = useState(false);
  useEffect(() => { flows.site().then((r) => { if (r.ok) { setGame(!!r.data.game); setGifts(!!r.data.gift_cards); } }).catch(() => {}); }, []);
  useEffect(() => { biometricOn().then(setBio).catch(() => {}); }, []);
  const mine = p.signedIn ? MINE[p.mode] ?? [] : [];
  const others = p.modes.filter((m) => m !== p.mode);
  const anyone = p.signedIn || p.staff || p.investor;
  return (
    <Screen>
      <H1>{p.name && p.mode !== 'staff' ? p.name : 'Account'}</H1>
      {p.signedIn ? <P quiet>{`Signed in as ${p.email || 'you'}`}</P> : null}
      <Columns>{[
        !p.signedIn && p.mode === 'guest' ? <Card key="in"><H2>Your stays and your property</H2><P quiet>Sign in with your email address. We send you a link: no password.</P><Button title="Sign in" onPress={() => go('/account/sign-in')} /></Card> : null,
        mine.length ? <Card key="mine">{mine.map(([l, h]) => <Row key={h} title={l} onPress={() => go(h)} />)}</Card> : null,
        game && p.mode === 'guest' ? <Card key="game"><Row title={GAME_TEXT.kicker} icon="star" detail="One quick game. Every play wins a saving." onPress={() => go('/play')} /></Card> : null,
        gifts && p.mode === 'guest' ? <Card key="gifts"><Row title="Gift cards" icon="money" detail="Give a stay with BOOOK." onPress={() => go('/gift-cards')} /></Card> : null,
        others.length ? <Card key="sides"><H2>Switch to</H2>{others.map((m) => <Row key={m} icon={MODE_ICON[m]} title={MODE_WORDS[m]} onPress={() => p.setMode(m)} />)}</Card> : null,
        p.signedIn ? (
          <Card key="alerts">
            <H2>Phone alerts</H2>
            <P quiet>An alert the moment something changes. You choose the kinds under How we keep you posted.</P>
            {msg ? <Note kind={msg.ok ? 'ok' : 'bad'}>{msg.message}</Note> : null}
            <Button title="Turn alerts on" icon="bell" busy={busy} onPress={async () => { setBusy(true); const r = await turnOnAlerts().catch(() => ({ ok: false, message: 'Alerts could not be turned on. Try again.' })); setBusy(false); setMsg(r); }} />
            <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => { await turnOffAlerts().catch(() => {}); setMsg({ ok: true, message: 'Alerts are off for this phone.' }); }} />
          </Card>) : null,
        anyone ? (
          <Card key="lock">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
              <Text style={{ flex: 1, fontSize: 16, color: c.text }}>Unlock BOOOK with Face ID or fingerprint</Text>
              <Switch style={{ alignSelf: 'center' }} trackColor={{ true: '#A8893A', false: '#8B857B' }} ios_backgroundColor="#8B857B" thumbColor="#FFFFFF" value={bio} onValueChange={async (v) => { if (await setBiometric(v)) setBio(v); else setMsg({ ok: false, message: 'Set up Face ID or a fingerprint in your phone settings first.' }); }} accessibilityLabel="Unlock BOOOK with Face ID or fingerprint" />
            </View>
          </Card>) : null,
        ...SITE_MENUS.map((m) => <Fold key={m.title} {...m} open={open === m.title} toggle={() => setOpen(open === m.title ? null : m.title)} go={go} />),
        <Card key="doors">
          {!p.staff ? <Row title="Staff sign-in" onPress={() => go('/staff')} /> : null}
          {!p.investor ? <Row title="Investor sign-in" onPress={() => go('/investor')} /> : null}
          {p.signedIn && !p.owner ? <Row title="Property owner sign-in" onPress={() => go('/owner')} /> : null}
          {p.signedIn ? <Row title="Sign out" icon="leave" onPress={() => { p.signOut(); }} /> : null}
          {p.mode === 'investor' ? <Row title="Sign out as investor" icon="leave" onPress={() => { p.investorOut(); }} /> : null}
        </Card>
      ].filter((x) => x !== null)}</Columns>
    </Screen>
  );
}
