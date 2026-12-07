import React, { createContext, useContext } from 'react';

/**
 * The sections sheet used to sit above the page title on a phone, where it read as a second copy
 * of the filters control. A page now hosts it inside its own title block; the shell keeps a copy
 * for pages that do not, and only one of the two is ever displayed.
 */
export const NavSlotCtx = createContext<React.ReactNode>(null);

export function SectionsNavHere() {
  return <>{useContext(NavSlotCtx)}</>;
}

export function SectionsNavFallback() {
  return <span className="rail-sheet-fallback">{useContext(NavSlotCtx)}</span>;
}
