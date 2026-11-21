// A charge after a stay, as the database gives it (app.charge_json) to staff and to the guest.
export interface Evidence { id: string; kind: string; source: 'auto' | 'guest' | 'staff'; label: string; detail: Record<string, unknown>; file_id: string | null; key: string | null; content_type: string | null; at: string }
export interface Charge { id: string; number: string; kind: string; kind_label: string; help: string; unit: 'once' | 'hour' | 'guest_night'; units: number; amount_cents: number | null; reason: string; status: string; created_at: string;
  answer_by: string | null; guest_answer: string | null; guest_agrees: boolean | null; answered_at: string | null; decided_at: string | null; decision_note: string | null; collected_cents: number; claim_id: string | null; evidence: Evidence[]; missing: string[] }
export interface ChargeType { code: string; label: string; help: string; cents: number | null; unit: 'once' | 'hour' | 'guest_night'; evidence: string[] }
export const EVIDENCE: Record<string, string> = { checkin_photo: 'Check-in photos', checkout_photo: 'Check-out photos', checklist: 'Cleaner checklist', timeline: 'Stay timeline', document: 'A document (invoice, notice)', upload: 'A photo or document', note: 'Note' };
export const UNIT: Record<string, string> = { once: '', hour: 'per hour', guest_night: 'per extra guest a night' };
export const isPhoto = (e: Evidence) => !!e.key && (e.content_type === 'image/jpeg' || e.content_type === 'image/png');
