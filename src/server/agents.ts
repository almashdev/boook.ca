import 'server-only';
import { DbRefusal, rpc } from '@/lib/db/repo';
import type { AgentOverview, deskAction } from '@almash/kit/agents';
import { makeAgentStep, makeHeldMail } from './agent-step';
import { after } from './mobile/staff/after';
import type { Staff } from './session';

/** One step of the runner. The follow-up of a confirmed tool (the email to the guest) is the same as for a person's button. */
export const agentStep = makeAgentStep((hash, op, args) => rpc('agent_op', { p_key_hash: hash, p_op: op, p_args: args }), after);
/** The email of a fixed text an agent's visitor gets when a person has to answer. */
export const heldMail = makeHeldMail(after);

export const agentOverview = (staff: string) => rpc<AgentOverview>('agent_overview', { p_staff: staff });

type DeskAction = NonNullable<ReturnType<typeof deskAction>>;
/** Ask, cancel, switch, note or run again. The database says who may; switching an agent also needs the second step. */
export async function agentDesk(staff: Pick<Staff, 'id' | 'aal'>, a: DeskAction): Promise<void> {
  if (staff.aal !== 'aal2' && a.action !== 'ask' && a.action !== 'cancel') throw new DbRefusal('Confirm your second step to continue.', '42501');
  await rpc('agent_desk_do', { p_staff: staff.id, p_action: a.action, p: a.p });
}
