/** The page's fixed HTML: the stage the canvas goes into, the hint and the buttons. */
export interface Ui {
  stage: HTMLElement;
  bar: HTMLElement;
  hint: HTMLElement;
  snapButton: HTMLButtonElement;
  feedButton: HTMLButtonElement;
}

function byId<T extends HTMLElement>(id: string, type: { new (): T; prototype: T }): T {
  const el = document.getElementById(id);
  if (!(el instanceof type)) throw new Error(`index.html is missing #${id}`);
  return el;
}

export function getUi(): Ui {
  return {
    stage: byId('stage', HTMLElement),
    bar: byId('bar', HTMLElement),
    hint: byId('hint', HTMLElement),
    snapButton: byId('snapBtn', HTMLButtonElement),
    feedButton: byId('feedBtn', HTMLButtonElement),
  };
}

/** Replaces the aquarium with a message and hides the controls. */
export function showFallback(ui: Ui, message: string): void {
  const d = document.createElement('div');
  d.className = 'fallback';
  d.textContent = message;
  ui.stage.appendChild(d);
  ui.bar.style.display = 'none';
}

/** The "tap Clawdia…" hint, which fades away after the first interaction. */
export class Hint {
  private readonly el: HTMLElement;
  private gone = false;

  constructor(el: HTMLElement, coarsePointer: boolean) {
    this.el = el;
    el.textContent = coarsePointer
      ? 'Tap Clawdia to make her snap, or tap the water to drop food.'
      : 'Click Clawdia to make her snap, or click the water to drop food.';
  }

  dismiss(): void {
    if (this.gone) return;
    this.gone = true;
    this.el.classList.add('gone');
  }
}
