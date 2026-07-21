import { useMemo, type ReactNode } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, ImageOverlay } from "react-leaflet";
import { ignoreGeoman, PM_IGNORE } from "@/events/map/EventMapDrawLayer";
import {
  getThemeByKey,
  IMAGE_BOUNDS,
  themeSvgUrl,
} from "@/events/map/venueTheme";
import { FitVenueBounds } from "@/events/map/FitVenueBounds";
import { VenueMapStyles } from "@/events/map/VenueMapStyles";

interface VenueMapProps {
  themeKey: string;
  className?: string;
  children?: ReactNode;
}

/** Contenedor Leaflet reutilizable con fondo temático del predio. */
export function VenueMap({ themeKey, className = "h-full w-full", children }: VenueMapProps) {
  const theme = getThemeByKey(themeKey);
  const svgUrl = useMemo(() => themeSvgUrl(theme), [theme]);

  return (
    <>
      <VenueMapStyles />
      <MapContainer
        crs={L.CRS.Simple}
        bounds={IMAGE_BOUNDS}
        minZoom={-2}
        maxZoom={3}
        zoomSnap={0.25}
        maxBounds={IMAGE_BOUNDS}
        maxBoundsViscosity={1}
        attributionControl={false}
        className={className}
        style={{ background: "#e2e8f0" }}
      >
        <ImageOverlay
          key={theme.key}
          {...PM_IGNORE}
          ref={ignoreGeoman}
          url={svgUrl}
          bounds={IMAGE_BOUNDS}
        />
        <FitVenueBounds />
        {children}
      </MapContainer>
    </>
  );
}

export { getThemeByKey, THEMES } from "@/events/map/venueTheme";
