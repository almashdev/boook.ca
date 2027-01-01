import 'server-only';
import { aiChat } from '@almash/kit/ai';
import { runEtransferJudge, type JudgeItem } from '@almash/kit/payments/etransfer-judge';
import { rpc } from '@/lib/db/repo';
import { aiSpend } from './ai-spend';
import { env } from './env';
import { payHow, stayMail, type MailRow } from './stays';

/** The receipt of each e-Transfer recorded from its bank email, once: the same two emails as a payment Finance types in. */
export async function etransferReceipts(): Promise<number> {
  const due = await rpc<Array<MailRow & { receipt: string; payment_id: string; amount: string; confirmed: boolean }>>('bank_receipt_mails');
  for (const r of due) {
    await stayMail('payment_receipt', r, `pay:${r.payment_id}`, { amount: r.amount, how: payHow('etransfer') });
    if (r.confirmed) await stayMail('stay_confirmed', r, `confirmed:${r.booking_id}`);
    await rpc('bank_receipt_mailed', { p_id: r.receipt });
  }
  return due.length;
}

/** e-Transfers the code could not place (REQ-136): the website's AI names a stay, the database checks it, then Finance gets a To do. */
export async function matchEtransfers(): Promise<Record<string, number>> {
  const ai = await runEtransferJudge({
    due: () => rpc<JudgeItem[]>('bank_receipt_ai_due'),
    ask: (c) => aiChat(env, c, { timeoutMs: 30_000, purpose: 'etransfer', spend: aiSpend }),
    said: (p) => rpc<boolean>('bank_receipt_ai_said', { p })
  });
  const t = await rpc<{ recorded: number; asked: number; waiting: number }>('bank_receipt_tick');
  return { ai_asked: ai.asked, ai_recorded: ai.recorded, recorded: t.recorded, to_people: t.asked, mailed: await etransferReceipts() };
}
