import type { Ui } from './ui';

export interface Commands {
  snap(): void;
  feed(): void;
}

const SNAP_KEYS = new Set([' ', 'p', 's']);
/** Elements that use the keyboard themselves. */
const TYPING_TAGS = new Set(['BUTTON', 'INPUT', 'TEXTAREA']);

/** Connects the buttons and keyboard shortcuts. */
export function bindControls(ui: Ui, { snap, feed }: Commands): void {
  ui.snapButton.addEventListener('click', snap);
  ui.feedButton.addEventListener('click', feed);
  window.addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLElement && TYPING_TAGS.has(e.target.tagName)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return; // leave browser shortcuts such as Save and Print alone
    const key = e.key.toLowerCase();
    if (SNAP_KEYS.has(key)) {
      e.preventDefault();
      snap();
    } else if (key === 'f') {
      feed();
    }
  });
}
