import { fromLonLat } from 'ol/proj';
import type { TrackedObject } from '../store/store';

export interface SceneCluster {
  center: [number, number];
  members: TrackedObject[];
}

const OVERVIEW_ZOOM = 11;
const CLUSTER_RADIUS_PX = 44;

export function computeScene(objects: TrackedObject[], zoom: number, resolution: number) {
  const clusters: SceneCluster[] = [];
  if (zoom >= OVERVIEW_ZOOM) return { marks: objects, clusters };

  const radius = resolution * CLUSTER_RADIUS_PX;
  const groups: { origin: number[]; members: TrackedObject[]; x: number; y: number }[] = [];

  for (const object of objects) {
    const coord = fromLonLat([object.lon, object.lat]);
    const group = groups.find(({ origin }) =>
      Math.hypot(origin[0] - coord[0], origin[1] - coord[1]) <= radius);
    if (group) {
      group.members.push(object);
      group.x += coord[0];
      group.y += coord[1];
    } else {
      groups.push({ origin: coord, members: [object], x: coord[0], y: coord[1] });
    }
  }

  const marks: TrackedObject[] = [];
  for (const { members, x, y } of groups) {
    const count = members.length;
    if (count === 1) marks.push(members[0]);
    else clusters.push({ center: [x / count, y / count], members });
  }
  return { marks, clusters };
}
