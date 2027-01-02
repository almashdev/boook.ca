/** Who writes in the chat: a signed-in guest as themselves, whatever the box says; a visitor as they typed it. The staff desk shows this name. */
export const chatPerson = (typed: { name: string; email: string }, me: { name: string | null; email: string } | null): { name: string; email: string } => (me ? { name: me.name ?? '', email: me.email } : typed);
