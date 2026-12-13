import { KIND_LABEL, TIMING } from '../config';
import type { Feed } from '../feed';
import type { RadarMap } from '../map/radarMap';
import type { Store } from '../store/store';
import { hhmmss } from './dom';
import { isFresh } from './eventsPanel';
import { PanelHost } from './panelHost';
import { eventsPanel, helpPanel, layersPanel } from './panels';
import { createToolbar } from './toolbar';

export interface UiDeps {
  toolbarHost: HTMLElement;
  overlayHost: HTMLElement;
  map: RadarMap;
  store: Store;
  feed: Feed;
}

/** Звʼязує панель інструментів і панелі з картою, store і джерелом даних. */
export function createUi({ toolbarHost, overlayHost, map, store, feed }: UiDeps): void {
  const suggest = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    return store.objects().flatMap((object) => {
      const id = object.id.toLowerCase();
      const kind = KIND_LABEL[object.kind];
      let rank: number;
      if (id === q) rank = 0;
      else if (id.startsWith(q)) rank = 1;
      else if (id.includes(q)) rank = 2;
      else if (kind.toLowerCase().includes(q)) rank = 3;
      else return [];
      return [{ id: object.id, label: `${object.id} · ${kind}`, rank }];
    }).sort((a, b) => a.rank - b.rank || a.id.localeCompare(b.id)).slice(0, 8);
  };

  const toolbar = createToolbar({
    suggest,
    search(query) {
      const [match] = suggest(query);
      return match ? map.focusOn(match.id) : false;
    },
    togglePanel: (name) => panels.toggle(name),
    toggleLive() {
      const pause = !store.isPaused();
      if (pause) feed.pause();
      else feed.resume();
      store.setPaused(pause);
      refresh();
    },
    zoomIn: () => map.zoomBy(1),
    zoomOut: () => map.zoomBy(-1),
    home: () => map.home(),
  });
  toolbarHost.append(toolbar.element);

  const panels = new PanelHost(
    overlayHost,
    { layers: layersPanel(), events: eventsPanel(store, map), help: helpPanel() },
    (name) => toolbar.setActivePanel(name),
  );

  const refresh = () => toolbar.setLive(store.isPaused(), hhmmss(store.lastMessageTime()));
  store.subscribe(refresh);

  // Лічильник свіжих подій на кнопці «Події». Свіжість рахується в реальному часі, тому
  // перераховується щосекунди: лічильник гасне навіть на паузі, коли нових подій немає.
  const refreshEvents = () => {
    const now = Date.now();
    let count = 0;
    let hasThreat = false;
    for (const e of store.events()) {
      if (!isFresh(e, now)) break; // події йдуть від найновішої
      count++;
      if (e.kind === 'threat') hasThreat = true;
    }
    toolbar.setEventsBadge(count, hasThreat);
    panels.update();
  };
  store.subscribe(refreshEvents);
  map.onViewChange(() => panels.update());
  window.setInterval(refreshEvents, TIMING.eventsTickMs);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panels.current()) {
      panels.close();
    }
  });
  refresh();
}
