/** The addresses whose email the mail door reads: our desks, and the one guests send e-Transfers to (Settings), which may be another. */
export const mailDesks = (pay: string | null | undefined): string[] => [...new Set([...['hello', 'support', 'billing', 'privacy'].map((d) => `${d}@boook.ca`), ...(pay?.trim() ? [pay.trim().toLowerCase()] : [])])];
