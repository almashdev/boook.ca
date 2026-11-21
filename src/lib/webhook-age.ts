// A signed notice is believed only while it is fresh: a genuine notice recorded by someone and sent again later is
// refused (security audit, SES bounce webhook). SNS gives each message its own Timestamp, covered by the signature.
export const NOTICE_MAX_AGE_MS = 60 * 60 * 1000;
export function noticeFresh(timestamp: unknown, now = Date.now()): boolean {
  const at = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
  return Number.isFinite(at) && now - at <= NOTICE_MAX_AGE_MS && at - now <= 5 * 60 * 1000;
}
