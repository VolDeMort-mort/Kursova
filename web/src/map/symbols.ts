import ms from 'milsymbol';
import Icon from 'ol/style/Icon';
import { AFFILIATION_STYLE, SIDC_FUNCTION, SIDC_FUNCTION_CIVIL } from '../config';
import type { Affiliation, Dimension, ObjectKind } from '../types';

ms.setStandard('APP6');

/** 15-символьний літерний SIDC, напр. SHAPMF--------- для військового літака противника. */
export function sidcFor(aff: Affiliation, dim: Dimension, kind: ObjectKind): string {
  const civil = aff === 'neutral' && dim === 'air' ? SIDC_FUNCTION_CIVIL[kind] : undefined;
  const fn = (civil ?? SIDC_FUNCTION[dim][kind]).padEnd(6, '-');
  return `S${AFFILIATION_STYLE[aff].sidc}${dim === 'air' ? 'A' : 'G'}P${fn}-----`;
}

export interface SymbolImage {
  icon: Icon;
  dataUrl(): string;
  /** Розмір на екрані в CSS px. */
  width: number;
  height: number;
  /** Точка привʼязки (центр знака) в CSS px від верхнього лівого кута. */
  anchor: { x: number; y: number };
}

const cache = new Map<string, SymbolImage>();

function render(sidc: string, size: number, fill: string, ratio: number) {
  const sym = new ms.Symbol(sidc, {
    size,
    fillColor: fill,
    outlineWidth: 3,
    outlineColor: 'rgba(255,255,255,0.85)',
  });
  return { canvas: sym.asCanvas(ratio), anchor: sym.getAnchor(), size: sym.getSize() };
}

/** Закешована іконка OpenLayers для типу обʼєкта. */
export function symbolImage(aff: Affiliation, dim: Dimension, kind: ObjectKind): SymbolImage {
  const ratio = Math.max(1, Math.round(window.devicePixelRatio || 1));
  const key = `${aff}|${dim}|${kind}|${ratio}`;
  let img = cache.get(key);
  if (!img) {
    const cfg = AFFILIATION_STYLE[aff];
    const r = render(sidcFor(aff, dim, kind), cfg.size, cfg.fill, ratio);
    let dataUrl: string | undefined;
    img = {
      dataUrl: () => dataUrl ??= r.canvas.toDataURL(),
      icon: new Icon({
        img: r.canvas,
        anchor: [r.anchor.x * ratio, r.anchor.y * ratio],
        anchorXUnits: 'pixels',
        anchorYUnits: 'pixels',
        scale: 1 / ratio,
        opacity: cfg.opacity,
      }),
      width: r.size.width,
      height: r.size.height,
      anchor: r.anchor,
    };
    cache.set(key, img);
  }
  return img;
}
