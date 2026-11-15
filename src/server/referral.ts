// Referral links (/r/<code>): the partner's code is kept on the visitor's device for the days the setting gives, and
// sent with the next form. Only a known, active code is kept; the database checks it again when the form arrives.
export const REF_COOKIE = '__boook_ref';
export const refCookie = (code: string, days: number) => `${REF_COOKIE}=${code}; Path=/; Max-Age=${Math.round(days * 86_400)}; HttpOnly; Secure; SameSite=Lax`;
