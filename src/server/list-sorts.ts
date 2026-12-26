import 'server-only';
import { savedSorts, type ListSort, type SavedSorts } from '@almash/kit/list';
import { rpc } from '@/lib/db/repo';

/** The sort this person chose for each list (0212); none when the database does not answer: a list then opens in its own order. */
export const sortsOf = async (staff: string): Promise<SavedSorts> => savedSorts(await rpc('list_sorts', { p_person: staff }).catch(() => null));
export const saveSort = (staff: string, list: string, sort: ListSort): Promise<unknown> => rpc('list_sort_save', { p_person: staff, p_list: list, p_sort: sort });
