import L from "leaflet";
import { Marker } from "react-leaflet";
import type { MapProveedor } from "@/events/map/mapTypes";
import { ignoreGeoman, PM_IGNORE } from "@/events/map/EventMapDrawLayer";
import { fromLatLng, toLatLng, VENUE_H } from "@/events/map/venueTheme";

const PROVEEDOR_COLORS = [
  "#ef4444", "#f59e0b", "#ec4899", "#06b6d4", "#8b5cf6", "#22c55e", "#92400e",
];

function colorForIndex(i: number): string {
  return PROVEEDOR_COLORS[i % PROVEEDOR_COLORS.length];
}

function proveedorIcon(name: string, color: string, draggable: boolean): L.DivIcon {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return L.divIcon({
    className: "venue-icon-wrap",
    html: `
      <div class="venue-stand ${draggable ? "venue-stand--draggable" : ""}" style="--c:${color}">
        <div class="venue-dot">${initial}</div>
        <div class="venue-label">${name}</div>
      </div>
    `,
    iconSize: [88, 64],
    iconAnchor: [44, 32],
  });
}

export function ProveedorMarkers({
  proveedores,
  draggable = false,
  onMove,
  onClick,
}: {
  proveedores: MapProveedor[];
  draggable?: boolean;
  onMove?: (vendorId: string, x: number, y: number) => void;
  onClick?: (proveedor: MapProveedor) => void;
}) {
  const placed = proveedores.filter(
    (p) => p.mapX !== undefined && p.mapY !== undefined,
  );

  return (
    <>
      {placed.map((p, i) => (
        <Marker
          key={p.vendorId}
          {...PM_IGNORE}
          ref={ignoreGeoman}
          position={toLatLng(p.mapX!, p.mapY!)}
          icon={proveedorIcon(p.name, colorForIndex(i), draggable)}
          draggable={draggable}
          eventHandlers={{
            click: () => onClick?.(p),
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              const { x, y } = fromLatLng(ll.lat, ll.lng);
              onMove?.(p.vendorId, x, y);
            },
          }}
        />
      ))}
    </>
  );
}

export { VENUE_H };
