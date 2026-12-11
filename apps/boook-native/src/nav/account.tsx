import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Linking, View } from 'react-native';
import * as ExpoLinking from 'expo-linking';
import { PortalShell, type Portal } from '@almash/kit/native-app/PortalShell';
import { api } from '../session';
import { AccountHome } from '../screens/Account/AccountHome';
import { AccountMore } from '../screens/Account/AccountMore';
import { AccountNotifications } from '../screens/Account/AccountNotifications';
import { AccountProfile } from '../screens/Account/AccountProfile';
import { AccountRewards } from '../screens/Account/AccountRewards';
import { AccountStay } from '../screens/Account/AccountStay';
import { AccountUpdates } from '../screens/Account/AccountUpdates';
import { InvestorDocuments } from '../screens/Account/InvestorDocuments';
import { InvestorHome } from '../screens/Account/InvestorHome';
import { InvestorSignIn } from '../screens/Account/InvestorSignIn';
import { InvestorUpdates } from '../screens/Account/InvestorUpdates';
import { OwnerDocuments } from '../screens/Account/OwnerDocuments';
import { OwnerHome } from '../screens/Account/OwnerHome';
import { OwnerMore } from '../screens/Account/OwnerMore';
import { OwnerNotYet } from '../screens/Account/OwnerNotYet';
import { OwnerPayouts } from '../screens/Account/OwnerPayouts';
import { OwnerProfile } from '../screens/Account/OwnerProfile';
import { OwnerProperty } from '../screens/Account/OwnerProperty';
import { OwnerPropertyNew } from '../screens/Account/OwnerPropertyNew';
import { OwnerPropertySign } from '../screens/Account/OwnerPropertySign';
import { OwnerStatement } from '../screens/Account/OwnerStatement';
import { OwnerStatements } from '../screens/Account/OwnerStatements';
import { OwnerStays } from '../screens/Account/OwnerStays';
import { OwnerUpdates } from '../screens/Account/OwnerUpdates';
import { PartnerPortal } from '../screens/Account/PartnerPortal';
import { NavCtx, type Ext } from '../screens/Account/common';
import { useTheme } from '../ui';
import { accountRoles, parseAccountLink, type AccountTarget } from '../screens/Account/logic';
import { investorToken, partnerKey, setInvestorToken, setPartnerKey } from '../screens/Account/store';
import { SITE } from '../theme';

// The one place App.tsx wires the account slice: <AccountShell /> is the guest, owner, investor and partner portals in
// one PortalShell (the person's roles decide which tabs appear), with links from emails and texts opening the right screen.
export { AccountStay, InvestorSignIn, PartnerPortal };
/** Deep link paths for App.tsx's linking config (the shell also opens them itself when `links` is on). */
export const accountLinking = { 'account/stays/:number': 'Stay', account: 'Stays', 'account/updates': 'Updates', 'account/notifications': 'Settings' } as const;

type Screens = { target: AccountTarget; signedOut: () => void; investorIn: () => void; investorLink: string | null; owner: boolean; email: string };
function render(s: Screens): ReactNode {
  const t = s.target;
  if (t.portal === 'guest') {
    switch (t.screen) {
      case 'stays': return <AccountHome />; case 'stay': return <AccountStay number={t.number!} />; case 'updates': return <AccountUpdates />; case 'profile': return <AccountProfile />;
      case 'rewards': return <AccountRewards />; case 'notifications': return <AccountNotifications />; case 'more': return <AccountMore />;
    }
  }
  if (t.portal === 'owner') {
    if (!s.owner) return <OwnerNotYet email={s.email} />;
    switch (t.screen) {
      case 'home': return <OwnerHome />; case 'stays': return <OwnerStays />; case 'statements': return <OwnerStatements />; case 'statement': return <OwnerStatement id={t.id!} />; case 'payouts': return <OwnerPayouts />;
      case 'documents': return <OwnerDocuments />; case 'updates': return <OwnerUpdates />; case 'profile': return <OwnerProfile />; case 'property': return <OwnerProperty id={t.id!} />;
      case 'new': return <OwnerPropertyNew />; case 'sign': return <OwnerPropertySign id={t.id!} />; case 'more': return <OwnerMore />;
    }
  }
  if (t.portal === 'investor') return <InvestorSwitch screen={t.screen} link={s.investorLink} onIn={s.investorIn} />;
  if (t.portal === 'partner') return <PartnerPortal id={t.id} keyHex={t.key} />;
  return null;
}
/** The investor's screens, or their sign-in while there is no investor session. */
function InvestorSwitch({ screen, link, onIn }: { screen: 'home' | 'documents' | 'updates' | 'link'; link: string | null; onIn: () => void }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => { investorToken().then(setToken); }, []);
  const out = useCallback(() => setToken(null), []);
  if (token === undefined) return null;
  if (!token) return <InvestorSignIn link={link} done={() => investorToken().then((t) => { setToken(t); if (t) onIn(); })} />;
  if (screen === 'documents') return <InvestorDocuments signedOut={out} />;
  if (screen === 'updates') return <InvestorUpdates signedOut={out} />;
  return <InvestorHome signedOut={out} open={() => {}} />;
}

/** A screen with its own back stack: a stay opens a statement or a property and Back returns. */
function Host({ root, ext, ctx, onClose }: { root: AccountTarget; ext: Ext; ctx: Omit<Screens, 'target'>; onClose?: () => void }) {
  const [stack, setStack] = useState<AccountTarget[]>([root]);
  const top = stack[stack.length - 1]!;
  const hasBack = stack.length > 1;
  const back = useMemo(() => (hasBack ? () => setStack((s) => s.slice(0, -1)) : onClose ?? null), [hasBack, onClose]);
  const value = useMemo(() => ({ go: (t: AccountTarget) => setStack((s) => [...s, t]), back, ext }), [back, ext]);
  return <NavCtx.Provider value={value}>{render({ ...ctx, target: top })}</NavCtx.Provider>;
}

export function AccountShell({ ext, signedOut, links = true }: { ext?: Partial<Ext>; signedOut: () => void; links?: boolean }) {
  const [me, setMe] = useState<{ owner: boolean; email: string } | null>(null);
  const [investor, setInvestor] = useState(false); const [partner, setPartner] = useState(false);
  const [overlay, setOverlay] = useState<AccountTarget | null>(null); const [link, setLink] = useState<string | null>(null);
  useEffect(() => { api.me().then((r) => r.ok && setMe({ owner: r.data.owner, email: r.data.email })); investorToken().then((t) => setInvestor(!!t)); partnerKey().then((k) => setPartner(!!k)); }, []);
  const open = useCallback(async (url: string | null) => {
    const t = url ? parseAccountLink(url) : null; if (!t) return;
    if (t.portal === 'partner') { await setPartnerKey({ id: t.id, key: t.key }); setPartner(true); }
    if (t.portal === 'investor' && t.screen === 'link') setLink(url);
    setOverlay(t);
  }, []);
  useEffect(() => {
    if (!links) return;
    ExpoLinking.getInitialURL().then(open).catch(() => {});
    const s = ExpoLinking.addEventListener('url', ({ url }) => { open(url); });
    return () => s.remove();
  }, [links, open]);
  const x: Ext = useMemo(() => ({ offer: ext?.offer ?? ((token) => { Linking.openURL(`${SITE}/offer/${token}`); }), open: ext?.open ?? ((path) => { Linking.openURL(/^https?:/.test(path) ? path : `${SITE}${path}`); }), find: ext?.find ?? (() => {}),
    signOut: () => { setInvestorToken(null).catch(() => {}); signedOut(); } }), [ext, signedOut]);
  const ctx = { signedOut, investorIn: () => setInvestor(true), investorLink: link, owner: !!me?.owner, email: me?.email ?? '' };
  const host = (root: AccountTarget, key: string) => <Host key={key} root={root} ext={x} ctx={ctx} />;
  const portals: Portal[] = [
    { id: 'guest', label: 'My stays', role: 'guest', tabs: [
      { id: 'stays', label: 'Stays', render: () => host({ portal: 'guest', screen: 'stays' }, 'g-stays') }, { id: 'updates', label: 'Updates', render: () => host({ portal: 'guest', screen: 'updates' }, 'g-updates') },
      { id: 'rewards', label: 'Rewards', render: () => host({ portal: 'guest', screen: 'rewards' }, 'g-rewards') }, { id: 'more', label: 'Account', render: () => host({ portal: 'guest', screen: 'more' }, 'g-more') }] },
    { id: 'owner', label: 'Owner', role: 'owner', tabs: [
      { id: 'home', label: 'Overview', render: () => host({ portal: 'owner', screen: 'home' }, 'o-home') }, { id: 'stays', label: 'Stays', render: () => host({ portal: 'owner', screen: 'stays' }, 'o-stays') },
      { id: 'statements', label: 'Statements', render: () => host({ portal: 'owner', screen: 'statements' }, 'o-st') }, { id: 'payouts', label: 'Payouts', render: () => host({ portal: 'owner', screen: 'payouts' }, 'o-pay') },
      { id: 'more', label: 'More', render: () => host({ portal: 'owner', screen: 'more' }, 'o-more') }] },
    { id: 'investor', label: 'Investor', role: 'investor', tabs: [
      { id: 'home', label: 'Dashboard', render: () => host({ portal: 'investor', screen: 'home' }, 'i-home') }, { id: 'documents', label: 'Documents', render: () => host({ portal: 'investor', screen: 'documents' }, 'i-docs') },
      { id: 'updates', label: 'Updates', render: () => host({ portal: 'investor', screen: 'updates' }, 'i-up') }] }
  ];
  const roles = accountRoles({ signedIn: true, owner: !!me?.owner, investor, partner });
  if (partner) portals.push({ id: 'partner', label: 'Partner', role: 'partner', tabs: [{ id: 'page', label: 'Partner page', render: () => <PartnerStored ext={x} ctx={ctx} /> }] });
  return (
    <>
      <PortalShell portals={portals} roles={roles} />
      {overlay ? <OverlayHost root={overlay} ext={x} ctx={ctx} onClose={() => { setOverlay(null); setLink(null); }} /> : null}
    </>
  );
}
function PartnerStored({ ext, ctx }: { ext: Ext; ctx: Omit<Screens, 'target'> }) {
  const [k, setK] = useState<{ id: string; key: string } | null>(null);
  useEffect(() => { partnerKey().then(setK); }, []);
  return k ? <Host root={{ portal: 'partner', id: k.id, key: k.key }} ext={ext} ctx={ctx} /> : null;
}
/** A link opens its screen over the portals, with Back to close. */
function OverlayHost(p: { root: AccountTarget; ext: Ext; ctx: Omit<Screens, 'target'>; onClose: () => void }) {
  return <ExpoOverlay><Host root={p.root} ext={p.ext} ctx={p.ctx} onClose={p.onClose} /></ExpoOverlay>;
}
function ExpoOverlay({ children }: { children: ReactNode }) { const { c } = useTheme(); return <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.bg }}>{children}</View>; }

/** One account screen with its own back stack, for App.tsx screens that open a single account page (a stay link, Settings). */
export function AccountScreen({ root, signedOut, onClose }: { root: AccountTarget; signedOut?: () => void; onClose?: () => void }) {
  const [me, setMe] = useState<{ owner: boolean; email: string } | null>(null);
  useEffect(() => { api.me().then((r) => r.ok && setMe({ owner: r.data.owner, email: r.data.email })); }, []);
  const ext: Ext = useMemo(() => ({ offer: (token) => { Linking.openURL(`${SITE}/offer/${token}`); }, open: (path) => { Linking.openURL(/^https?:/.test(path) ? path : `${SITE}${path}`); }, find: () => {}, signOut: signedOut ?? (() => {}) }), [signedOut]);
  return <Host root={root} ext={ext} ctx={{ signedOut: signedOut ?? (() => {}), investorIn: () => {}, investorLink: null, owner: !!me?.owner, email: me?.email ?? '' }} onClose={onClose} />;
}
