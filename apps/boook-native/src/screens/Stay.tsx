import { AccountScreen } from '../nav/account';

// Kept so App.tsx's Stay screen still works: one stay is the account slice's (screens/Account/AccountStay.tsx).
export function Stay({ number }: { number: string }) { return <AccountScreen root={{ portal: 'guest', screen: 'stay', number }} />; }
