import { headers } from 'next/headers';
import { createLeadsRoute } from '@almash/kit/leads/server';
import { currentGuest } from '@/server/guest';
import { leadsDeps } from '@/server/leads';
import { currentStaff } from '@/server/session';

// Kit leads (REQ-123): a contact typed into a form, the form sent, and the phone box on the photos.
const route = async () => createLeadsRoute(leadsDeps(await headers(), { account: async () => (await currentGuest())?.id ?? null, staff: async () => !!(await currentStaff()) }));
export async function GET(req: Request): Promise<Response> { return (await route()).GET(req); }
export async function POST(req: Request): Promise<Response> { return (await route()).POST(req); }
