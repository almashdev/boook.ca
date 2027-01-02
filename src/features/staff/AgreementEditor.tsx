'use client';
import { useActionState } from 'react';
import { btn, input } from '@/features/portal/styles';
import { agreementPublish } from '@/server/actions/accounts';

/** The wording of the guest agreement: what is typed stays when it is refused, with the reason beside the button. */
export function AgreementEditor({ version, body, places }: { version: string; body: string; places: string[] }) {
  const [said, send, busy] = useActionState<{ body: string; error: string | null; version: string | null } | null, FormData>(agreementPublish, null);
  return (<form action={send} key={version} className="grid gap-3"><input type="hidden" name="from" value={version} />
    <label className="text-sm">The agreement<textarea key={said?.body ?? version} name="body" required rows={24} defaultValue={said?.body ?? body} className={`${input} font-mono`} /></label>
    <p className="text-sm">Filled in for each stay, so keep them all: <span className="break-words font-mono text-xs">{places.map((p) => `{{${p}}}`).join(' ')}</span></p>
    <label className="text-sm">What changed (only staff read it)<input name="note" maxLength={300} className={input} /></label>
    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="reviewed" className="size-5" /> A lawyer has read this wording</label>
    <div className="flex flex-wrap items-center gap-3"><button className={btn} disabled={busy}>{busy ? 'Publishing' : 'Publish a new version'}</button>
      {said?.error && <p role="alert" className="text-sm"><strong>Not published.</strong> {said.error}</p>}{said?.version && <p role="status" className="text-sm">Version {said.version} is published. New offers use it from now on.</p>}</div>
  </form>);
}
