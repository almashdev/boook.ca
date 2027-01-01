import { stop } from '@almash/kit/time';
import 'server-only';
import { createHash } from 'node:crypto';
import { dayClock } from '@/lib/clock';
import { dayRange } from '@/lib/dates';
import { dollars } from '@/lib/money';
import { fileStore } from '@/server/files';
import type { Charge } from './types';

// The dispute kit: one PDF with everything about a charge after a stay, the same for the guest and the team (the team
// copy adds the payment facts a card dispute asks for). Every file is listed with its SHA-256 so either side can show a
// copy is unchanged; photos are printed in the kit, PDFs are listed.
type J = Record<string, unknown>;
export interface Kit { charge: Charge; made_at: string; team: boolean; stay: J; team_facts: (J & { payments?: J[] }) | null }
const KIND: Record<string, string> = { timeline: 'Stay timeline', checklist: 'Cleaner checklist', checkin_photo: 'Check-in photo', checkout_photo: 'Check-out photo', document: 'Document', upload: 'Upload', note: 'Note' };
const SOURCE: Record<string, string> = { auto: 'BOOOK records', guest: 'The guest', staff: 'The BOOOK team' };
const t = (v: unknown) => (v === null || v === undefined || v === '' ? 'none' : String(v));
const at = (v: unknown) => (v ? `${dayClock(new Date(String(v)).toISOString())} Toronto time` : 'none');
const $ = (v: unknown) => (v === null || v === undefined ? 'none' : dollars(Number(v), true));

export async function kitPdf(k: Kit): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica); const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const c = k.charge;
  doc.setTitle(`BOOOK dispute kit ${c.number}`); doc.setSubject(`Stay ${t(k.stay.number)}`); doc.setCreator('BOOOK');
  const W = 612, H = 792, M = 48; let page = doc.addPage([W, H]); let y = H - M;
  const clean = (v: string) => v.replace(/[^\x20-\x7E\n]/g, '?');
  const room = (h: number) => { if (y - h < M) { page = doc.addPage([W, H]); y = H - M; } };
  const text = (v: string, o: { size?: number; b?: boolean; grey?: boolean; indent?: number } = {}) => {
    const size = o.size ?? 10; const f = o.b ? bold : font; const max = W - 2 * M - (o.indent ?? 0); const colour = o.grey ? rgb(0.4, 0.4, 0.4) : rgb(0.04, 0.04, 0.04);
    for (const para of clean(v).split('\n')) {
      let line = '';
      for (const word of para.split(' ')) {
        let w = word; while (f.widthOfTextAtSize(w, size) > max) w = w.slice(0, -1);   // a long number never runs past the edge
        const next = line ? `${line} ${w}` : w;
        if (f.widthOfTextAtSize(next, size) > max) { room(size + 4); page.drawText(line, { x: M + (o.indent ?? 0), y, size, font: f, color: colour }); y -= size + 4; line = w; } else line = next;
      }
      room(size + 4); page.drawText(line, { x: M + (o.indent ?? 0), y, size, font: f, color: colour }); y -= size + 4;
    }
  };
  const h2 = (v: string) => { y -= 10; room(30); text(v, { size: 13, b: true }); y -= 2; };
  const fact = (a: string, b: string) => text(`${a}: ${b}`);

  text('BOOOK', { size: 20, b: true });
  text(`Dispute kit: charge ${c.number}`, { size: 16, b: true });
  text(`Stay ${t(k.stay.number)}, ${t(k.stay.listing)}. Made ${at(k.made_at)}${k.team ? ' for the BOOOK team' : ' for the guest'}.`, { grey: true });
  h2('The charge');
  fact('Type', c.kind_label); fact('What it covers', c.help); fact('Amount', $(c.amount_cents)); if (c.units > 1) fact('Units', String(c.units));
  fact('Status', c.status === 'captured' ? 'charged' : c.status); fact('Proposed', at(c.created_at)); fact('Guest may answer until', at(c.answer_by)); fact('Decided', at(c.decided_at));
  fact('Taken from the deposit hold', $(c.collected_cents)); fact('Reason given', c.reason);
  h2('The stay');
  fact('Place', `${t(k.stay.listing)} (${t(k.stay.area)})`); fact('Dates', dayRange(t(k.stay.check_in), t(k.stay.check_out))); fact('Guests booked', t(k.stay.guests)); fact('Stay total', $(k.stay.total_cents));
  fact('Agreement signed', at(k.stay.signed_at)); fact('Paid', at(k.stay.paid_at)); fact('Checked in', at(k.stay.checked_in_at)); fact('Checked out', at(k.stay.checked_out_at)); fact('Guest', t(k.stay.guest));
  if (k.stay.house_rules) { h2('House rules the guest agreed to'); text(t(k.stay.house_rules)); }
  h2('What the guest says'); text(c.answered_at ? `${c.guest_agrees ? 'The guest agrees.' : 'The guest does not agree.'}${c.guest_answer ? ` ${c.guest_answer}` : ''} (${at(c.answered_at)})` : 'No answer was given.');
  h2('The decision'); text(c.decided_at ? `${c.status === 'captured' ? 'Charged' : 'Dropped'} ${stop(at(c.decided_at))}${c.decision_note ? ` ${c.decision_note}` : ''}` : 'Not decided yet.');
  if (c.missing.length) text(`Evidence still missing: ${c.missing.join(', ')}.`, { b: true });
  if (k.team && k.team_facts) {
    h2('Payment facts (team copy)');
    fact('Guest', `${t(k.team_facts.guest_name)}, ${t(k.team_facts.guest_email)}`); fact('Proposed by', t(k.team_facts.proposed_by)); fact('Decided by', t(k.team_facts.decided_by));
    for (const p of k.team_facts.payments ?? []) text(`${t(p.kind)} ${t(p.status)}: ${$(p.amount_cents)} (captured ${$(p.captured_cents)}), ${t(p.intent ?? p.ref)}, ${at(p.at)}`, { indent: 10 });
    if (k.stay.agreement) { h2('The signed stay agreement'); text(t(k.stay.agreement), { size: 8 }); }
  }
  h2(`Evidence (${c.evidence.length})`);
  let i = 0;
  for (const e of c.evidence) {
    i += 1;
    const file = e.key ? await fileStore()?.get(e.key).catch(() => null) : null;
    text(`${i}. ${KIND[e.kind] ?? e.kind}: ${e.label}`, { b: true });
    text(`From ${SOURCE[e.source] ?? e.source}, recorded ${at(e.at)}${e.detail?.taken_at ? `, taken ${at(e.detail.taken_at)}` : ''}`, { grey: true, indent: 10 });
    if (e.kind === 'timeline') for (const [a, b] of Object.entries(e.detail)) if (typeof b !== 'object' || b === null) text(`${a.replace(/_/g, ' ')}: ${/_at$/.test(a) ? at(b) : t(b)}`, { indent: 10 });
    if (e.kind === 'checklist' && Array.isArray(e.detail.lines)) for (const l of e.detail.lines as Array<{ item: string; done: boolean; problem?: boolean; note?: string }>) text(`${l.problem ? 'PROBLEM' : l.done ? 'done' : 'not done'}: ${l.item}${l.note ? `, ${l.note}` : ''}`, { indent: 10 });
    if (e.key) text(file ? `SHA-256 ${createHash('sha256').update(file.body).digest('hex')}` : 'The file could not be read when this kit was made.', { grey: true, size: 8, indent: 10 });
    if (file && (e.content_type === 'image/jpeg' || e.content_type === 'image/png')) {
      try {
        const img = e.content_type === 'image/png' ? await doc.embedPng(file.body) : await doc.embedJpg(file.body);
        const s = Math.min((W - 2 * M) / img.width, 300 / img.height, 1); const w = img.width * s; const h = img.height * s;
        room(h + 8); page.drawImage(img, { x: M, y: y - h, width: w, height: h }); y -= h + 8;
      } catch { text('This photo could not be printed here; open it on the stay page.', { grey: true, indent: 10 }); }
    } else if (e.key) text('A PDF: open it on the stay page.', { grey: true, indent: 10 });
    y -= 4;
  }
  y -= 8; text('This kit lists what BOOOK holds about this charge at the time it was made. Evidence is added, never changed; each file keeps its fingerprint.', { grey: true, size: 8 });
  return doc.save();
}
export const kitHeaders = (number: string) => ({ 'content-type': 'application/pdf', 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'content-disposition': `attachment; filename="boook-dispute-kit-${number.replace(/[^A-Za-z0-9-]/g, '')}.pdf"` });
