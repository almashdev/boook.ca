'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ASK_PERSON, QUICK } from './chat-answers';
import { useSite } from './SiteContext';
import { ChatNudge } from '@almash/kit/chat/nudge';
import '@almash/kit/chat/chat.css';
import { chatLines } from './chat-lines';
import { AppleRelayNote } from '@almash/kit/forms/relay-note';

// The site chat. Common questions get a quick answer from the settings and the place on the page (chat-answers.ts); a
// person on our team answers the rest from the staff Inbox. The box asks every few seconds while it is open.
// Leave an email and the answer comes by email too when you have left the page.
type Msg = { id: number; author: 'guest' | 'staff' | 'system'; body: string; at: string; by: string | null };
type State = { on: boolean; status?: string | null; messages: Msg[]; email?: string | null; name?: string | null; /** signed in: we know who writes */ known?: boolean };
const HIDE = ['/staff', '/admin', '/account', '/owner', '/offer', '/invoice', '/pay', '/app'];

export function ChatBox() {
  const path = usePathname() ?? '/';
  const { replyPromise } = useSite();
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState<State>({ on: true, messages: [] });
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [said, setSaid] = useState<string | null>(null);   // the line that the visitor answered
  const list = useRef<HTMLOListElement>(null);
  const read = useCallback(async () => {
    const r = await fetch('/api/chat', { cache: 'no-store' }).catch(() => null);
    if (r?.ok) setSt(await r.json());
  }, []);
  useEffect(() => { if (!open) return; const t = setInterval(read, 8000); return () => clearInterval(t); }, [open, read]);
  // opened: the message box has the focus; closed (the button or Escape): the button that opened it
  const box = useRef<HTMLElement>(null), opener = useRef<HTMLButtonElement>(null), was = useRef(false);
  useEffect(() => { if (open) box.current?.querySelector<HTMLElement>('textarea, a, button')?.focus({ preventScroll: true }); else if (was.current) opener.current?.focus(); was.current = open; }, [open]);
  useEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [st.messages.length]);
  if (HIDE.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  const first = st.messages.length === 0;
  const last = st.messages.at(-1), auto = last?.author === 'system';
  const askWho = !st.known && (first || (auto && !st.email));   // still asked after a quick answer, so a person can write back
  async function send(body: string) {
    if (!body.trim()) { setError('Type your message.'); return; }
    setSending(true); setError(null);
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ body, name, email, page: path }) }).catch(() => null);
    setSending(false);
    if (!r) { setError('We could not reach the site. Check your connection; your message is still here.'); return; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? 'Your message could not be sent. Please try again.'); return; }
    setSt(j); if (body === text) setText('');
  }
  return (
    <div className="web-only">
      <div data-ak-float="br" data-ak-slot="1" hidden={open}>
      {/* the chat speaks first: it stands above its button */}
      <ChatNudge name="BOOOK" path={path} lines={chatLines(path)} off={open || st.messages.length > 0} onChat={(line) => { setSaid(line); setOpen(true); void read(); }} />
      <button ref={opener} type="button" onClick={() => { setOpen(true); void read(); }} className="bg-[#0A0A0A] text-white px-4 min-h-11 text-sm font-semibold shadow-lg border-b-2 border-[#C9A84C]" aria-haspopup="dialog" aria-label="Questions? Chat with us"><span className="hidden sm:inline">Questions? Chat with us</span><span className="sm:hidden">Chat</span></button></div>
      {open && (
        <section ref={box} role="dialog" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } }} data-ak-panel="" aria-label="Chat with BOOOK" className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-[9999] bg-white border border-[#0A0A0A] shadow-2xl flex flex-col max-h-[80dvh]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <header className="flex items-center justify-between bg-[#0A0A0A] text-white px-4 py-3">
            <h2 className="font-semibold text-sm">Chat with BOOOK</h2>
            <button type="button" onClick={() => setOpen(false)} className="min-h-11 px-2 -mr-2 text-sm underline">Close</button>
          </header>
          {!st.on ? <p className="p-4 text-sm">Chat is closed right now. Please use the <a href="/contact" className="underline">contact form</a> and we reply by email.</p> : (<>
            <ol ref={list} className="flex-1 overflow-y-auto p-4 space-y-3 text-sm" aria-live="polite">
              {first && said && <li><span className="inline-block max-w-[85%] px-3 py-2 bg-[#0A0A0A] text-white">{said}</span></li>}
              {first && <li className="text-gray-700">Ask about a place, dates, prices or anything else. Common questions get an answer at once; a person on our team answers the rest here.</li>}
              {st.messages.map((m) => <li key={m.id} className={m.author === 'guest' ? 'text-right' : ''}>
                <span className={`inline-block max-w-[85%] px-3 py-2 whitespace-pre-line text-left ${m.author === 'guest' ? 'bg-[#F5F3F0]' : 'bg-[#0A0A0A] text-white'}`}>{m.body}</span>
                {m.author === 'system' && !(m === last && st.status === 'waiting') && <span className="block text-xs text-gray-600 mt-1">Quick answer</span>}
                {m.author === 'staff' && m.by && <span className="block text-xs text-gray-600 mt-1">{m.by}</span>}</li>)}
              {st.status === 'waiting' && <li className="text-xs text-gray-600">Sent. A person on our team answers here. {replyPromise ? `${replyPromise}. ` : ''}{st.known || st.email || email ? 'You also get the answer by email.' : ''}</li>}
              {st.status === 'closed' && <li className="text-xs text-gray-600">This chat is closed. Write again to start a new one.</li>}
            </ol>
            {(first || auto) && st.status !== 'closed' && <div className="flex gap-2 overflow-x-auto px-3 pb-2 shrink-0" role="group" aria-label="Common questions">
              {(auto ? [ASK_PERSON, ...QUICK] : QUICK).map((q) => <button key={q} type="button" disabled={sending} title={sending ? 'One moment: this is still working.' : undefined} onClick={() => void send(q)} className="shrink-0 min-h-11 px-3 border border-[#0A0A0A] bg-white text-sm">{q === ASK_PERSON ? 'Talk to a person' : q}</button>)}</div>}
            <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="border-t border-gray-200 p-3 grid gap-2">
              {askWho && <div className="grid grid-cols-2 gap-2">
                <label className="text-xs">Your name (optional)<input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" className="block w-full border border-gray-300 p-2 mt-1 text-sm" /></label>
                <label className="text-xs">Email for the answer (optional)<input id="chat-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="email" className="block w-full border border-gray-300 p-2 mt-1 text-sm" /></label>
              </div>}
              {askWho && <AppleRelayNote inputId="chat-email" className="text-xs text-gray-600" />}
              <label className="text-xs">Your message<textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={2000} className="block w-full border border-gray-300 p-2 mt-1 text-sm" /></label>
              {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
              <button disabled={sending} title={sending ? 'One moment: this is still working.' : undefined} className="bg-[#C9A84C] text-[#0A0A0A] font-bold min-h-11 text-sm">{sending ? 'Sending' : 'Send'}</button>
            </form></>)}
        </section>)}
    </div>
  );
}
