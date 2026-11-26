import { EVENTS_UI } from '../config';
import { el, icon } from './dom';

export type PanelName = 'layers' | 'events' | 'help';

export interface ToolbarHandlers {
  togglePanel(name: PanelName): void;
  toggleLive(): void;
  zoomIn(): void;
  zoomOut(): void;
  home(): void;
  suggest(query: string): { id: string; label: string }[];
  search(query: string): boolean;
}

export interface Toolbar {
  element: HTMLElement;
  setActivePanel(name: PanelName | null): void;
  setLive(paused: boolean, time: string): void;
  /** Лічильник свіжих подій на кнопці «Події»: 0 ховає його, загроза фарбує в червоне. */
  setEventsBadge(count: number, hasThreat: boolean): void;
}

const PANEL_LABELS: [PanelName, string][] = [
  ['layers', 'Шари'],
  ['events', 'Події'],
  ['help', 'Довідка'],
];

/** Єдиний рядок інструментів над картою (дизайн: «Варіант 1»). */
export function createToolbar(h: ToolbarHandlers): Toolbar {
  const panelButtons = new Map<PanelName, HTMLButtonElement>();
  const eventsBadge = el('span', { class: 'tool-badge', 'aria-hidden': 'true', hidden: true });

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
      name === 'events' && eventsBadge,
    );
    panelButtons.set(name, btn);
    panelGroup.append(btn);
  }

  const searchInput = el('input', {
    type: 'search',
    class: 'track-search-input',
    'aria-label': 'Номер треку або тип обʼєкта',
    placeholder: 'Номер треку або тип',
    autocomplete: 'off',
  });
  const searchResults = el('ul', { class: 'track-search-results', 'aria-label': 'Збіги пошуку', hidden: true });
  const searchStatus = el('span', { class: 'track-search-status', 'aria-live': 'polite' });
  const searchBody = el('div', { id: 'track-search-body', class: 'track-search-body', hidden: true },
    searchInput, searchResults, searchStatus);
  let statusTimer: number | undefined;

  function clearSearchStatus() {
    window.clearTimeout(statusTimer);
    searchStatus.textContent = '';
  }

  function closeSearch() {
    searchBody.hidden = true;
    searchInput.value = '';
    searchResults.replaceChildren();
    searchResults.hidden = true;
    clearSearchStatus();
    searchBtn.setAttribute('aria-expanded', 'false');
    searchBtn.focus();
  }

  function submitSearch(query: string) {
    clearSearchStatus();
    searchResults.hidden = true;
    searchInput.focus();
    if (!h.search(query)) {
      searchStatus.textContent = 'Не знайдено';
      statusTimer = window.setTimeout(clearSearchStatus, 2000);
    }
  }

  searchInput.addEventListener('input', () => {
    clearSearchStatus();
    const suggestions = h.suggest(searchInput.value);
    searchResults.replaceChildren(...suggestions.map(({ id, label }) => el('li', {},
      el('button', { type: 'button', onclick: () => {
        searchInput.value = id;
        submitSearch(id);
      } }, label),
    )));
    searchResults.hidden = suggestions.length === 0;
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      submitSearch(searchInput.value);
    }
  });
  const searchBtn = el(
    'button',
    {
      type: 'button',
      class: 'icon-btn',
      'aria-label': 'Пошук обʼєктів',
      title: 'Пошук обʼєктів',
      'aria-expanded': 'false',
      'aria-controls': searchBody.id,
      onclick: () => {
        if (!searchBody.hidden) {
          closeSearch();
          return;
        }
        searchBody.hidden = false;
        searchBtn.setAttribute('aria-expanded', 'true');
        searchInput.focus();
      },
    },
    icon('search'),
  );
  const searchGroup = el('div', { class: 'track-search' }, searchBtn, searchBody);
  searchGroup.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !searchBody.hidden && !e.isComposing) {
      e.preventDefault();
      e.stopPropagation();
      closeSearch();
    }
  });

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
    searchGroup,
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
    setEventsBadge(count, hasThreat) {
      const btn = panelButtons.get('events');
      eventsBadge.hidden = count === 0;
      eventsBadge.textContent = String(count);
      eventsBadge.style.background = hasThreat ? EVENTS_UI.badgeThreatBg : EVENTS_UI.badgeBg;
      eventsBadge.style.color = hasThreat ? EVENTS_UI.badgeThreatInk : EVENTS_UI.badgeInk;
      if (count === 0) btn?.removeAttribute('aria-label');
      else
        btn?.setAttribute(
          'aria-label',
          `Події: ${count} за останню хвилину${hasThreat ? ', є загроза' : ''}`,
        );
    },
  };
}
