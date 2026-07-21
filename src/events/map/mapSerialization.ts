import L from "leaflet";
import type { MapShape, MapShapeType } from "@/events/map/mapTypes";
import { fromLatLng, toLatLng, VENUE_H } from "@/events/map/venueTheme";

export function applyShapeStyle(layer: L.Layer, shape: MapShape) {
  if (shape.type === "path") {
    (layer as L.Polyline).setStyle({
      color: "#e4d5b0",
      weight: 28,
      opacity: 0.95,
      lineCap: "round",
      lineJoin: "round",
    });
    return;
  }
  (layer as L.Polygon).setStyle({
    color: shape.color,
    fillColor: shape.color,
    fillOpacity: 0.32,
    weight: 2.5,
  });
}

export function createShapeLayer(shape: MapShape): L.Layer {
  const latlngs = shape.points.map((p) => toLatLng(p.x, p.y));

  if (shape.type === "path") {
    return L.polyline(latlngs, {
      color: "#e4d5b0",
      weight: 28,
      opacity: 0.95,
      lineCap: "round",
      lineJoin: "round",
    });
  }

  if (shape.type === "rect" && shape.points.length >= 2) {
    const xs = shape.points.map((p) => p.x);
    const ys = shape.points.map((p) => p.y);
    const bounds: L.LatLngBoundsExpression = [
      toLatLng(Math.min(...xs), Math.max(...ys)),
      toLatLng(Math.max(...xs), Math.min(...ys)),
    ];
    return L.rectangle(bounds, {
      color: shape.color,
      fillColor: shape.color,
      fillOpacity: 0.32,
      weight: 2.5,
    });
  }

  return L.polygon(latlngs, {
    color: shape.color,
    fillColor: shape.color,
    fillOpacity: 0.32,
    weight: 2.5,
  });
}

function inferShapeType(layer: L.Layer): MapShapeType | null {
  if (layer instanceof L.Rectangle) return "rect";
  if (layer instanceof L.Polygon) return "zone";
  if (layer instanceof L.Polyline && !(layer instanceof L.Polygon)) return "path";
  return null;
}

function extractPoints(layer: L.Layer): Array<{ x: number; y: number }> {
  if (layer instanceof L.Rectangle) {
    const bounds = layer.getBounds();
    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();
    const nw = L.latLng(ne.lat, sw.lng);
    const se = L.latLng(sw.lat, ne.lng);
    return [nw, ne, se, sw].map((ll) => fromLatLng(ll.lat, ll.lng));
  }

  const latlngs = (layer as L.Polyline).getLatLngs();
  const flat: L.LatLng[] = [];
  const flatten = (arr: L.LatLng[] | L.LatLng[][] | L.LatLng[][][]) => {
    for (const item of arr) {
      if (item instanceof L.LatLng) flat.push(item);
      else flatten(item as L.LatLng[] | L.LatLng[][]);
    }
  };
  flatten(latlngs as L.LatLng[] | L.LatLng[][] | L.LatLng[][][]);
  return flat.map((ll) => fromLatLng(ll.lat, ll.lng));
}

export function serializeDrawnLayers(map: L.Map): MapShape[] {
  const shapes: MapShape[] = [];

  map.eachLayer((layer) => {
    const pmLayer = layer as L.Layer & {
      pm?: unknown;
      _pmTempLayer?: boolean;
      options?: { pmIgnore?: boolean };
    };
    if (!pmLayer.pm || pmLayer._pmTempLayer || pmLayer.options?.pmIgnore) return;

    const type = inferShapeType(layer);
    if (type === null) return;

    const points = extractPoints(layer);
    if (points.length < 2) return;

    const color =
      type === "path"
        ? "#e4d5b0"
        : ((layer as L.Path).options.color as string | undefined) ?? "#3b82f6";

    shapes.push({
      id: `shape-${L.stamp(layer)}`,
      type,
      color,
      points,
    });
  });

  return shapes;
}

export { VENUE_H };
