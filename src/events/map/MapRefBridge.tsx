import { useEffect } from "react";
import type L from "leaflet";
import { useMap, useMapEvents } from "react-leaflet";
import { VENUE_H } from "@/events/map/venueTheme";

/** Click en el mapa para colocar un proveedor seleccionado. */
export function ProveedorPlacementHandler({
  vendorId,
  onPlace,
}: {
  vendorId: string | null;
  onPlace: (vendorId: string, x: number, y: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (!vendorId) return;
      const x = e.latlng.lng;
      const y = VENUE_H - e.latlng.lat;
      if (x < 0 || x > 1000 || y < 0 || y > VENUE_H) return;
      onPlace(vendorId, Math.round(x), Math.round(y));
    },
  });
  return null;
}

/** Expone la instancia del mapa Leaflet al padre. */
export function MapRefBridge({
  mapRef,
}: {
  mapRef: React.MutableRefObject<L.Map | null>;
}) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    return () => {
      mapRef.current = null;
    };
  }, [map, mapRef]);
  return null;
}
