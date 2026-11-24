import type { FeatureLike } from 'ol/Feature';
import Fill from 'ol/style/Fill';
import RegularShape from 'ol/style/RegularShape';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import Text from 'ol/style/Text';
import { AFFILIATION_STYLE, COLORS, FONTS } from '../config';
import type { TrackedObject } from '../store/store';
import { symbolImage } from './symbols';

const objectOf = (feature: FeatureLike) => feature.get('obj') as TrackedObject | undefined;

/** Обʼєкт на карті: лише його знак APP-6. */
export function objectStyle(feature: FeatureLike): Style | undefined {
  const o = objectOf(feature);
  if (!o) return undefined;
  return new Style({
    image: symbolImage(o.aff, o.dim, o.kind).icon,
    zIndex: AFFILIATION_STYLE[o.aff].zIndex,
  });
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
