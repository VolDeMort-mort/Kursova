import 'ol/ol.css';
import './styles.css';
import zonesText from '../../shared/zones.geojson?raw';
import { createFeed } from './feed';
import { createRadarMap } from './map/radarMap';
import { createStore } from './store/store';
import { createUi } from './ui';
import { createAnalytics } from './ui/analytics';

const toolbarHost = document.getElementById('toolbar')!;
const mapHost = document.getElementById('map')!;
const overlayHost = document.getElementById('map-overlay')!;

const store = createStore();
const { feed, kind } = createFeed();
feed.onMessage((msg) => store.apply(msg));

const map = createRadarMap(mapHost, store, JSON.parse(zonesText) as object);
const toggleAnalytics = createAnalytics(document.getElementById('analytics')!, store);
createUi({ toolbarHost, overlayHost, map, store, feed, toggleAnalytics });

feed.start();
console.info(`Radar map: feed = ${kind}`);
