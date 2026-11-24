import type { PanelView } from './panelHost';

/** Панель із заголовком, поки без вмісту. */
const emptyPanel = (title: string): PanelView => ({
  title,
  mount() {},
});

export const layersPanel = () => emptyPanel('Шари');
export const eventsPanel = () => emptyPanel('Події');
export const helpPanel = () => emptyPanel('Довідка');
