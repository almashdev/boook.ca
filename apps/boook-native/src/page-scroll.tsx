import type { ReactNode } from 'react';

// The scroll view of a page. On an iPhone the system's bar must be told which one it is (page-scroll.ios.tsx); Android's bar is drawn above it.
export const PageScroll = ({ children }: { children: ReactNode }): ReactNode => children;
