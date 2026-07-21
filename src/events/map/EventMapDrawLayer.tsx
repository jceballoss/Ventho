import { useCallback, useEffect, useRef, useState } from "react";
import L from "leaflet";
import "@geoman-io/leaflet-geoman-free";
import "@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css";
import { Marker, useMap, useMapEvents } from "react-leaflet";

import { VENUE_H, toLatLng } from "@/events/map/venueTheme";

export type DrawTool = "none" | "zone" | "path" | "rect" | "erase";

/** Assets colocables en el mapa (POIs del predio + ambientación). */
export type DecorationKind =
  | "tree"
  | "water"
  | "stage"
  | "bathroom"
  | "entrance"
  | "exit"
  | "bar"
  | "firstaid"
  | "cashier"
  | "parking";

export type PlacementTool = "none" | DecorationKind;

export interface Decoration {
  id: string;
  kind: DecorationKind;
  x: number;
  y: number;
}

interface AssetDef {
  kind: DecorationKind;
  label: string;
  emoji: string;
  /** ambient = decoración visual (árbol/lago); el resto son POIs con etiqueta. */
  ambient?: boolean;
}

/** Catálogo de assets para construir el mapa del predio. */
export const ASSET_CATALOG: AssetDef[] = [
  { kind: "stage", label: "Escenario", emoji: "🎤" },
  { kind: "bathroom", label: "Baños", emoji: "🚻" },
  { kind: "entrance", label: "Entrada", emoji: "🚪" },
  { kind: "exit", label: "Salida", emoji: "🏃" },
  { kind: "bar", label: "Barra", emoji: "🍹" },
  { kind: "firstaid", label: "Primeros auxilios", emoji: "⛑️" },
  { kind: "cashier", label: "Tickets", emoji: "🎟️" },
  { kind: "parking", label: "Estacionamiento", emoji: "🅿️" },
  { kind: "tree", label: "Árbol", emoji: "🌳", ambient: true },
  { kind: "water", label: "Lago", emoji: "💧", ambient: true },
];

const ASSET_BY_KIND: Record<DecorationKind, AssetDef> = Object.fromEntries(
  ASSET_CATALOG.map((a) => [a.kind, a]),
) as Record<DecorationKind, AssetDef>;

export const PM_IGNORE = { pmIgnore: true } as const;

export function ignoreGeoman(layer: L.Layer | null | undefined) {
  if (layer) {
    (layer.options as { pmIgnore?: boolean }).pmIgnore = true;
  }
}

export const ZONE_COLORS = [
  { id: "blue", hex: "#3b82f6", label: "Azul" },
  { id: "purple", hex: "#a855f7", label: "Violeta" },
  { id: "green", hex: "#22c55e", label: "Verde" },
  { id: "amber", hex: "#f59e0b", label: "Ambar" },
  { id: "rose", hex: "#f43f5e", label: "Rosa" },
] as const;

function treeIcon(): L.DivIcon {
  return L.divIcon({
    className: "poc-deco-wrap",
    html: `<div class="poc-tree-deco" aria-hidden="true">🌳</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 28],
  });
}

function waterIcon(): L.DivIcon {
  return L.divIcon({
    className: "poc-deco-wrap",
    html: `<div class="poc-water-deco" aria-hidden="true"></div>`,
    iconSize: [72, 44],
    iconAnchor: [36, 22],
  });
}

function poiIcon(kind: DecorationKind): L.DivIcon {
  const def = ASSET_BY_KIND[kind];
  return L.divIcon({
    className: "venue-icon-wrap",
    html: `
      <div class="venue-poi">
        <div class="venue-poi-dot">${def.emoji}</div>
        <div class="venue-poi-label">${def.label}</div>
      </div>
    `,
    iconSize: [80, 60],
    iconAnchor: [40, 30],
  });
}

function decorationIcon(kind: DecorationKind): L.DivIcon {
  if (kind === "tree") return treeIcon();
  if (kind === "water") return waterIcon();
  return poiIcon(kind);
}

function styleLayer(layer: L.Layer, zoneColor: string) {
  if (layer instanceof L.Polygon || layer instanceof L.Rectangle) {
    layer.setStyle({
      color: zoneColor,
      fillColor: zoneColor,
      fillOpacity: 0.32,
      weight: 2.5,
    });
    return;
  }
  if (layer instanceof L.Polyline && !(layer instanceof L.Polygon)) {
    layer.setStyle({
      color: "#e4d5b0",
      weight: 28,
      opacity: 0.95,
      lineCap: "round",
      lineJoin: "round",
    });
  }
}

type PmCapableLayer = L.Layer & {
  _pmTempLayer?: boolean;
  pm?: {
    enableRotate?: () => void;
    disableRotate?: () => void;
  };
};

/** Capas dibujadas con Geoman que soportan rotacion (zonas, rectangulos y caminos). */
function isRotatableDrawnLayer(layer: L.Layer): layer is L.Polyline {
  const pmLayer = layer as PmCapableLayer;
  return (
    layer instanceof L.Polyline &&
    !pmLayer._pmTempLayer &&
    !!pmLayer.pm
  );
}

function setDrawnLayerRotation(map: L.Map, enabled: boolean) {
  map.eachLayer((layer) => {
    if (!isRotatableDrawnLayer(layer)) return;
    const pm = (layer as PmCapableLayer).pm;
    if (!pm) return;
    if (enabled) pm.enableRotate?.();
    else pm.disableRotate?.();
  });
}

interface GeomanSetupProps {
  editMode: boolean;
  activeTool: DrawTool;
  zoneColor: string;
}

/** Inicializa Geoman y aplica estilos a lo dibujado. */
export function GeomanSetup({ editMode, activeTool, zoneColor }: GeomanSetupProps) {
  const map = useMap();
  const zoneColorRef = useRef(zoneColor);
  const moveModeRef = useRef(false);
  zoneColorRef.current = zoneColor;
  moveModeRef.current = editMode && activeTool === "none";

  useEffect(() => {
    const onCreate = (e: { layer: L.Layer }) => {
      styleLayer(e.layer, zoneColorRef.current);
      if (moveModeRef.current && isRotatableDrawnLayer(e.layer)) {
        (e.layer as PmCapableLayer).pm?.enableRotate?.();
      }
    };

    map.on("pm:create", onCreate);
    return () => {
      map.off("pm:create", onCreate);
    };
  }, [map]);

  useEffect(() => {
    if (!editMode) {
      map.pm.disableDraw();
      map.pm.disableGlobalRemovalMode();
      map.pm.disableGlobalDragMode();
      map.pm.disableGlobalEditMode();
      setDrawnLayerRotation(map, false);
      return;
    }

    map.pm.setGlobalOptions({
      snappable: true,
      snapDistance: 15,
      allowSelfIntersection: false,
    });

    map.pm.disableDraw();
    map.pm.disableGlobalRemovalMode();
    map.pm.disableGlobalDragMode();
    map.pm.disableGlobalEditMode();
    setDrawnLayerRotation(map, false);

    if (activeTool === "erase") {
      map.pm.enableGlobalRemovalMode();
      return;
    }

    // Modo Mover: arrastrar formas y rotar desde los puntos de control (Geoman)
    if (activeTool === "none") {
      map.pm.enableGlobalDragMode();
      setDrawnLayerRotation(map, true);
      return () => {
        setDrawnLayerRotation(map, false);
      };
    }

    if (activeTool === "zone") {
      map.pm.enableDraw("Polygon", {
        templineStyle: { color: zoneColor, dashArray: "6 4" },
        hintlineStyle: { color: zoneColor, dashArray: "6 4" },
        pathOptions: {
          color: zoneColor,
          fillColor: zoneColor,
          fillOpacity: 0.32,
          weight: 2.5,
        },
      });
    } else if (activeTool === "rect") {
      map.pm.enableDraw("Rectangle", {
        pathOptions: {
          color: zoneColor,
          fillColor: zoneColor,
          fillOpacity: 0.32,
          weight: 2.5,
        },
      });
    } else if (activeTool === "path") {
      map.pm.enableDraw("Line", {
        pathOptions: {
          color: "#e4d5b0",
          weight: 28,
          opacity: 0.95,
        },
      });
    }
  }, [map, editMode, activeTool, zoneColor]);

  return null;
}

interface PlacementHandlerProps {
  placementTool: PlacementTool;
  editMode: boolean;
  activeTool: DrawTool;
  onPlace: (kind: DecorationKind, x: number, y: number) => void;
}

/** Click en el mapa para colocar assets (POIs, arboles, lagos). */
export function PlacementHandler({
  placementTool,
  editMode,
  activeTool,
  onPlace,
}: PlacementHandlerProps) {
  useMapEvents({
    click(e) {
      if (!editMode || activeTool !== "none" || placementTool === "none") return;
      const x = e.latlng.lng;
      const y = VENUE_H - e.latlng.lat;
      if (x < 0 || x > 1000 || y < 0 || y > VENUE_H) return;
      onPlace(placementTool as DecorationKind, Math.round(x), Math.round(y));
    },
  });
  return null;
}

export function DecorationMarkers({
  decorations,
  canDrag,
  onMove,
  onRemove,
}: {
  decorations: Decoration[];
  canDrag: boolean;
  onMove: (id: string, x: number, y: number) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <>
      {decorations.map((d) => (
        <Marker
          key={d.id}
          {...PM_IGNORE}
          ref={ignoreGeoman}
          position={toLatLng(d.x, d.y)}
          icon={decorationIcon(d.kind)}
          draggable={canDrag}
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              onMove(d.id, Math.round(ll.lng), Math.round(VENUE_H - ll.lat));
            },
            contextmenu: (e) => {
              e.originalEvent.preventDefault();
              if (canDrag) onRemove(d.id);
            },
          }}
        />
      ))}
    </>
  );
}

export function useDecorationState(initial: Decoration[] = []) {
  const [decorations, setDecorations] = useState(initial);

  const addDecoration = useCallback((kind: DecorationKind, x: number, y: number) => {
    setDecorations((prev) => [
      ...prev,
      { id: `deco-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, kind, x, y },
    ]);
  }, []);

  const moveDecoration = useCallback((id: string, x: number, y: number) => {
    setDecorations((prev) =>
      prev.map((d) => (d.id === id ? { ...d, x, y } : d)),
    );
  }, []);

  const removeDecoration = useCallback((id: string) => {
    setDecorations((prev) => prev.filter((d) => d.id !== id));
  }, []);

  const clearDecorations = useCallback(() => setDecorations([]), []);

  return {
    decorations,
    setDecorations,
    addDecoration,
    moveDecoration,
    removeDecoration,
    clearDecorations,
  };
}
