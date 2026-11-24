import { el, icon } from './dom';
import type { PanelName } from './toolbar';

export interface PanelView {
  title: string;
  /** Будує вміст у `body` (викликається при кожному відкритті). */
  mount(body: HTMLElement): void;
  /** Оновлює вміст відкритої панелі (при зміні даних чи вигляду карти). */
  update?(): void;
}

/** Показує не більше однієї панелі одночасно, поверх карти в лівому верхньому куті. */
export class PanelHost {
  private currentName: PanelName | null = null;
  private section: HTMLElement | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly panels: Record<PanelName, PanelView>,
    private readonly onChange: (name: PanelName | null) => void,
  ) {}

  current(): PanelName | null {
    return this.currentName;
  }

  toggle(name: PanelName): void {
    if (this.currentName === name) this.close();
    else this.open(name);
  }

  open(name: PanelName): void {
    this.section?.remove();
    const panel = this.panels[name];
    const body = el('div', { class: 'panel-body' });
    this.section = el(
      'section',
      { class: 'panel', 'aria-label': panel.title },
      el(
        'div',
        { class: 'panel-head' },
        el('h2', {}, panel.title),
        el(
          'button',
          {
            type: 'button',
            class: 'icon-btn ghost',
            'aria-label': 'Закрити панель',
            onclick: () => this.close(),
          },
          icon('close'),
        ),
      ),
      body,
    );
    panel.mount(body);
    this.host.append(this.section);
    this.currentName = name;
    this.onChange(name);
  }

  close(): void {
    this.section?.remove();
    this.section = null;
    this.currentName = null;
    this.onChange(null);
  }

  update(): void {
    if (this.currentName) this.panels[this.currentName].update?.();
  }
}
