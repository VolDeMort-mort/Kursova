import type { FeatureLike } from 'ol/Feature';
import type { Coordinate } from 'ol/coordinate';
import LineString from 'ol/geom/LineString';
import Point from 'ol/geom/Point';
import { fromLonLat } from 'ol/proj';
import CircleStyle from 'ol/style/Circle';
import Fill from 'ol/style/Fill';
import RegularShape from 'ol/style/RegularShape';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import Text from 'ol/style/Text';
import { AFFILIATION_STYLE, COLORS, FONTS, KIND_LABEL, TIMING } from '../config';
import type { TrackedObject } from '../store/store';
import { symbolImage } from './symbols';

const objectOf = (feature: FeatureLike) => feature.get('obj') as TrackedObject | undefined;

const clusterStyles = new Map<number, Style>();

export function clusterStyle(feature: FeatureLike): Style {
  const count = feature.get('count') as number;
  let style = clusterStyles.get(count);
  if (!style) {
    style = new Style({
      image: new CircleStyle({
        radius: Math.max(15, 7 + 4 * String(count).length),
        fill: new Fill({ color: COLORS.ink }),
        stroke: new Stroke({ color: '#fff', width: 2 }),
      }),
      text: new Text({
        text: String(count),
        font: `600 12px ${FONTS.mono}`,
        fill: new Fill({ color: '#fff' }),
      }),
    });
    clusterStyles.set(count, style);
  }
  return style;
}

interface ObjectStyleContext {
  inRestrictedZone(coord: Coordinate): boolean;
  ageSec(object: TrackedObject): number;
  showLabels(): boolean;
  showNeutral(): boolean;
}

export function createObjectStyle(ctx: ObjectStyleContext) {
  return (feature: FeatureLike, resolution: number): Style[] | undefined => {
    const o = objectOf(feature);
    const point = feature.getGeometry();
    if (!o || !(point instanceof Point) || (o.aff === 'neutral' && !ctx.showNeutral())) return undefined;

    const coord = point.getCoordinates();
    const { icon, width, height, anchor } = symbolImage(o.aff, o.dim, o.kind);
    const age = ctx.ageSec(o);
    const isNew = age < TIMING.newKeepSec && o.aff !== 'neutral';
    const affiliation = AFFILIATION_STYLE[o.aff];
    const zIndex = affiliation.zIndex + (isNew ? 50 : 0);
    const styles: Style[] = [];

    if (o.aff !== 'neutral' && o.spd_kmh > 0) {
      const latitude = o.lat * Math.PI / 180;
      const heading = o.hdg_deg * Math.PI / 180;
      const projected = (o.spd_kmh / 3.6) * 30 / Math.cos(latitude);
      const length = Math.max(10, Math.min(56, projected / resolution)) * resolution;
      styles.push(new Style({
        geometry: new LineString([coord, [
          coord[0] + Math.sin(heading) * length,
          coord[1] + Math.cos(heading) * length,
        ]]),
        stroke: new Stroke({ color: affiliation.text, width: 1 }),
        zIndex: -1,
      }));
    }

    const radius = Math.max(anchor.x, width - anchor.x, anchor.y, height - anchor.y) + 6;
    if (o.dim === 'air' && (o.aff === 'hostile' || o.aff === 'unknown') && ctx.inRestrictedZone(coord)) {
      styles.push(new Style({
        image: new CircleStyle({ radius, stroke: new Stroke({ color: '#bf3030', width: 2 }) }),
        zIndex,
      }));
    }
    if (isNew) {
      const entering = age < TIMING.newRingSec;
      const progress = age / TIMING.newRingSec;
      const opacity = entering ? 1 : (TIMING.newKeepSec - age) / (TIMING.newKeepSec - TIMING.newRingSec);
      styles.push(new Style({
        image: new CircleStyle({
          radius: radius + 4 + (entering ? Math.max(0, 66 - radius) * (1 - progress) ** 3 : 0),
          stroke: new Stroke({ color: [180, 107, 15, opacity], width: entering ? 2 : 1.5 }),
        }),
        zIndex,
      }));
    }
    styles.push(new Style({ image: icon, zIndex }));

    if (o.aff !== 'neutral' && (ctx.showLabels() || isNew || o.aff === 'hostile')) {
      const title = isNew || o.aff === 'hostile' ? `${o.id} · ${KIND_LABEL[o.kind]}` : o.id;
      styles.push(new Style({
        text: new Text({
          text: isNew ? `${title}\nновий · ${Math.floor(age)} с` : title,
          offsetX: width - anchor.x + 8,
          textAlign: 'left',
          font: `12px ${FONTS.mono}`,
          fill: new Fill({ color: affiliation.text }),
          backgroundFill: new Fill({ color: isNew ? '#fff0cc' : '#fff' }),
          backgroundStroke: new Stroke({ color: isNew ? '#b46b0f' : '#c9cec6', width: 1 }),
          padding: [2, 4, 2, 4],
        }),
        zIndex: zIndex + 1,
      }));
    }
    if (isNew) {
      styles.push(new Style({
        text: new Text({
          text: 'Н',
          offsetX: width - anchor.x,
          offsetY: -anchor.y,
          font: `600 11px ${FONTS.mono}`,
          fill: new Fill({ color: '#fff' }),
          backgroundFill: new Fill({ color: '#94590c' }),
          padding: [1, 3, 1, 3],
        }),
        zIndex: zIndex + 2,
      }));
    }
    return styles;
  };
}

export function trailStyle(feature: FeatureLike): Style[] | undefined {
  const o = objectOf(feature);
  const point = feature.getGeometry();
  if (!o || o.aff === 'neutral' || !o.trail.length || !(point instanceof Point)) return undefined;

  const points = o.trail.map((coord) => fromLonLat(coord));
  return [
    new Style({
      geometry: new LineString([point.getCoordinates(), ...points]),
      stroke: new Stroke({ color: 'rgba(28, 35, 40, 0.45)', width: 1, lineDash: [3, 4] }),
    }),
    ...points.map((coord, index) => new Style({
      geometry: new Point(coord),
      image: new CircleStyle({
        radius: 2,
        fill: new Fill({ color: [28, 35, 40, 0.7 * (1 - index / points.length)] }),
      }),
    })),
  ];
}

export function zoneStyle(feature: FeatureLike): Style[] {
  const restricted = feature.get('kind') === 'restricted';
  const color = restricted ? '#bf3030' : '#245fa3';
  return [
    new Style({
      stroke: new Stroke({ color, width: 1.5, lineDash: [6, 4] }),
      fill: new Fill({ color: restricted ? [191, 48, 48, 0.08] : [36, 95, 163, 0.08] }),
    }),
    new Style({
      geometry: (zone) => {
        const extent = zone.getGeometry()?.getExtent();
        return extent ? new Point([(extent[0] + extent[2]) / 2, extent[3]]) : undefined;
      },
      text: new Text({
        text: feature.get('name'),
        offsetY: -9,
        font: `600 12px ${FONTS.sans}`,
        fill: new Fill({ color }),
        stroke: new Stroke({ color: '#fff', width: 3 }),
      }),
    }),
  ];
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
