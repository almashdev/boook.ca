import { withRowFirst } from '@almash/kit/native-app/row-first';
import { handleMobile } from '@/server/mobile';

// The native app's API, version 1. Contract: src/features/mobile/contract.ts. Bearer sessions only, never cookies.
export const dynamic = 'force-dynamic';
type P = { params: Promise<{ path: string[] }> };
export async function GET(req: Request, { params }: P) { return withRowFirst(req, await handleMobile(req, (await params).path), false); }
export async function POST(req: Request, { params }: P) { return handleMobile(req, (await params).path); }
