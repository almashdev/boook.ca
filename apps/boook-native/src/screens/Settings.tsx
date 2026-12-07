import { AccountScreen } from '../nav/account';

// Kept so App.tsx's tab still works: settings are the account slice's (screens/Account/AccountMore.tsx).
export function Settings({ signedOut }: { signedOut: () => void }) { return <AccountScreen root={{ portal: 'guest', screen: 'more' }} signedOut={signedOut} />; }
