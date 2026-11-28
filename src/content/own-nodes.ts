/**
 * Class names of the elements we add to the streaming site's DOM. The page
 * watcher ignores changes to them (our own insertions must not trigger a
 * rescan), and cleanup removes them.
 */
export const BADGE_HOST_CLASS = 'wtw-badge-host';
export const DIM_CLASS = 'wtw-dim';
export const CARD_HOST_CLASS = 'wtw-card-host';
export const PANEL_HOST_CLASS = 'wtw-panel-host';

export const OWN_CLASSES = [
  BADGE_HOST_CLASS,
  DIM_CLASS,
  CARD_HOST_CLASS,
  PANEL_HOST_CLASS,
] as const;

export const isOwnNode = (n: Node): boolean =>
  OWN_CLASSES.some((c) => (n as Element).classList?.contains(c) ?? false);
