'use client';
import dynamic from 'next/dynamic';
import '@almash/kit/inbox/inbox.css';

// The kit's inbox and history (0275), drawn in the browser only: they read their rows there anyway.
const Wait = () => <p role="status" className="p-4 text-sm">Loading.</p>;
export const InboxPanel = dynamic(() => import('@almash/kit/inbox/Inbox').then((m) => m.Inbox), { ssr: false, loading: Wait });
export const HistoryPanel = dynamic(() => import('@almash/kit/inbox/History').then((m) => m.History), { ssr: false, loading: Wait });
