import type { ReactNode } from 'react';

export default function WinterMasterQaLayout({ children }: { children: ReactNode }) {
  return (
    <div
      data-winter-qa="true"
      style={{ height: '100dvh', overflowY: 'auto', overflowX: 'hidden', WebkitOverflowScrolling: 'touch', position: 'relative' }}
    >
      {children}
    </div>
  );
}
