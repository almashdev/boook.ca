/** The key a moment is queued under, so it is mailed once. The copy of a chat answer starts with its chat (chat_reply:<chat>:...): the database
 *  finds the copy by it, and what the visitor answers by email comes back to that chat (0277). */
export const mailKey = (code: string, once: string, to: string): string => `${code === 'chat_reply_visitor' ? '' : `${code}:`}${once}:${to.toLowerCase()}`;
