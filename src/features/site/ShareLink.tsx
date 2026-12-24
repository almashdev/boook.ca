'use client';
import { useState } from 'react';
import { Share2 } from 'lucide-react';

/** Share a page of the site: the device's share sheet where there is one, otherwise the link is copied. */
export function ShareLink({ title, path, label = 'Share' }: { title: string; path: string; label?: string }) {
  const [note, setNote] = useState('');
  const share = async () => {
    const url = new URL(path, window.location.origin).href;
    if (navigator.share) { try { await navigator.share({ title, url }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); setNote('Link copied'); } catch { setNote(url); }
    window.setTimeout(() => setNote(''), 6000);
  };
  return <span className="web-only inline-flex flex-wrap items-center gap-2"><button type="button" onClick={share} data-testid="share" className="inline-flex items-center gap-2 min-h-11 px-4 bg-white border border-[#0A0A0A] text-sm font-medium"><Share2 className="w-4 h-4" aria-hidden="true" />{label}</button>
    <span role="status" className="text-sm text-gray-700 break-all">{note}</span></span>;
}
