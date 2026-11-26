import type { FeatureLike } from 'ol/Feature';
import { asArray } from 'ol/color';
import CircleStyle from 'ol/style/Circle';
import Fill from 'ol/style/Fill';
import RegularShape from 'ol/style/RegularShape';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import Text from 'ol/style/Text';
import {
  AFFILIATION_STYLE,
  COLORS,
  FONTS,
  KIND_LABEL,
  LABEL,
  NEW_MARK,
  TIMING,
} from '../config';
import type { TrackedObject } from '../store/store';
import { symbolImage, type SymbolImage } from './symbols';

const objectOf = (feature: FeatureLike) => feature.get('obj') as TrackedObject | undefined;

/** Що стиль обʼєкта має знати від карти. */
export interface ObjectStyleContext {
  /** Вік обʼєкта в секундах часу даних (див. store.ageSec). */
  ageSec(o: TrackedObject): number;
  /** true — без анімації звуження кільця (prefers-reduced-motion). */
  reducedMotion(): boolean;
}

/** Колір з прозорістю 0..1 як масив RGBA для стилів OpenLayers. */
function withAlpha(color: string, alpha: number): number[] {
  const [r, g, b] = asArray(color);
  return [r, g, b, alpha];
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

const labelBg = new Fill({ color: COLORS.labelBg });
const labelLine = new Stroke({ color: COLORS.labelLine, width: 1 });
const newLabelBg = new Fill({ color: COLORS.amberBg });
const newLabelLine = new Stroke({ color: COLORS.amber, width: 1 });
const labelFill = Object.fromEntries(
  Object.entries(AFFILIATION_STYLE).map(([aff, s]) => [aff, new Fill({ color: s.text })]),
) as Record<TrackedObject['aff'], Fill>;
const badgeText = new Fill({ color: '#FFFFFF' });
const badgeBg = new Fill({ color: COLORS.amber });

/** Кільце нового обʼєкта: спершу яскраве, що звужується, далі бурштинове, що блякне. */
function newRingStyle(age: number, sym: SymbolImage, zIndex: number, still: boolean): Style {
  const endRadius = Math.max(sym.width, sym.height) / 2 + NEW_MARK.ringPadPx;
  let radius = endRadius;
  let color: number[];
  if (age < TIMING.newRingSec) {
    const t = still ? 1 : easeOutCubic(age / TIMING.newRingSec);
    radius = NEW_MARK.ringStartPx + (endRadius - NEW_MARK.ringStartPx) * t;
    color = withAlpha(COLORS.amberBright, 1);
  } else {
    const fade = (age - TIMING.newRingSec) / (TIMING.newKeepSec - TIMING.newRingSec);
    color = withAlpha(COLORS.amber, Math.max(0, 1 - fade));
  }
  return new Style({
    image: new CircleStyle({
      radius,
      stroke: new Stroke({ color, width: NEW_MARK.ringWidthPx }),
    }),
    zIndex,
  });
}

/**
 * Стиль обʼєкта: кільце нового обʼєкта, знак APP-6, підпис і бейдж «Н».
 * Повертає стильову функцію для шару обʼєктів.
 */
export function createObjectStyle(ctx: ObjectStyleContext) {
  return (feature: FeatureLike): Style[] | undefined => {
    const o = objectOf(feature);
    if (!o) return undefined;

    const sym = symbolImage(o.aff, o.dim, o.kind);
    const age = ctx.ageSec(o);
    const isNew = age < TIMING.newKeepSec;
    const zIndex = AFFILIATION_STYLE[o.aff].zIndex + (isNew ? NEW_MARK.zBoost : 0);
    // Відстань від точки привʼязки (центру рамки) до правого й верхнього країв знака.
    const right = sym.width - sym.anchor.x;
    const top = sym.anchor.y;

    const styles: Style[] = [];
    if (isNew) styles.push(newRingStyle(age, sym, zIndex, ctx.reducedMotion()));
    styles.push(new Style({ image: sym.icon, zIndex }));

    if (o.aff !== 'neutral') {
      const withKind = isNew || o.aff === 'hostile';
      let text = withKind ? `${o.id} · ${KIND_LABEL[o.kind]}` : o.id;
      if (isNew) text += `\nновий · ${Math.floor(age)} с`;
      styles.push(
        new Style({
          text: new Text({
            text,
            font: `${LABEL.fontPx}px ${FONTS.mono}`,
            fill: labelFill[o.aff],
            backgroundFill: isNew ? newLabelBg : labelBg,
            backgroundStroke: isNew ? newLabelLine : labelLine,
            padding: [2, 4, 1, 4],
            textAlign: 'left',
            textBaseline: 'middle',
            offsetX: right + LABEL.gapPx,
          }),
          zIndex,
        }),
      );
    }

    if (isNew) {
      styles.push(
        new Style({
          text: new Text({
            text: 'Н',
            font: `700 10px ${FONTS.mono}`,
            fill: badgeText,
            backgroundFill: badgeBg,
            padding: [1, 3, 0, 3],
            textAlign: 'center',
            textBaseline: 'middle',
            offsetX: right,
            offsetY: -top,
          }),
          zIndex,
        }),
      );
    }
    return styles;
  };
}

/** Кільця дальності та їхні підписи «N км». */
export function ringStyle(feature: FeatureLike): Style {
  const label = feature.get('label') as string | undefined;
  if (label) {
    return new Style({
      text: new Text({
        text: label,
        font: `11px ${FONTS.mono}`,
        fill: new Fill({ color: '#5B646B' }),
        textAlign: 'left',
        offsetX: 4,
        offsetY: -7,
      }),
    });
  }
  return new Style({ stroke: new Stroke({ color: COLORS.ring, width: 1, lineDash: [2, 5] }) });
}

export const radarStyle = new Style({
  image: new RegularShape({
    points: 3,
    radius: 9,
    fill: new Fill({ color: COLORS.ink }),
    stroke: new Stroke({ color: '#FFFFFF', width: 1.5 }),
  }),
  text: new Text({
    text: 'РЛС',
    font: `600 11px ${FONTS.mono}`,
    fill: new Fill({ color: COLORS.ink }),
    backgroundFill: new Fill({ color: 'rgba(255,255,255,0.8)' }),
    padding: [1, 3, 0, 3],
    textAlign: 'left',
    offsetX: 12,
    offsetY: 2,
  }),
  zIndex: 100,
});
