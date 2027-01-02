// The versions of the guest agreement (0291), read by the site and the app.
export interface AgreementVersion { version: string; body: string; reviewed: boolean; note: string | null; at: string; by: string | null; signed: number; open: number }
export interface Agreements { now: string; places: string[]; versions: AgreementVersion[] }
export const agreementLine = (v: AgreementVersion, at: string): string => [`from ${at}${v.by ? ` by ${v.by}` : ''}`, `${v.signed} signed`, v.open ? `${v.open} open ${v.open === 1 ? 'offer' : 'offers'}` : '', v.reviewed ? 'read by a lawyer' : 'not read by a lawyer yet', v.note ?? ''].filter(Boolean).join(', ');
