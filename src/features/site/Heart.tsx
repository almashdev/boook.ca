'use client';
import { useState } from 'react';
import { Heart as Icon } from 'lucide-react';
import { toggleSaved, useSaved } from './saved';

/** The heart on a card or a place's page: saves it for later (/saved). */
export function Heart({ slug, title, words = false }: { slug: string; title: string; words?: boolean }) {
  const on = useSaved().includes(slug);
  const [note, setNote] = useState('');
  return (
    <>
      <button type="button" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${title}${on ? ' from saved places' : ''}`} title={on ? 'Saved' : 'Save'} data-testid="heart"
        onClick={() => { void toggleSaved(slug).then((e) => setNote(e ?? '')); }}
        className={`inline-flex items-center justify-center gap-2 min-h-11 min-w-11 bg-white text-[#0A0A0A] ${words ? 'border border-[#0A0A0A] px-4 text-sm font-medium' : 'rounded-full shadow-md'}`}>
        <Icon className={`w-5 h-5 ${on ? 'fill-[#C9A84C] stroke-[#7A5F14]' : ''}`} aria-hidden="true" />{words && <span>{on ? 'Saved' : 'Save'}</span>}
      </button>
      {note && <span role="alert" className="block text-sm bg-white text-red-700 p-1">{note}</span>}
    </>
  );
}
