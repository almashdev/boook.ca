/** An error report of the BOOOK phone app (kit native-app report-error.ts), on the beacon that also takes the browsers'. */
export const fromPhoneApp = (b: Record<string, unknown> | null): boolean =>
  b?.k === 'client_error' && typeof b.message === 'string' && /^App \S{1,20} (ios|android): /.test(b.message);
