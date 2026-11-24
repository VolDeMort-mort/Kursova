import type { Feed } from '../feed';
import type { RadarMap } from '../map/radarMap';
import type { Store } from '../store/store';
import { hhmmss } from './dom';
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
  const toolbar = createToolbar({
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
    { layers: layersPanel(), events: eventsPanel(), help: helpPanel() },
    (name) => toolbar.setActivePanel(name),
  );

  const refresh = () => toolbar.setLive(store.isPaused(), hhmmss(store.lastMessageTime()));
  store.subscribe(refresh);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && panels.current()) {
      panels.close();
    }
  });
  refresh();
}
