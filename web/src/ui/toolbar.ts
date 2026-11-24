import { el, icon } from './dom';

export type PanelName = 'layers' | 'events' | 'help';

export interface ToolbarHandlers {
  togglePanel(name: PanelName): void;
  toggleLive(): void;
  zoomIn(): void;
  zoomOut(): void;
  home(): void;
}

export interface Toolbar {
  element: HTMLElement;
  setActivePanel(name: PanelName | null): void;
  setLive(paused: boolean, time: string): void;
}

const PANEL_LABELS: [PanelName, string][] = [
  ['layers', 'Шари'],
  ['events', 'Події'],
  ['help', 'Довідка'],
];

/** Єдиний рядок інструментів над картою (дизайн: «Варіант 1»). */
export function createToolbar(h: ToolbarHandlers): Toolbar {
  const panelButtons = new Map<PanelName, HTMLButtonElement>();

  const panelGroup = el('div', { class: 'tool-group', role: 'group', 'aria-label': 'Панелі' });
  for (const [name, label] of PANEL_LABELS) {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'tool-btn',
        'aria-expanded': 'false',
        onclick: () => h.togglePanel(name),
      },
      el('span', {}, label),
    );
    panelButtons.set(name, btn);
    panelGroup.append(btn);
  }

  // Пошук ще не реалізовано: іконка — неактивна заглушка.
  const searchBtn = el(
    'button',
    { type: 'button', class: 'icon-btn', 'aria-label': 'Пошук (у розробці)', title: 'Пошук — у розробці', disabled: true },
    icon('search'),
  );

  // Стан РЛС / годинник: клік — пауза / продовження.
  const liveDot = el('span', { class: 'live-dot', 'aria-hidden': 'true' });
  const liveText = el('span', {}, 'РЛС · --:--:--');
  const liveBtn = el(
    'button',
    { type: 'button', class: 'live-btn', onclick: () => h.toggleLive() },
    liveDot,
    liveText,
  );

  const zoomGroup = el(
    'div',
    { class: 'tool-group', role: 'group', 'aria-label': 'Масштаб' },
    el(
      'button',
      { type: 'button', class: 'icon-btn', 'aria-label': 'Віддалити', onclick: () => h.zoomOut() },
      '−',
    ),
    el(
      'button',
      { type: 'button', class: 'icon-btn', 'aria-label': 'Наблизити', onclick: () => h.zoomIn() },
      '+',
    ),
    el(
      'button',
      {
        type: 'button',
        class: 'icon-btn',
        'aria-label': 'Повернути початковий вигляд',
        title: 'Додому',
        onclick: () => h.home(),
      },
      icon('home'),
    ),
  );

  const element = el(
    'div',
    { class: 'toolbar', role: 'toolbar', 'aria-label': 'Інструменти карти' },
    panelGroup,
    searchBtn,
    el('div', { class: 'spacer' }),
    liveBtn,
    zoomGroup,
  );

  return {
    element,
    setActivePanel(name) {
      for (const [n, btn] of panelButtons) {
        btn.classList.toggle('active', n === name);
        btn.setAttribute('aria-expanded', String(n === name));
      }
    },
    setLive(paused, time) {
      liveBtn.classList.toggle('paused', paused);
      liveText.textContent = `${paused ? 'Пауза' : 'РЛС'} · ${time}`;
      liveBtn.setAttribute(
        'aria-label',
        paused
          ? `Пауза, ${time}. Продовжити оновлення радара`
          : `РЛС, ${time}. Призупинити оновлення`,
      );
    },
  };
}
