import { AFFILIATION_STYLE, DIM_LABEL, KIND_LABEL } from '../config';
import type { MapLayerName, RadarMap } from '../map/radarMap';
import { symbolImage } from '../map/symbols';
import { AFFILIATIONS, OBJECT_KINDS, type Affiliation, type Dimension, type ObjectKind } from '../types';
import { el } from './dom';
import type { PanelView } from './panelHost';

/** Панель із заголовком, поки без вмісту. */
const emptyPanel = (title: string): PanelView => ({
  title,
  mount() {},
});

const LAYERS: ReadonlyArray<readonly [MapLayerName, string]> = [
  ['basemap', 'Місцевість'],
  ['zones', 'Зони обмежень'],
  ['rings', 'Кільця дальності РЛС'],
  ['trails', 'Сліди руху'],
  ['labels', 'Підписи обʼєктів'],
  ['neutral', 'Нейтральні обʼєкти'],
];

export const layersPanel = (map: RadarMap): PanelView => ({
  title: 'Шари',
  mount(body) {
    for (const [name, label] of LAYERS) {
      const checkbox = el('input', { type: 'checkbox', checked: map.layers.isVisible(name) });
      checkbox.addEventListener('change', () => map.layers.setVisible(name, checkbox.checked));
      body.append(el('label', { class: 'layer-row' }, checkbox, label));
    }
  },
});

export const eventsPanel = () => emptyPanel('Події');

function symbolSample(aff: Affiliation, dim: Dimension, kind: ObjectKind): HTMLImageElement {
  const symbol = symbolImage(aff, dim, kind);
  const image = el('img', { src: symbol.dataUrl(), width: symbol.width, height: symbol.height, alt: '' });
  image.style.opacity = String(AFFILIATION_STYLE[aff].opacity);
  return image;
}

function legendRow(sample: HTMLElement, label: string): HTMLLIElement {
  sample.setAttribute('aria-hidden', 'true');
  return el('li', {}, el('span', { class: 'help-sample' }, sample), label);
}

function legendSection(title: string, rows: HTMLLIElement[]): HTMLElement {
  return el('section', {}, el('h3', {}, title), el('ul', { class: 'help-legend' }, ...rows));
}

function legend(): HTMLElement {
  return el('div', { class: 'help-sections' },
    legendSection('Належність', AFFILIATIONS.map((aff) =>
      legendRow(symbolSample(aff, 'air', 'aircraft'), AFFILIATION_STYLE[aff].labelPlural))),
    legendSection('Рамки', [
      legendRow(symbolSample('friend', 'air', 'unknown'), DIM_LABEL.air),
      legendRow(symbolSample('friend', 'ground', 'unknown'), DIM_LABEL.ground),
    ]),
    legendSection('Типи', OBJECT_KINDS.map((kind) =>
      legendRow(symbolSample('friend', kind === 'vehicle' ? 'ground' : 'air', kind), KIND_LABEL[kind]))),
    legendSection('Позначки', [
      legendRow(el('span', { class: 'help-badge' }, 'Н'), 'Новий обʼєкт'),
      legendRow(el('span', { class: 'help-zone-ring' }), 'У зоні обмеження'),
      legendRow(el('span', { class: 'help-vector' }), 'Вектор руху'),
    ]),
  );
}

const CONTROLS = [
  ['Колесо миші', 'Змінити масштаб'],
  ['Перетягування', 'Перемістити карту'],
  ['Подвійний клік', 'Наблизити карту'],
  ['Будиночок', 'Повернути початковий вигляд карти'],
  ['РЛС · час', 'Призупинити або продовжити відтворення даних'],
  ['Лупа', 'Знайти обʼєкт за номером треку або типом'],
  ['Esc', 'Закрити панель або поле пошуку'],
];

export function helpPanel(): PanelView {
  let activeTab: 'legend' | 'controls' = 'legend';
  return {
    title: 'Довідка',
    mount(body) {
      const content = el('div');
      const tabs = [
        ['legend', 'Умовні знаки'],
        ['controls', 'Керування'],
      ] as const;
      const buttons = tabs.map(([tab, label]) => el('button', {
        type: 'button',
        class: 'tool-btn',
        onclick: () => {
          activeTab = tab;
          render();
        },
      }, label));
      const render = () => {
        buttons.forEach((button, index) => {
          const selected = tabs[index][0] === activeTab;
          button.setAttribute('aria-pressed', String(selected));
          button.classList.toggle('active', selected);
        });
        content.replaceChildren(activeTab === 'legend' ? legend() : el('dl', { class: 'help-controls' },
          ...CONTROLS.flatMap(([action, meaning]) => [el('dt', {}, action), el('dd', {}, meaning)])));
      };
      body.append(el('div', { class: 'help-tabs', role: 'group', 'aria-label': 'Розділи довідки' }, ...buttons), content);
      render();
    },
  };
}
