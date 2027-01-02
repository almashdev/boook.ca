/** The system's bar on an iPhone when its large title is folded away. */
const BAR = 44;
/** Where the top of a page is. Zero on Android and under a drawn bar. Under the iPhone's own bar it is where the page first stood
 *  (a number below zero); a page that was put back at a kept place first falls back to just under the small bar. */
export const topOf = (first: number | null, safeTop: number, under: boolean): number => (!under ? 0 : first !== null && first < 0 ? first : -(safeTop + BAR));
