import { TIMING } from '../config';
import type { StoredEvent } from '../store/store';
import { el, icon } from './dom';

export class ThreatToast {
  private readonly message = el('div', { class: 'threat-toast-message', role: 'alert' });
  private readonly element: HTMLElement;
  private current: StoredEvent | undefined;
  private timer: number | undefined;

  constructor(host: HTMLElement, onShowObject: (id: string) => void) {
    const showButton = el('button', {
      type: 'button',
      onclick: () => {
        if (!this.current) return;
        onShowObject(this.current.obj);
        this.hide();
      },
    }, 'Показати');
    const closeButton = el('button', {
      type: 'button',
      'aria-label': 'Закрити сповіщення про загрозу',
      onclick: () => this.hide(),
    }, icon('close'));
    this.element = el('div', { class: 'threat-toast', hidden: true }, this.message, showButton, closeButton);
    host.append(this.element);
  }

  show(event: StoredEvent): void {
    window.clearTimeout(this.timer);
    this.current = event;
    this.element.hidden = false;
    this.message.replaceChildren(el('strong', {}, 'ЗАГРОЗА'), el('span', {}, event.text));
    this.timer = window.setTimeout(() => this.hide(), TIMING.threatToastMs);
  }

  hide(): void {
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.current = undefined;
    this.element.hidden = true;
    this.message.replaceChildren();
  }
}
