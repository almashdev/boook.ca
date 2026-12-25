import { useMemo, type ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { AccountHome } from '../screens/Account/AccountHome';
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
import { accountPath, type AccountTarget } from '../screens/Account/logic';
import { FlowsSignIn } from '../screens/Flows/FlowsSignIn';
import { setInvestorToken } from '../screens/Account/store';
import { Account } from './more';
import { usePerson } from './person';
import { goto, type Nav } from './router';

// The guest, owner, investor and partner screens (site: /account, /owner, /investor, /partners/portal). A new screen needs
// its name in AccountTarget (screens/Account/logic.ts) and one line in `render`; tabs.tsx puts it on a bar, more.tsx in a menu.
type Screens = { target: AccountTarget; signedIn: boolean; owner: boolean; email: string };
function render(s: Screens): ReactNode {
  const t = s.target;
  if ((t.portal === 'guest' || t.portal === 'owner') && !s.signedIn) return <FlowsSignIn next={t.portal === 'owner' ? '/owner' : undefined} />;
  if (t.portal === 'guest') {
    switch (t.screen) {
      case 'stays': return <AccountHome />; case 'stay': return <AccountStay number={t.number!} at={t.at} />; case 'updates': return <AccountUpdates />; case 'profile': return <AccountProfile />;
      case 'rewards': return <AccountRewards />; case 'notifications': return <AccountNotifications />; case 'more': return <Account />;
    }
  }
  if (t.portal === 'owner') {
    if (!s.owner) return <OwnerNotYet email={s.email} />;
    switch (t.screen) {
      case 'home': return <OwnerHome at={t.at} />; case 'stays': return <OwnerStays />; case 'statements': return <OwnerStatements />; case 'statement': return <OwnerStatement id={t.id!} />; case 'payouts': return <OwnerPayouts />;
      case 'documents': return <OwnerDocuments />; case 'updates': return <OwnerUpdates />; case 'profile': return <OwnerProfile />; case 'property': return <OwnerProperty id={t.id!} at={t.at} />;
      case 'new': return <OwnerPropertyNew />; case 'sign': return <OwnerPropertySign id={t.id!} />; case 'more': return <Account />;
    }
  }
  if (t.portal === 'investor') return <Investor screen={t.screen} />;
  if (t.portal === 'partner') return <PartnerPortal id={t.id} keyHex={t.key} />;
  return null;
}
/** The investor's screens, or their sign-in while there is no investor session. */
function Investor({ screen }: { screen: 'home' | 'documents' | 'updates' | 'link' }) {
  const p = usePerson(); const nav = useNavigation() as unknown as Nav;
  if (!p.investor) return <InvestorSignIn />;
  const out = () => { setInvestorToken(null).then(() => p.refresh()); };
  if (screen === 'documents') return <InvestorDocuments signedOut={out} />;
  if (screen === 'updates') return <InvestorUpdates signedOut={out} />;
  return <InvestorHome signedOut={out} open={(s) => goto(nav, `/investor/${s}`)} />;
}

/** One account screen, in a tab or on top of one. What it opens goes on the app's own stack, so Back and the swipe work. */
export function AccountScreen({ target }: { target: AccountTarget }) {
  const p = usePerson(); const nav = useNavigation() as unknown as Nav & { goBack: () => void };
  const value = useMemo(() => {
    const ext: Ext = { offer: (token) => goto(nav, `/offer/${token}`), open: (path) => goto(nav, path), find: () => goto(nav, '/book'), signOut: () => { p.signOut(); } };
    return { go: (t: AccountTarget) => goto(nav, accountPath(t)), back: null, done: () => nav.goBack(), ext };
  }, [nav, p]);
  return <NavCtx.Provider value={value}>{render({ target, signedIn: p.signedIn, owner: p.owner, email: p.email })}</NavCtx.Provider>;
}
