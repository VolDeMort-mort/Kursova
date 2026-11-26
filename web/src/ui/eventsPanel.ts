import { AFFILIATION_STYLE, EVENT_KIND, EVENTS_UI, TIMING } from '../config';
import type { RadarMap } from '../map/radarMap';
import type { Store, StoredEvent } from '../store/store';
import type { EventKind } from '../types';
import { el, hhmmss } from './dom';
import type { PanelView } from './panelHost';

type Filter = EventKind | 'all';

const FILTERS: [Filter, string][] = [
  ['all', 'Усі'],
  ['threat', EVENT_KIND.threat.label],
  ['new', EVENT_KIND.new.label],
  ['info', EVENT_KIND.info.label],
];

/** Свіжа подія: отримана клієнтом не раніше ніж TIMING.eventFreshMs тому (реальний час). */
export const isFresh = (e: StoredEvent, now = Date.now()) =>
  now - e.receivedAt < TIMING.eventFreshMs;

/**
 * Панель «Події»: лічильники противника й невідомих у видимій частині карти, останні події
 * та повний журнал з фільтром. Клік по події показує обʼєкт на карті.
 *
 * Список перебудовується лише тоді, коли змінюється те, що в ньому видно (рядок-підпис),
 * інакше щосекундне оновлення забирало б кнопку з-під курсора і клік губився б.
 */
export function eventsPanel(store: Store, map: RadarMap): PanelView {
  // Стан панелі живе в замиканні, тож переживає закриття й повторне відкриття.
  let mode: 'recent' | 'log' = 'recent';
  let filter: Filter = 'all';

  let body: HTMLElement | null = null;
  let hostileEl: HTMLElement;
  let unknownEl: HTMLElement;
  let list: HTMLUListElement;
  let allBtn: HTMLButtonElement | null = null;
  let status: HTMLElement;
  let statusTimer: number | undefined;
  let listSignature = '';

  const setStatus = (text: string) => {
    window.clearTimeout(statusTimer);
    status.textContent = text;
    if (text) statusTimer = window.setTimeout(() => setStatus(''), TIMING.eventsStatusMs);
  };

  const showObject = (e: StoredEvent) => {
    if (!map.focusOn(e.obj)) setStatus(`Обʼєкта ${e.obj} вже немає на карті`);
  };

  const eventRow = (e: StoredEvent, fresh: boolean) => {
    const kind = EVENT_KIND[e.kind];
    return el(
      'li',
      {},
      el(
        'button',
        {
          type: 'button',
          class: fresh ? 'event-row fresh' : 'event-row',
          title: `Показати ${e.obj} на карті`,
          onclick: () => showObject(e),
        },
        el('span', { class: 'event-time' }, hhmmss(e.t)),
        el(
          'span',
          { class: 'event-kind', style: `color:${kind.color};background:${kind.bg}` },
          kind.label,
        ),
        el('span', { class: 'event-text' }, e.text),
      ),
    );
  };

  const counter = (aff: 'hostile' | 'unknown') => {
    const value = el('strong', { style: `color:${AFFILIATION_STYLE[aff].text}` }, '0');
    return {
      value,
      element: el('div', { class: 'events-counter' }, value, AFFILIATION_STYLE[aff].labelPlural),
    };
  };

  /** Будує каркас панелі для поточного режиму. */
  const build = () => {
    if (!body) return;
    const hostile = counter('hostile');
    const unknown = counter('unknown');
    hostileEl = hostile.value;
    unknownEl = unknown.value;
    list = el('ul', { class: mode === 'log' ? 'events-list log' : 'events-list' });
    status = el('p', { class: 'events-status', 'aria-live': 'polite' });
    listSignature = '';
    allBtn = null;

    const parts: (Node | null)[] = [
      el('div', { class: 'events-counters' }, hostile.element, unknown.element),
      el('p', { class: 'events-caption' }, 'у видимій частині карти'),
    ];

    if (mode === 'recent') {
      allBtn = el('button', {
        type: 'button',
        class: 'events-link',
        onclick: () => {
          mode = 'log';
          build();
        },
      });
      parts.push(el('h3', { class: 'events-title' }, 'Останні події'), list, allBtn);
    } else {
      const filters = el('div', { class: 'events-filter', role: 'group', 'aria-label': 'Вид подій' });
      for (const [value, label] of FILTERS) {
        filters.append(
          el(
            'button',
            {
              type: 'button',
              'aria-pressed': String(filter === value),
              onclick: () => {
                filter = value;
                build();
              },
            },
            label,
          ),
        );
      }
      parts.push(
        el(
          'div',
          { class: 'events-log-head' },
          el(
            'button',
            {
              type: 'button',
              class: 'events-link',
              onclick: () => {
                mode = 'recent';
                build();
              },
            },
            '← Останні',
          ),
          filters,
        ),
        list,
      );
    }
    parts.push(status);
    body.replaceChildren(...parts.filter((p): p is Node => p !== null));
    update();
  };

  /** Оновлює лічильники й, якщо треба, список подій. */
  const update = () => {
    // PanelHost викликає update лише для відкритої панелі, тож тут досить перевірити mount.
    if (!body) return;

    const counts = map.visibleCounts();
    hostileEl.textContent = String(counts.hostile);
    unknownEl.textContent = String(counts.unknown);

    const events = store.events();
    if (allBtn) allBtn.textContent = `Усі події (${events.length})`;

    const shown =
      mode === 'recent'
        ? events.slice(0, EVENTS_UI.recentCount)
        : events.filter((e) => filter === 'all' || e.kind === filter);
    const now = Date.now();
    const fresh = shown.map((e) => isFresh(e, now));

    const signature = `${mode}|${filter}|${shown.map((e, i) => (fresh[i] ? `${e.id}*` : e.id)).join(',')}`;
    if (signature === listSignature) return;
    listSignature = signature;

    const scrollTop = list.scrollTop;
    if (shown.length === 0) {
      list.replaceChildren(
        el(
          'li',
          { class: 'events-empty' },
          events.length === 0 ? 'Подій ще немає' : 'Немає подій цього виду',
        ),
      );
    } else {
      list.replaceChildren(...shown.map((e, i) => eventRow(e, fresh[i])));
    }
    list.scrollTop = scrollTop;
  };

  return {
    title: 'Події',
    mount(panelBody) {
      body = panelBody;
      body.classList.add('events-body');
      body.style.setProperty('--event-fresh-bg', EVENTS_UI.freshBg);
      build();
    },
    update,
  };
}
