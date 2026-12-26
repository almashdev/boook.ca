import { composeText } from '@almash/kit/comms';

// Texts go out through the Almash hub's gateway (the shared line). This app holds no phone key and sets no caller id:
// it posts a signed request and the hub decides (quiet hours, STOP for marketing, the number's owner).
export interface TextJob { id: string; to: string; body: string; kind: 'transactional' | 'marketing'; signer: string; from_number_id: string; written_at?: string }
export type TextOutcome = { state: 'sent'; hubId: string } | { state: 'held' | 'failed' | 'retry'; error: string };
export interface TextGateway { send(job: TextJob): Promise<TextOutcome> }
export const TEXT_PATH = '/internal/v1/comms/text';
export type HubPost = (path: string, body: unknown) => Promise<unknown>;

/** What the hub is sent: the body signed with the staff member's first name, and the outbox id as the idempotency key. */
export const textPayload = (job: TextJob) => ({ from_number_id: job.from_number_id, to: job.to, body: composeText(job.body, job.signer, job.kind), idempotency_key: job.id, ...(job.written_at ? { written_at: job.written_at } : {}) });

export function hubGateway(post: HubPost): TextGateway {
  return {
    async send(job) {
      try {
        const r = (await post(TEXT_PATH, textPayload(job))) as { id?: string; held?: string; error?: string } | null;
        if (r?.held) return { state: 'held', error: String(r.held).slice(0, 100) };
        if (r?.id) return { state: 'sent', hubId: String(r.id) };
        return { state: 'failed', error: (r?.error ?? 'the hub gave no message id').slice(0, 200) };
      } catch (e) {
        const m = e instanceof Error ? e.message : 'hub unreachable';
        // 409: the hub keeps it back (night, too late, never-text list). The email of the same notice went out, and nothing is wrong with the number
        const code = Number(/^hub answered (\d{3})$/.exec(m)?.[1] ?? 0);
        if (code === 409) return { state: 'held', error: m };
        // another refusal (4xx, not "too many") will not change on a second try; anything else is tried again on the next tick
        return code >= 400 && code < 500 && code !== 429 ? { state: 'failed', error: m } : { state: 'retry', error: m };
      }
    }
  };
}

/** The test adapter: records what would be sent. */
export class FakeTextGateway implements TextGateway {
  readonly sent: Array<ReturnType<typeof textPayload>> = [];
  async send(job: TextJob): Promise<TextOutcome> { this.sent.push(textPayload(job)); return { state: 'sent', hubId: `fake-${job.id}` }; }
}
