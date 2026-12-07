import { useCallback, useEffect, useState } from 'react';
import type { InvestorPortal } from '../../api-account';
import { account } from './store';
import { setInvestorToken } from './store';

/** The investor's portal data, with the error in words; a refused session ends the sign-in. */
export function useInvestor(signedOut: () => void) {
  const [data, setData] = useState<InvestorPortal | null>(null); const [err, setErr] = useState<string | null>(null); const [offline, setOffline] = useState(false);
  const load = useCallback(async () => {
    const r = await account.investor();
    if (r.ok) { setData(r.data); setErr(null); setOffline(false); return; }
    if (r.code === 'auth') { await setInvestorToken(null); signedOut(); return; }
    setErr(r.error); setOffline(r.code === 'offline');
  }, [signedOut]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  return { data, err, offline, reload: load };
}
