import { AccountScreen } from '../nav/account';

// Kept so App.tsx's tab still works: the stays list is the account slice's (screens/Account/AccountHome.tsx).
export function Stays({ open }: { open?: (number: string) => void }) { void open; return <AccountScreen root={{ portal: 'guest', screen: 'stays' }} />; }
