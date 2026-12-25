// The log's own names for a change, in words: the Logs page on the site and in the app say the same.
const ACT: Record<string, string> = { staff_do: 'Changed (staff)', admin_do: 'Changed (Admin)', ops_do: 'Changed (hub)', 'payout.switch': 'Switched payouts', sign_in: 'Signed in', hub_line_set: 'Set the phone line' };
/** What was done, or null when the log's name has no words of its own. */
export const actWords = (action: string): string | null => ACT[action] ?? null;
