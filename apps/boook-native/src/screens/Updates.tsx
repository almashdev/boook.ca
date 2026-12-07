import { AccountScreen } from '../nav/account';

// Kept so App.tsx's tab still works: the updates list is the account slice's (screens/Account/AccountUpdates.tsx).
export function Updates() { return <AccountScreen root={{ portal: 'guest', screen: 'updates' }} />; }
