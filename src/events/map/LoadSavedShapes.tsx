import { useEffect, useRef } from "react";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import { useMap } from "react-leaflet";
import type { MapShape } from "@/events/map/mapTypes";
import { createShapeLayer } from "@/events/map/mapSerialization";

/**
 * Carga formas guardadas en el mapa una vez por señal de carga.
 * Evita duplicar capas en re-renders del editor.
 */
export function LoadSavedShapes({
  shapes,
  loadSignal,
  editable = false,
}: {
  shapes: MapShape[];
  loadSignal: number;
  editable?: boolean;
}) {
  const map = useMap();
  const loadedRef = useRef(-1);

  useEffect(() => {
    if (loadSignal === 0 || loadedRef.current === loadSignal) return;
    loadedRef.current = loadSignal;

    const group = L.featureGroup();
    group.addTo(map);

    for (const shape of shapes) {
      const layer = createShapeLayer(shape);
      group.addLayer(layer);
      if (editable && "pm" in layer && layer.pm) {
        (layer.pm as { enable: (o?: object) => void }).enable({
          allowRemoval: false,
        });
      }
    }

    return () => {
      map.removeLayer(group);
      if (loadedRef.current === loadSignal) {
        loadedRef.current = -1;
      }
    };
  }, [map, shapes, loadSignal, editable]);

  return null;
}
