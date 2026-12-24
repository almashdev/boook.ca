import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api, getToken, setToken } from '../session';
import { getStaffToken, setStaffToken, staffApi, type StaffMenu } from '../api-staff';
import { investorToken, partnerKey, setInvestorToken, setPartnerKey } from '../screens/Account/store';
import { turnOffAlerts } from '../push';
import { modesFor, startMode, type Mode } from './modes';

// Who is using this phone: the guest or owner session, the staff session, an investor's and a partner's own link. The app
// shows one side at a time (its tabs); the Account tab switches between the sides this person has.
export type Person = {
  email: string; name: string | null; signedIn: boolean; owner: boolean; investor: boolean; partner: { id: string; key: string } | null; staff: StaffMenu | null;
  mode: Mode; modes: Mode[]; setMode: (m: Mode) => void;
  /** Reads the sessions again; `to` opens that side when the person has it now. */
  refresh: (to?: Mode) => Promise<void>;
  signOut: () => Promise<void>; staffOut: () => Promise<void>; investorOut: () => Promise<void>;
};
const Ctx = createContext<Person | null>(null);
export const usePerson = (): Person => { const p = useContext(Ctx); if (!p) throw new Error('usePerson needs PersonProvider'); return p; };
const KEY = 'boook.side';

type Known = Pick<Person, 'email' | 'name' | 'signedIn' | 'owner' | 'investor' | 'partner' | 'staff'>;
const NOBODY: Known = { email: '', name: null, signedIn: false, owner: false, investor: false, partner: null, staff: null };

async function read(before: Known): Promise<Known> {
  const [guest, staff, inv, partner] = await Promise.all([getToken(), getStaffToken(), investorToken(), partnerKey()]);
  const [me, menu] = await Promise.all([guest ? api.me() : null, staff ? staffApi.menu() : null]);
  if (me && !me.ok && me.code === 'auth') await setToken(null);
  if (menu && !menu.ok && menu.code === 'auth') await setStaffToken(null);
  return {
    // with no connection the sessions stay as they were: nobody is signed out by a tunnel
    signedIn: !!guest && !(me && !me.ok && me.code === 'auth'), email: me?.ok ? me.data.email : before.email, name: me?.ok ? me.data.name : before.name, owner: me?.ok ? me.data.owner : before.owner && !!guest,
    staff: menu?.ok ? menu.data : staff && !(menu && !menu.ok && menu.code === 'auth') ? before.staff : null, investor: !!inv, partner
  };
}

export function PersonProvider({ children, wait }: { children: ReactNode; wait: ReactNode }) {
  const [known, setKnown] = useState<Known | null>(null);
  const [mode, setModeState] = useState<Mode>('guest');
  const setMode = useCallback((m: Mode) => { setModeState(m); SecureStore.setItemAsync(KEY, m).catch(() => {}); }, []);
  const refresh = useCallback(async (to?: Mode) => {
    const k = await read(known ?? NOBODY); setKnown(k);
    const have = modesFor(k); if (to && have.includes(to)) setMode(to); else setModeState((m) => (have.includes(m) ? m : 'guest'));
  }, [known, setMode]);
  useEffect(() => {
    let live = true;
    Promise.all([read(NOBODY), SecureStore.getItemAsync(KEY).catch(() => null)]).then(([k, saved]) => { if (live) { setModeState(startMode(modesFor(k), saved)); setKnown(k); } });
    return () => { live = false; };
  }, []);
  const value = useMemo<Person | null>(() => known && ({
    ...known, mode, modes: modesFor(known), setMode, refresh,
    signOut: async () => { await turnOffAlerts().catch(() => {}); await api.signOut(); await setToken(null); setKnown({ ...known, signedIn: false, owner: false, email: '', name: null }); setMode('guest'); },
    staffOut: async () => { await staffApi.signOut(); await setStaffToken(null); setKnown({ ...known, staff: null }); setMode(known.owner ? 'owner' : 'guest'); },
    investorOut: async () => { await setInvestorToken(null); setKnown({ ...known, investor: false }); setMode('guest'); }
  }), [known, mode, setMode, refresh]);
  return value ? <Ctx.Provider value={value}>{children}</Ctx.Provider> : <>{wait}</>;
}
export { setPartnerKey };
