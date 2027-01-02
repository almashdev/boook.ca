'use server';

import { headers } from 'next/headers';
import { redirect } from './go';
import { CALL_TOKEN } from '@/lib/call-times';
import { bookCall, cancelCall } from '../calls';

// The page behind the link in the email (no sign-in): every call carries the link's own token.
const s = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v.trim() : ''; };
const back = (token: string, r: Awaited<ReturnType<typeof bookCall>>, day = ''): never => redirect(CALL_TOKEN.test(token) ? `/call/${token}${'error' in r ? `?error=${encodeURIComponent(r.error)}${/^\d{4}-\d\d-\d\d$/.test(day) ? `&day=${day}` : ''}` : ''}` : '/');
export async function callBook(f: FormData) { const token = s(f, 'token'); back(token, await bookCall(token, s(f, 'slot'), s(f, 'phone'), await headers()), s(f, 'day')); }
export async function callCancel(f: FormData) { const token = s(f, 'token'); back(token, await cancelCall(token, await headers())); }
