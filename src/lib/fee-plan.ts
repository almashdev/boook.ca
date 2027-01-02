/** How an owner's management fee works (0288). The first one is the percent every owner has. */
export const FEE_PLANS: ReadonlyArray<readonly [string, string]> = [['', 'A percent of each stay'], ['tiers', 'Steps by number of live places'], ['flat', 'A flat amount a month for each live place']];
export const TIERS_HINT = '1: 30, 3: 25, 6: 20';
