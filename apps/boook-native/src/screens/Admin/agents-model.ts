// What the Agents screen shares with the site (REQ-050): the shapes and words of the kit's agents/model.ts, kept here because the
// app is on an older kit and the kit has no import without the server's part. agents-model.test.ts keeps the words the same.
export interface AgentRole {
  role: string; label: string; enabled: boolean; has_key: boolean; preview_only: boolean; note: string | null; tools: number; waiting: number | null;
  academy: { sections: number; passed: number; trained: boolean }; done_7d: number; handed_back_7d: number; failed_7d: number;
}
export interface AgentItem {
  id: string; number: string; role: string; source: 'inbox' | 'todo' | 'routine' | 'staff'; title: string; status: 'queued' | 'running' | 'done' | 'handed_back' | 'failed' | 'cancelled';
  outcome: string | null; created_at: string; finished_at: string | null; asked_by: string | null;
}
/** What an agent changed, worded by the server. */
export interface AgentChange { id: string; meta: string; what: string; label: string | null; lines: string[]; undo: boolean; end: string | null }
export interface AgentOverview { admin: boolean; roles: AgentRole[]; items: AgentItem[]; changes?: AgentChange[] }
export const STATUS_WORDS: Record<AgentItem['status'], string> = { queued: 'Waiting', running: 'Working', done: 'Done', handed_back: 'Needs a person', failed: 'Failed', cancelled: 'Cancelled' };
export const SOURCE_WORDS: Record<AgentItem['source'], string> = { inbox: 'Someone waited for an answer', todo: 'Open To do', routine: 'Daily check', staff: 'Asked by staff' };
export function agentState(r: Pick<AgentRole, 'enabled' | 'has_key' | 'academy'>): string {
  if (!r.has_key) return 'Off: its key is not made yet';
  if (!r.academy.trained) return r.enabled ? 'Paused: it must pass its academy again' : `Off: ${r.academy.passed} of ${r.academy.sections} academy sections passed`;
  return r.enabled ? 'On' : 'Off: ready to switch on';
}
