// The one email theme: BOOOK's own brand (black, gold, sand, square corners, the wordmark with the gold third O).
// Every email this business sends is built with layout(); nothing is sent unbranded or in another brand.
import { CONTENT_END, CONTENT_START } from '@almash/kit/email';

export const THEME = { name: 'BOOOK', black: '#0A0A0A', gold: '#C9A84C', sand: '#E8E0D4', muted: '#F5F3F0', text: '#0A0A0A', soft: '#5C5C5C',
  font: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif", legal: 'BOOOK, Toronto, Ontario, Canada' } as const;

export const esc = (s: unknown): string => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface Ctx { origin: string; contactEmail: string; replyPromise?: string | null; unsubscribeUrl?: string | null }
/** `stop`: a one-click link that ends this kind of email, for alerts a visitor asked for with no account. */
export interface Block { heading: string; lines: string[]; /** a last line that ends in a link */ link?: { text: string; label: string; href: string }; stop?: { label: string; href: string }; facts?: Array<[string, string]>; button?: { label: string; href: string }; quote?: string | null; why: string }

const wordmark = `<span style="font-weight:800;letter-spacing:6px;font-size:22px;color:#FFFFFF;">BOO<span style="color:${THEME.gold};">O</span>K</span>`;

export function layout(b: Block, c: Ctx): string {
  const facts = b.facts?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0;border-top:1px solid ${THEME.sand};">${b.facts.map(([k, v]) =>
    `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid ${THEME.sand};color:${THEME.soft};font-size:13px;width:40%;">${esc(k)}</td><td style="padding:10px 0;border-bottom:1px solid ${THEME.sand};font-size:14px;font-weight:600;">${/^https?:\/\/\S+$/.test(v) ? `<a href="${esc(v)}" style="color:${THEME.black};">Open</a>` : esc(v)}</td></tr>`).join('')}</table>` : '';
  const quote = b.quote ? `<div style="margin:20px 0;padding:14px 16px;background:${THEME.muted};border-left:3px solid ${THEME.gold};font-size:14px;line-height:1.6;white-space:pre-wrap;">${esc(b.quote)}</div>` : '';
  const button = b.button ? `<p style="margin:28px 0 8px;"><a href="${esc(b.button.href)}" style="display:inline-block;background:${THEME.gold};color:${THEME.black};text-decoration:none;font-weight:700;font-size:14px;letter-spacing:1px;padding:14px 26px;">${esc(b.button.label)}</a></p>` : '';
  const link = b.link ? `<p style="margin:20px 0 0;font-size:14px;line-height:1.6;">${esc(b.link.text)} <a href="${esc(b.link.href)}" style="color:${THEME.black};">${esc(b.link.label)}</a></p>` : '';
  return `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(b.heading)}</title></head>`
    + `<body style="margin:0;background:${THEME.sand};font-family:${THEME.font};color:${THEME.text};">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${THEME.sand};"><tr><td align="center" style="padding:24px 12px;">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;">`
    + `<tr><td style="background:${THEME.black};padding:22px 28px;"><a href="${esc(c.origin)}" style="text-decoration:none;">${wordmark}</a></td></tr>`
    + `<tr><td style="padding:32px 28px 28px;">${CONTENT_START}<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${esc(b.heading)}</h1>`
    + b.lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;">${esc(l)}</p>`).join('') + quote + facts + button + link + `${CONTENT_END}</td></tr>`
    + `<tr><td style="padding:20px 28px;background:${THEME.muted};font-size:12px;line-height:1.6;color:${THEME.soft};">`
    + `<p style="margin:0 0 6px;">${esc(b.why)}</p>`
    + `<p style="margin:0 0 6px;">Questions? Reply to this email or write to <a href="mailto:${esc(c.contactEmail)}" style="color:${THEME.black};">${esc(c.contactEmail)}</a>.</p>`
    + (b.stop ? `<p style="margin:0 0 6px;"><a href="${esc(b.stop.href)}" style="color:${THEME.black};">${esc(b.stop.label)}</a></p>` : '')
    + (c.unsubscribeUrl ? `<p style="margin:0 0 6px;"><a href="${esc(c.unsubscribeUrl)}" style="color:${THEME.black};">Unsubscribe from BOOOK offers</a></p>` : '')
    + `<p style="margin:0;">${esc(THEME.legal)} · <a href="${esc(c.origin)}" style="color:${THEME.black};">${esc(c.origin.replace(/^https?:\/\//, ''))}</a></p>`
    + `</td></tr></table></td></tr></table></body></html>`;
}

export function plain(b: Block, c: Ctx): string {
  return [b.heading, '', ...b.lines, ...(b.quote ? ['', b.quote] : []), ...(b.facts?.length ? ['', ...b.facts.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(b.button ? ['', `${b.button.label}: ${b.button.href}`] : []), ...(b.link ? ['', `${b.link.text} ${b.link.label}: ${b.link.href}`] : []), '', b.why, `Questions? Write to ${c.contactEmail}.`,
    ...(b.stop ? [`${b.stop.label}: ${b.stop.href}`] : []), ...(c.unsubscribeUrl ? [`Unsubscribe from BOOOK offers: ${c.unsubscribeUrl}`] : []), THEME.legal].join('\n');
}
