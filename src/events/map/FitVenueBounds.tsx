import { useEffect } from "react";
import { useMap } from "react-leaflet";
import { IMAGE_BOUNDS } from "@/events/map/venueTheme";

/** Ajusta el zoom para mostrar todo el predio (mobile-friendly). */
export function FitVenueBounds() {
  const map = useMap();

  useEffect(() => {
    map.fitBounds(IMAGE_BOUNDS, { padding: [24, 24] });
  }, [map]);

  return null;
}
