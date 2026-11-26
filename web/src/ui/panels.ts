import type { PanelView } from './panelHost';

/** Панель із заголовком, поки без вмісту. */
const emptyPanel = (title: string): PanelView => ({
  title,
  mount() {},
});

export const layersPanel = () => emptyPanel('Шари');
export const helpPanel = () => emptyPanel('Довідка');
export { eventsPanel } from './eventsPanel';
