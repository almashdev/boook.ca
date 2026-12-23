import { ImageResponse } from 'next/og';
import { ogHandler } from '@almash/kit/seo';
import { BRAND } from '@/lib/site-seo';

export const GET = ogHandler({ ImageResponse, brand: 'BOOOK · boook.ca', style: { background: BRAND.black, foreground: '#FFFFFF', accent: BRAND.gold } });
