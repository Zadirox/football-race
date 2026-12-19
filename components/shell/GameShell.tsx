'use client';

import type { ReactNode } from 'react';

// Keep the Flight slots under a synchronous function fiber. React DOM bundled
// with Next 15 can replay an already-hydrated host if a direct lazy child
// suspends and resolves before the next render slice. The old renderer then
// tries to claim the host from its own first child. This component adds no DOM,
// delays, state, or suppression and keeps every server Suspense boundary.
function GameShellContents({ children }: { children: ReactNode }) {
  return children;
}

export function GameShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <GameShellContents>{children}</GameShellContents>
    </div>
  );
}
