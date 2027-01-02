// The words of the staff Today head about To-dos (REQ-159). The staff read gives at most 30 To-dos, most urgent first,
// so a full list is said as "30 or more", never as the count.
export const TODO_CAP = 30;
export function todoWords(priorities: number[], waiting: number): { lead: string; note?: string } {
  const n = priorities.length, urgent = priorities.filter((p) => p === 1).length, capped = n >= TODO_CAP;
  const lead = n ? `${n}${capped ? ' or more' : ''} ${n === 1 ? 'To-do needs' : 'To-dos need'} you, most urgent first.`
    : waiting ? 'No To-dos for you. New requests or leads are waiting below.' : 'All clear. Nothing is waiting on you.';
  // a full list that is all urgent may leave more urgent ones unread too
  const first = urgent ? `${urgent}${urgent >= TODO_CAP ? ' or more' : ''} to do first` : undefined;
  return { lead, note: capped ? (first && urgent < TODO_CAP ? `${TODO_CAP} or more, ${urgent} first` : `${TODO_CAP} or more`) : first };
}
