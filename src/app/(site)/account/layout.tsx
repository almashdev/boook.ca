import { StuckHelp } from '@/features/help/StuckHelp';

// The guest's account pages: the "Stuck?" help joins them (never on signing or payment, which live elsewhere).
export default function AccountLayout({ children }: { children: React.ReactNode }) { return <>{children}<StuckHelp /></>; }
