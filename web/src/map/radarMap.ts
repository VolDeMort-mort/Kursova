import Feature from 'ol/Feature';
import OlMap from 'ol/Map';
import Overlay from 'ol/Overlay';
import View from 'ol/View';
import Control from 'ol/control/Control';
import ScaleLine from 'ol/control/ScaleLine';
import { defaults as defaultControls } from 'ol/control/defaults';
import GeoJSON from 'ol/format/GeoJSON';
import type { Coordinate } from 'ol/coordinate';
import Point from 'ol/geom/Point';
import { circular } from 'ol/geom/Polygon';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import { fromLonLat, toLonLat, transformExtent } from 'ol/proj';
import OSM from 'ol/source/OSM';
import VectorSource from 'ol/source/Vector';
import { computeScene, type SceneCluster } from '../adaptive/computeScene';
import { KIND_LABEL, MAP, TIMING } from '../config';
import type { Store, TrackedObject } from '../store/store';
import { clusterStyle, createObjectStyle, radarStyle, ringStyle, trailStyle, zoneStyle } from './styles';
import { symbolImage } from './symbols';

type MapLayerName = 'basemap' | 'zones' | 'rings' | 'trails' | 'labels' | 'neutral';
export type { MapLayerName };

export interface RadarMap {
  layers: {
    isVisible(name: MapLayerName): boolean;
    setVisible(name: MapLayerName, visible: boolean): void;
  };
  zoomBy(delta: number): void;
  home(): void;
  focusOn(id: string): boolean;
}

const NORTH_ARROW_SVG =
  '<svg width="22" height="34" viewBox="0 0 22 34" aria-hidden="true">' +
  '<path d="M11 2 L18 20 L11 15 L4 20 Z" fill="#1C2328"/>' +
  '<text x="11" y="32" text-anchor="middle" font-size="11" font-weight="600" ' +
  'font-family="IBM Plex Mono, monospace" fill="#1C2328">N</text></svg>';

/**
 * Карта: підкладка OSM, точка РЛС з кільцями дальності, обʼєкти радара знаками APP-6,
 * стрілка півночі й масштабна лінійка.
 * `zonesGeoJson` містить точку РЛС та зони.
 */
export function createRadarMap(target: HTMLElement, store: Store, zonesGeoJson: object): RadarMap {
  // --- РЛС і кільця дальності -------------------------------------------------------------
  const zoneFeatures = new GeoJSON().readFeatures(zonesGeoJson, {
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857',
  }) as Feature[];
  const polygons = zoneFeatures.filter((f) => ['restricted', 'protected'].includes(f.get('kind')));
  const restrictedZones = polygons.filter((f) => f.get('kind') === 'restricted');
  const zonesLayer = new VectorLayer({
    source: new VectorSource({ features: polygons }),
    style: zoneStyle,
    zIndex: 2,
  });
  const radar = zoneFeatures.find((f) => f.get('kind') === 'radar');
  const radarLonLat = radar
    ? toLonLat((radar.getGeometry() as Point).getCoordinates())
    : [32.2, 49.6];
  const ranges = (radar?.get('ranges_km') as number[] | undefined) ?? [5, 10, 15];

  const ringFeatures: Feature[] = [];
  for (const km of ranges) {
    ringFeatures.push(
      new Feature(circular(radarLonLat, km * 1000, 128).transform('EPSG:4326', 'EPSG:3857')),
    );
    const top = circular(radarLonLat, km * 1000, 4).getCoordinates()[0][0]; // азимут 0 = північ
    ringFeatures.push(new Feature({ geometry: new Point(fromLonLat(top)), label: `${km} км` }));
  }
  const ringsLayer = new VectorLayer({
    source: new VectorSource({ features: ringFeatures }),
    style: ringStyle,
    zIndex: 3,
  });
  const radarLayer = new VectorLayer({
    source: new VectorSource({ features: radar ? [radar] : [] }),
    style: radarStyle,
    zIndex: 20,
  });

  // --- Обʼєкти ----------------------------------------------------------------------------
  const objectsSource = new VectorSource<Feature<Point>>();
  let showLabels = true;
  let showNeutral = true;
  const trailsLayer = new VectorLayer({
    source: objectsSource,
    style: trailStyle,
    zIndex: 9,
    updateWhileAnimating: true,
    updateWhileInteracting: true,
  });
  const objectsLayer = new VectorLayer({
    source: objectsSource,
    style: createObjectStyle({
      ageSec: (object) => store.ageSec(object),
      inRestrictedZone: (coord) => restrictedZones.some((zone) => zone.getGeometry()?.intersectsCoordinate(coord)),
      showLabels: () => showLabels,
      showNeutral: () => showNeutral,
    }),
    zIndex: 10,
    updateWhileAnimating: true,
    updateWhileInteracting: true,
  });
  const basemap = new TileLayer({ source: new OSM(), zIndex: 0 });
  const clusterSource = new VectorSource<Feature<Point>>();
  const clusterLayer = new VectorLayer({ source: clusterSource, style: clusterStyle, zIndex: 21 });
  const toggleableLayers = { basemap, zones: zonesLayer, rings: ringsLayer, trails: trailsLayer };

  // --- Карта ------------------------------------------------------------------------------
  const view = new View({
    center: fromLonLat([32.2, 49.6]),
    zoom: 11,
    minZoom: MAP.minZoom,
    maxZoom: MAP.maxZoom,
  });
  const northEl = Object.assign(document.createElement('div'), {
    className: 'ol-unselectable north-arrow',
    title: 'Північ',
    innerHTML: NORTH_ARROW_SVG,
  });
  const northArrow = new Control({
    element: northEl,
    render: (e) => {
      const rot = e.frameState?.viewState.rotation ?? 0;
      (northEl.firstElementChild as SVGElement).style.transform = `rotate(${rot}rad)`;
    },
  });
  const map = new OlMap({
    target,
    view,
    layers: [basemap, zonesLayer, ringsLayer, trailsLayer, objectsLayer, radarLayer, clusterLayer],
    controls: defaultControls({
      zoom: false,
      rotate: false,
      attributionOptions: { collapsible: true },
    }).extend([new ScaleLine({ units: 'metric' }), northArrow]),
  });

  const home = (duration = 400) =>
    view.fit(transformExtent(MAP.homeExtent, 'EPSG:4326', 'EPSG:3857'), {
      padding: [16, 16, 16, 16],
      duration,
      size: map.getSize() ?? [target.clientWidth, target.clientHeight],
    });
  home(0);

  const focusFrame = document.createElement('div');
  focusFrame.className = 'focus-frame';
  focusFrame.setAttribute('aria-hidden', 'true');
  const focusOverlay = new Overlay({
    className: 'ol-overlay-container focus-frame-overlay',
    element: focusFrame,
    positioning: 'center-center',
    stopEvent: false,
  });
  map.addOverlay(focusOverlay);

  const clusterList = document.createElement('ul');
  clusterList.className = 'cluster-list';
  clusterList.setAttribute('aria-label', 'Об’єкти в групі');
  const clusterOverlay = new Overlay({
    element: clusterList,
    positioning: 'bottom-center',
    offset: [0, -20],
    stopEvent: true,
  });
  map.addOverlay(clusterOverlay);
  let selectedMemberId: string | undefined;
  let shownNames: string[] = [];

  const showCluster = (cluster?: SceneCluster) => {
    if (!cluster) {
      selectedMemberId = undefined;
      clusterOverlay.setPosition(undefined);
      return;
    }
    const names = cluster.members.map((o) => `${o.id} · ${KIND_LABEL[o.kind]}`).sort();
    if (names.length !== shownNames.length || names.some((name, index) => name !== shownNames[index])) {
      clusterList.replaceChildren(...names.map((name) => {
        const item = document.createElement('li');
        item.textContent = name;
        return item;
      }));
      shownNames = names;
    }
    clusterOverlay.setPosition(cluster.center);
    const pixel = map.getPixelFromCoordinate(cluster.center);
    const size = map.getSize();
    if (pixel && size) {
      const gap = 20;
      const above = pixel[1] >= clusterList.offsetHeight + gap || pixel[1] >= size[1] / 2;
      const halfWidth = clusterList.offsetWidth / 2;
      const centeredX = Math.max(halfWidth, Math.min(size[0] - halfWidth, pixel[0]));
      clusterOverlay.setPositioning(above ? 'bottom-center' : 'top-center');
      clusterOverlay.setOffset([centeredX - pixel[0], above ? -gap : gap]);
    }
  };

  map.on('singleclick', ({ pixel }) => {
    const cluster = map.forEachFeatureAtPixel(pixel, (feature) => feature.get('cluster') as SceneCluster,
      { layerFilter: (layer) => layer === clusterLayer });
    if (!cluster || cluster.members.some((member) => member.id === selectedMemberId)) {
      showCluster();
      return;
    }
    selectedMemberId = cluster.members[0].id;
    showCluster(cluster);
  });

  let focusedId: string | undefined;
  let focusTimer: number | undefined;

  const clearFocus = () => {
    window.clearTimeout(focusTimer);
    focusTimer = undefined;
    focusedId = undefined;
    focusOverlay.setPosition(undefined);
  };

  const placeFocusFrame = (object: TrackedObject) => {
    const { width, height, anchor } = symbolImage(object.aff, object.dim, object.kind);
    focusFrame.style.width = `${width + 28}px`;
    focusFrame.style.height = `${height + 28}px`;
    focusOverlay.setOffset([width / 2 - anchor.x, height / 2 - anchor.y]);
    focusOverlay.setPosition(features.get(object.id)?.getGeometry()?.getCoordinates()
      ?? fromLonLat([object.lon, object.lat]));
  };

  // --- Синхронізація зі store -------------------------------------------------------------
  const features = new Map<string, Feature<Point>>();
  const movements = new Map<string, { from: Coordinate; to: Coordinate; elapsed: number }>();
  let frame: number | undefined;
  let previousFrameTime: number | undefined;
  const hasAnimatingObjects = () => !store.isPaused() && store.objects().some(
    (object) => object.aff !== 'neutral' && store.ageSec(object) < TIMING.newRingSec,
  );

  const animate = (now: number) => {
    frame = undefined;
    if (store.isPaused()) return;
    const elapsed = previousFrameTime === undefined ? 0 : now - previousFrameTime;
    previousFrameTime = now;
    for (const [id, movement] of movements) {
      movement.elapsed += elapsed;
      const t = Math.min(1, movement.elapsed / TIMING.trackMoveMs);
      const coord = [
        movement.from[0] + (movement.to[0] - movement.from[0]) * t,
        movement.from[1] + (movement.to[1] - movement.from[1]) * t,
      ];
      features.get(id)?.getGeometry()?.setCoordinates(coord);
      if (id === focusedId) focusOverlay.setPosition(coord);
      if (t === 1) movements.delete(id);
    }
    objectsLayer.changed();
    if (movements.size || hasAnimatingObjects()) frame = requestAnimationFrame(animate);
    else previousFrameTime = undefined;
  };

  const sync = (snapshot = false) => {
    const visible = store.objects().filter((object) => showNeutral || object.aff !== 'neutral');
    const scene = computeScene(visible, view.getZoom() ?? 0, view.getResolution() ?? 1);
    clusterSource.clear(true);
    clusterSource.addFeatures(scene.clusters.map((cluster) =>
      new Feature({ geometry: new Point(cluster.center), count: cluster.members.length, cluster })));
    if (selectedMemberId !== undefined) {
      showCluster(scene.clusters.find(({ members }) => members.some((member) => member.id === selectedMemberId)));
    }
    const seen = new Set<string>();
    for (const o of scene.marks) {
      seen.add(o.id);
      const coord = fromLonLat([o.lon, o.lat]);
      let f = features.get(o.id);
      if (!f) {
        f = new Feature({ geometry: new Point(coord) });
        f.setId(o.id);
        f.set('obj', o, true);
        features.set(o.id, f);
        objectsSource.addFeature(f);
      } else {
        f.set('obj', o, true);
        const point = f.getGeometry()!;
        const from = point.getCoordinates();
        const previousTarget = movements.get(o.id)?.to ?? from;
        if (snapshot || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          point.setCoordinates(coord);
          movements.delete(o.id);
        } else if (coord[0] !== previousTarget[0] || coord[1] !== previousTarget[1]) {
          movements.set(o.id, { from, to: coord, elapsed: 0 });
        }
      }
    }
    for (const [id, f] of features) {
      if (!seen.has(id)) {
        objectsSource.removeFeature(f);
        features.delete(id);
        movements.delete(id);
      }
    }
    objectsLayer.changed();
    trailsLayer.changed();
    if (store.isPaused()) {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      previousFrameTime = undefined;
    } else if (frame === undefined && (movements.size || hasAnimatingObjects())) {
      frame = requestAnimationFrame(animate);
    }
    if (focusedId !== undefined) {
      const object = store.get(focusedId);
      if (object) placeFocusFrame(object);
      else clearFocus();
    }
  };
  store.subscribe(({ snapshot }) => sync(snapshot));
  map.on('moveend', () => sync());

  // --- Публічний API ----------------------------------------------------------------------
  return {
    layers: {
      isVisible(name) {
        if (name === 'labels') return showLabels;
        if (name === 'neutral') return showNeutral;
        return toggleableLayers[name].getVisible();
      },
      setVisible(name, visible) {
        if (name === 'labels') {
          showLabels = visible;
          objectsLayer.changed();
        } else if (name === 'neutral') {
          showNeutral = visible;
          sync();
        } else {
          toggleableLayers[name].setVisible(visible);
        }
      },
    },
    home: () => home(),
    focusOn(id) {
      const object = store.get(id);
      if (!object) return false;

      view.cancelAnimations();
      view.animate({
        center: fromLonLat([object.lon, object.lat]),
        zoom: Math.max(view.getZoom() ?? MAP.focusZoom, MAP.focusZoom),
        duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 0
          : TIMING.focusAnimationMs,
      });
      clearFocus();
      focusedId = id;
      placeFocusFrame(object);
      focusTimer = window.setTimeout(clearFocus, TIMING.focusMs);
      return true;
    },
    zoomBy(delta) {
      const z = (view.getZoom() ?? 0) + delta;
      view.animate({ zoom: Math.min(MAP.maxZoom, Math.max(MAP.minZoom, z)), duration: 250 });
    },
  };
}
