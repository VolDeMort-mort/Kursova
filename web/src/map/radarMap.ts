import Feature from 'ol/Feature';
import OlMap from 'ol/Map';
import View from 'ol/View';
import Control from 'ol/control/Control';
import ScaleLine from 'ol/control/ScaleLine';
import { defaults as defaultControls } from 'ol/control/defaults';
import GeoJSON from 'ol/format/GeoJSON';
import Point from 'ol/geom/Point';
import { circular } from 'ol/geom/Polygon';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import { fromLonLat, toLonLat, transformExtent } from 'ol/proj';
import OSM from 'ol/source/OSM';
import VectorSource from 'ol/source/Vector';
import { computeScene, type SceneView } from '../adaptive/computeScene';
import { MAP } from '../config';
import type { Store } from '../store/store';
import { objectStyle, radarStyle, ringStyle } from './styles';

export interface RadarMap {
  zoomBy(delta: number): void;
  home(): void;
}

const NORTH_ARROW_SVG =
  '<svg width="22" height="34" viewBox="0 0 22 34" aria-hidden="true">' +
  '<path d="M11 2 L18 20 L11 15 L4 20 Z" fill="#1C2328"/>' +
  '<text x="11" y="32" text-anchor="middle" font-size="11" font-weight="600" ' +
  'font-family="IBM Plex Mono, monospace" fill="#1C2328">N</text></svg>';

/**
 * Карта: підкладка OSM, точка РЛС з кільцями дальності, обʼєкти радара знаками APP-6,
 * стрілка півночі й масштабна лінійка.
 * `zonesGeoJson` — це shared/zones.geojson; поки з нього береться лише точка РЛС.
 */
export function createRadarMap(target: HTMLElement, store: Store, zonesGeoJson: object): RadarMap {
  // --- РЛС і кільця дальності -------------------------------------------------------------
  const zoneFeatures = new GeoJSON().readFeatures(zonesGeoJson, {
    dataProjection: 'EPSG:4326',
    featureProjection: 'EPSG:3857',
  }) as Feature[];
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
  const objectsLayer = new VectorLayer({
    source: objectsSource,
    style: objectStyle,
    zIndex: 10,
    updateWhileAnimating: true,
    updateWhileInteracting: true,
  });
  const basemap = new TileLayer({ source: new OSM(), zIndex: 0 });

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
    layers: [basemap, ringsLayer, objectsLayer, radarLayer],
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

  // --- Синхронізація зі store -------------------------------------------------------------
  const features = new Map<string, Feature<Point>>();

  const sceneView = (): SceneView => {
    const size = (map.getSize() ?? [target.clientWidth, target.clientHeight]) as [number, number];
    return {
      zoom: view.getZoom() ?? 0,
      resolution: view.getResolution() ?? 1,
      extent: view.calculateExtent(size) as [number, number, number, number],
      size,
    };
  };

  const sync = () => {
    const scene = computeScene(store.objects(), sceneView());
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
        f.getGeometry()?.setCoordinates(coord);
      }
    }
    for (const [id, f] of features) {
      if (!seen.has(id)) {
        objectsSource.removeFeature(f);
        features.delete(id);
      }
    }
    objectsLayer.changed();
  };
  store.subscribe(sync);
  map.on('moveend', sync);

  // --- Публічний API ----------------------------------------------------------------------
  return {
    home: () => home(),
    zoomBy(delta) {
      const z = (view.getZoom() ?? 0) + delta;
      view.animate({ zoom: Math.min(MAP.maxZoom, Math.max(MAP.minZoom, z)), duration: 250 });
    },
  };
}
