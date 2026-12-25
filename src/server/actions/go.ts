import 'server-only';
import { revalidatePath } from 'next/cache';
import { redirect as to } from 'next/navigation';

/** Where a saved form goes. The mark that says it was saved (`?ok=1`) gets a new value each time: a second save to the
 *  same address would show the browser's copy from the first one, so the change would look lost. (Marking the page
 *  changed instead makes the browser load it again a second later, which closes a panel the person has just opened.) */
export function redirect(url: string): never {
  const fresh = url.replace(/([?&](?:ok|asked|sent|reviewed|saved|tipped|signed))=1(?=[&#]|$)/, `$1=${Date.now().toString(36)}`);
  if (fresh === url && url.startsWith('/')) revalidatePath(url.split(/[?#]/)[0]!);
  to(fresh);
}
