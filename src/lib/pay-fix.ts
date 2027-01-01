/** A payment a person recorded on an open stay can be taken back or moved; a card payment is refunded instead (the database decides, 0261). */
export const canPutRight = (p: { kind: string; provider: string; status: string }, stay: string): boolean =>
  p.provider === 'manual' && (p.kind === 'stay' || p.kind === 'extra') && p.status === 'succeeded' && ['accepted', 'confirmed', 'checked_in', 'checked_out'].includes(stay);
