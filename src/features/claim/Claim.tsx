'use client';
import { ClaimLink, ClaimStart, ClaimStepForms } from '@almash/kit/claim/parts';
import { claimWords, type ClaimAnswer, type ClaimState, type ClaimView } from '@almash/kit/claim';
import { CaptureForm, captureSent } from '@almash/kit/leads/capture';
import { sendForm } from '@/features/site/SiteContext';
import { claimAgain, claimEnter, claimSave, claimStop } from '@/server/actions/claim';
import { useState } from 'react';

// The kit's claim pages with Boook's words, colours (.clm in globals.css) and actions. The first form is one of the public forms:
// the same endpoint, bot check and limits.
const W = claimWords('BOOOK');
async function start(f: FormData): Promise<ClaimAnswer> {
  const r = await sendForm({ form: 'supply_claim', role: 'claim', listing: f.get('slug'), email: f.get('email'), name: f.get('name') });
  if (!r.ok) return { ok: false, message: r.error };
  captureSent('supply_claim');
  return { ok: true, key: String(r.data.key ?? '') };
}
const sendDoc = async (f: FormData): Promise<ClaimAnswer> => (await (await fetch('/api/claim-doc', { method: 'POST', body: f })).json()) as ClaimAnswer;
export const Start = ({ slug }: { slug: string }) => <ClaimStart slug={slug} start={start} sendDoc={sendDoc} words={W}><CaptureForm form="supply_claim" /></ClaimStart>;
export const OpenLink = ({ token, view }: { token: string; view: ClaimView }) => <ClaimLink token={token} view={view} enter={claimEnter} again={claimAgain} words={W} />;
export const Steps = ({ state }: { state: ClaimState }) => <ClaimStepForms state={state} save={claimSave} words={W} />;
export function Stop({ token }: { token: string }) {
  const [said, setSaid] = useState('');
  return said ? <p role="status" className="clm-said">{said}</p> : (
    <form className="clm clm-form" action={async (f) => { setSaid((await claimStop(f)).message ?? ''); }}><input type="hidden" name="token" value={token} /><button className="clm-btn">Stop these emails</button></form>);
}
