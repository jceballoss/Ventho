import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.heat";
import { MapContainer, ImageOverlay, Marker, Popup, useMap } from "react-leaflet";
import { Button } from "@/shared/ui/button";
import {
  Eraser,
  Flame,
  MapPin,
  MousePointer2,
  Palette,
  Pencil,
  RotateCcw,
  Route,
  Shapes,
  Shuffle,
  Store,
  Trees,
  Waves,
} from "lucide-react";
import {
  DecorationMarkers,
  GeomanSetup,
  ignoreGeoman,
  PM_IGNORE,
  PlacementHandler,
  useDecorationState,
  ZONE_COLORS,
  type DrawTool,
  type PlacementTool,
} from "@/events/map/EventMapDrawLayer";

// ---------------------------------------------------------------------------
// Coordenadas: usamos CRS.Simple. En Leaflet la posición es [lat, lng] y el
// origen de lat está ABAJO. Para trabajar con coordenadas intuitivas de imagen
// (x → derecha, y → abajo, origen arriba-izquierda) invertimos la Y: lat = H-y.
// ---------------------------------------------------------------------------

const VENUE_W = 1000;
const VENUE_H = 700;

const IMAGE_BOUNDS: L.LatLngBoundsExpression = [
  [0, 0],
  [VENUE_H, VENUE_W],
];

/** Coordenada de imagen (x desde izquierda, y desde arriba) → latlng de Leaflet. */
function toLatLng(x: number, y: number): [number, number] {
  return [VENUE_H - y, x];
}

// ---------------------------------------------------------------------------
// Temas del fondo (demuestra que colores/decoración son customizables)
// ---------------------------------------------------------------------------

interface VenueTheme {
  key: string;
  label: string;
  emoji: string;
  bg: string;
  bgAlt: string;
  water: string;
  path: string;
  pathEdge: string;
  tree: string;
  treeDark: string;
  border: string;
  ink: string;
}

const THEMES: VenueTheme[] = [
  {
    key: "pasto",
    label: "Pasto",
    emoji: "🌿",
    bg: "#c7f0d0",
    bgAlt: "#a7e3b5",
    water: "#7dd3fc",
    path: "#e4d5b0",
    pathEdge: "#c9b687",
    tree: "#22c55e",
    treeDark: "#15803d",
    border: "#4ade80",
    ink: "#14532d",
  },
  {
    key: "arena",
    label: "Festival",
    emoji: "🎪",
    bg: "#fef3c7",
    bgAlt: "#fde68a",
    water: "#7dd3fc",
    path: "#e7cfa3",
    pathEdge: "#cdb079",
    tree: "#65a30d",
    treeDark: "#4d7c0f",
    border: "#fbbf24",
    ink: "#78350f",
  },
  {
    key: "noche",
    label: "Noche",
    emoji: "🌙",
    bg: "#1e293b",
    bgAlt: "#273449",
    water: "#1e40af",
    path: "#475569",
    pathEdge: "#334155",
    tree: "#16a34a",
    treeDark: "#14532d",
    border: "#475569",
    ink: "#e2e8f0",
  },
];

const PATHS = [
  "M 80 660 C 260 560, 240 380, 500 320 S 820 250, 940 110",
  "M 60 230 C 280 250, 420 300, 500 320 S 760 360, 950 440",
];

const TREES: Array<[number, number, number]> = [
  [120, 150, 1.1], [180, 110, 0.9], [250, 160, 1], [60, 420, 1.1],
  [110, 540, 0.95], [40, 300, 0.85], [560, 130, 1], [630, 560, 1.05],
  [720, 600, 0.9], [880, 250, 1.1], [930, 360, 0.95], [820, 140, 1],
  [500, 560, 0.9], [400, 150, 0.85],
];

function treeSvg(x: number, y: number, s: number, t: VenueTheme): string {
  return `<g>
    <ellipse cx="${x}" cy="${y + 12 * s}" rx="${12 * s}" ry="${3.5 * s}" fill="#00000022"/>
    <rect x="${x - 2 * s}" y="${y + 2 * s}" width="${4 * s}" height="${10 * s}" rx="${1.5 * s}" fill="#8b5e34"/>
    <circle cx="${x - 7 * s}" cy="${y + 2 * s}" r="${7 * s}" fill="${t.tree}"/>
    <circle cx="${x + 7 * s}" cy="${y + 2 * s}" r="${7 * s}" fill="${t.tree}"/>
    <circle cx="${x}" cy="${y - 6 * s}" r="${8.5 * s}" fill="${t.tree}"/>
    <circle cx="${x}" cy="${y - 1 * s}" r="${8 * s}" fill="${t.treeDark}"/>
  </g>`;
}

function buildVenueSvg(t: VenueTheme): string {
  const paths = PATHS.map(
    (d) => `
    <path d="${d}" fill="none" stroke="${t.pathEdge}" stroke-width="46" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="${t.path}" stroke-width="38" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="#ffffff" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="16 16"/>`,
  ).join("");

  const trees = TREES.map(([x, y, s]) => treeSvg(x, y, s, t)).join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${VENUE_W}" height="${VENUE_H}" viewBox="0 0 ${VENUE_W} ${VENUE_H}">
  <defs>
    <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
      <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#00000010" stroke-width="1"/>
    </pattern>
  </defs>

  <!-- Cesped / fondo -->
  <rect x="0" y="0" width="${VENUE_W}" height="${VENUE_H}" fill="${t.bg}"/>
  <ellipse cx="780" cy="540" rx="220" ry="150" fill="${t.bgAlt}" opacity="0.7"/>
  <ellipse cx="200" cy="120" rx="180" ry="110" fill="${t.bgAlt}" opacity="0.6"/>
  <rect x="0" y="0" width="${VENUE_W}" height="${VENUE_H}" fill="url(#grid)"/>

  <!-- Lago -->
  <ellipse cx="150" cy="470" rx="90" ry="55" fill="${t.water}" stroke="#ffffff55" stroke-width="3"/>

  <!-- Caminos -->
  ${paths}

  <!-- Arboles -->
  ${trees}

  <!-- Borde del predio -->
  <rect x="8" y="8" width="${VENUE_W - 16}" height="${VENUE_H - 16}" fill="none" stroke="${t.border}" stroke-width="4" rx="14"/>

  <!-- Escenario -->
  <rect x="330" y="28" width="340" height="86" fill="#fde68a" fill-opacity="0.85" stroke="#f59e0b" stroke-width="2.5" rx="10"/>
  <text x="500" y="79" font-family="sans-serif" font-size="26" font-weight="700" fill="#b45309" text-anchor="middle">ESCENARIO</text>

  <!-- Patio de comidas -->
  <rect x="250" y="360" width="320" height="240" fill="#3b82f6" fill-opacity="0.14" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="10 7" rx="12"/>
  <text x="410" y="392" font-family="sans-serif" font-size="19" font-weight="700" fill="#1d4ed8" text-anchor="middle">Patio de comidas</text>

  <!-- Zona VIP -->
  <rect x="640" y="180" width="300" height="190" fill="#a855f7" fill-opacity="0.16" stroke="#9333ea" stroke-width="2.5" stroke-dasharray="10 7" rx="12"/>
  <text x="790" y="212" font-family="sans-serif" font-size="19" font-weight="700" fill="#7e22ce" text-anchor="middle">Zona VIP</text>

  <!-- Banos -->
  <rect x="860" y="470" width="120" height="96" fill="#e0f2fe" fill-opacity="0.9" stroke="#0284c7" stroke-width="2.5" rx="10"/>
  <text x="920" y="524" font-family="sans-serif" font-size="17" font-weight="700" fill="#0369a1" text-anchor="middle">Ba&#241;os</text>

  <!-- Entrada -->
  <rect x="410" y="610" width="180" height="64" fill="#dcfce7" fill-opacity="0.92" stroke="#16a34a" stroke-width="2.5" rx="10"/>
  <text x="500" y="649" font-family="sans-serif" font-size="20" font-weight="700" fill="#15803d" text-anchor="middle">ENTRADA</text>
</svg>`;
}

// ---------------------------------------------------------------------------
// Datos de ejemplo
// ---------------------------------------------------------------------------

type ElementType = "proveedor" | "poi";

interface MapElement {
  id: string;
  type: ElementType;
  label: string;
  emoji: string;
  color: string;
  x: number;
  y: number;
  orders: number;
}

const INITIAL_ELEMENTS: MapElement[] = [
  { id: "p1", type: "proveedor", label: "Pizza Juan", emoji: "🍕", color: "#ef4444", x: 320, y: 430, orders: 12 },
  { id: "p2", type: "proveedor", label: "Birra Co", emoji: "🍺", color: "#f59e0b", x: 470, y: 470, orders: 28 },
  { id: "p3", type: "proveedor", label: "Tacos Lola", emoji: "🌮", color: "#ec4899", x: 380, y: 530, orders: 6 },
  { id: "p4", type: "proveedor", label: "Café del Sur", emoji: "☕", color: "#92400e", x: 520, y: 560, orders: 3 },
  { id: "p5", type: "proveedor", label: "Helados Polo", emoji: "🍦", color: "#06b6d4", x: 790, y: 270, orders: 18 },
  { id: "poi1", type: "poi", label: "Escenario", emoji: "🎤", color: "#b45309", x: 500, y: 72, orders: 0 },
  { id: "poi2", type: "poi", label: "Baños", emoji: "🚻", color: "#0369a1", x: 920, y: 518, orders: 0 },
  { id: "poi3", type: "poi", label: "Entrada", emoji: "🚪", color: "#15803d", x: 500, y: 642, orders: 0 },
];

// ---------------------------------------------------------------------------
// Icono (DivIcon) — HTML rico en el marcador
// ---------------------------------------------------------------------------

function buildIcon(el: MapElement): L.DivIcon {
  const badge =
    el.type === "proveedor" && el.orders > 0
      ? `<span class="poc-badge">${el.orders}</span>`
      : "";
  return L.divIcon({
    className: "poc-icon-wrap",
    html: `
      <div class="poc-stand" style="--c:${el.color}">
        <div class="poc-dot">${el.emoji}</div>
        <div class="poc-label">${el.label}</div>
        ${badge}
      </div>
    `,
    iconSize: [80, 60],
    iconAnchor: [40, 30],
  });
}

// ---------------------------------------------------------------------------
// Capa de mapa de calor (Leaflet.heat)
// ---------------------------------------------------------------------------

function HeatLayer({
  points,
  visible,
}: {
  points: Array<[number, number, number]>;
  visible: boolean;
}) {
  const map = useMap();
  const layerRef = useRef<L.HeatLayer | null>(null);

  useEffect(() => {
    if (!visible) {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
      return;
    }

    if (!layerRef.current) {
      const heat = L.heatLayer(points, {
        radius: 65,
        blur: 45,
        max: 1,
        minOpacity: 0.25,
        gradient: { 0.3: "#2563eb", 0.55: "#22c55e", 0.75: "#eab308", 1: "#ef4444" },
      });
      (heat.options as { pmIgnore?: boolean }).pmIgnore = true;
      layerRef.current = heat.addTo(map);
    } else {
      layerRef.current.setLatLngs(points);
    }
  }, [points, visible, map]);

  useEffect(() => {
    return () => {
      if (layerRef.current) {
        map.removeLayer(layerRef.current);
        layerRef.current = null;
      }
    };
  }, [map]);

  return null;
}

/** Limpia capas dibujadas con Geoman al resetear el POC. */
function ClearDrawnLayers({ signal }: { signal: number }) {
  const map = useMap();

  useEffect(() => {
    if (signal === 0) return;
    map.eachLayer((layer) => {
      const withPm = layer as L.Layer & { pm?: unknown };
      if (
        withPm.pm &&
        (layer instanceof L.Polygon ||
          layer instanceof L.Polyline ||
          layer instanceof L.Rectangle)
      ) {
        map.removeLayer(layer);
      }
    });
  }, [signal, map]);

  return null;
}

// ---------------------------------------------------------------------------
// Página POC
// ---------------------------------------------------------------------------

export function EventMapPocPage() {
  const [elements, setElements] = useState<MapElement[]>(INITIAL_ELEMENTS);
  const [editMode, setEditMode] = useState(true);
  const [showHeat, setShowHeat] = useState(false);
  const [themeIdx, setThemeIdx] = useState(0);
  const [activeTool, setActiveTool] = useState<DrawTool>("none");
  const [placementTool, setPlacementTool] = useState<PlacementTool>("none");
  const [zoneColor, setZoneColor] = useState<string>(ZONE_COLORS[0].hex);
  const [resetSignal, setResetSignal] = useState(0);

  const {
    decorations,
    addDecoration,
    moveDecoration,
    removeDecoration,
    clearDecorations,
  } = useDecorationState();

  const theme = THEMES[themeIdx];
  const svgUrl = useMemo(
    () => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildVenueSvg(theme)),
    [theme],
  );

  const updatePosition = useCallback((id: string, x: number, y: number) => {
    setElements((prev) =>
      prev.map((el) => (el.id === id ? { ...el, x: Math.round(x), y: Math.round(y) } : el)),
    );
  }, []);

  const simulateActivity = useCallback(() => {
    setElements((prev) =>
      prev.map((el) =>
        el.type === "proveedor"
          ? { ...el, orders: Math.floor(Math.random() * 40) }
          : el,
      ),
    );
  }, []);

  const reset = useCallback(() => {
    setElements(INITIAL_ELEMENTS);
    clearDecorations();
    setActiveTool("none");
    setPlacementTool("none");
    setResetSignal((n) => n + 1);
  }, [clearDecorations]);
  const cycleTheme = useCallback(() => setThemeIdx((i) => (i + 1) % THEMES.length), []);

  const selectDrawTool = useCallback((tool: DrawTool) => {
    setPlacementTool("none");
    setActiveTool((prev) => (prev === tool ? "none" : tool));
  }, []);

  const selectPlacement = useCallback((tool: PlacementTool) => {
    setActiveTool("none");
    setPlacementTool((prev) => (prev === tool ? "none" : tool));
  }, []);

  const handleEditModeToggle = useCallback(() => {
    setEditMode((v) => {
      if (v) {
        setActiveTool("none");
        setPlacementTool("none");
      }
      return !v;
    });
  }, []);

  const heatPoints = useMemo<Array<[number, number, number]>>(() => {
    const proveedores = elements.filter((e) => e.type === "proveedor");
    const maxOrders = Math.max(1, ...proveedores.map((e) => e.orders));
    return proveedores
      .filter((e) => e.orders > 0)
      .map((e) => [VENUE_H - e.y, e.x, e.orders / maxOrders]);
  }, [elements]);

  /** Modo Mover: arrastrar stands, decoraciones y capas dibujadas con Geoman. */
  const canMove =
    editMode && activeTool === "none" && placementTool === "none";

  return (
    <div className="relative h-screen w-full bg-slate-100">
      <PocStyles />

      {/* Toolbar flotante */}
      <div className="absolute left-4 top-4 z-1000 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-lg backdrop-blur">
        <span className="px-2 text-sm font-semibold text-slate-700">
          POC Mapa de evento
        </span>
        <Button
          size="sm"
          variant={editMode ? "default" : "outline"}
          onClick={handleEditModeToggle}
        >
          <MapPin className="size-4" />
          {editMode ? "Editando" : "Solo ver"}
        </Button>
        <Button
          size="sm"
          variant={showHeat ? "default" : "outline"}
          onClick={() => setShowHeat((v) => !v)}
        >
          <Flame className="size-4" />
          Mapa de calor
        </Button>
        <Button size="sm" variant="outline" onClick={cycleTheme}>
          <Palette className="size-4" />
          Fondo: {theme.emoji} {theme.label}
        </Button>
        <Button size="sm" variant="outline" onClick={simulateActivity}>
          <Shuffle className="size-4" />
          Simular actividad
        </Button>
        <Button size="sm" variant="ghost" onClick={reset}>
          <RotateCcw className="size-4" />
          Reset
        </Button>
      </div>

      {/* Panel de herramientas de dibujo */}
      {editMode ? (
        <div className="absolute right-4 top-4 z-1000 w-56 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Dibujar fondo
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <ToolBtn
              active={activeTool === "none" && placementTool === "none"}
              onClick={() => {
                setActiveTool("none");
                setPlacementTool("none");
              }}
              label="Mover"
              icon={<MousePointer2 className="size-3.5" />}
            />
            <ToolBtn
              active={activeTool === "zone"}
              onClick={() => selectDrawTool("zone")}
              label="Zona"
              icon={<Shapes className="size-3.5" />}
            />
            <ToolBtn
              active={activeTool === "rect"}
              onClick={() => selectDrawTool("rect")}
              label="Rectangulo"
              icon={<Pencil className="size-3.5" />}
            />
            <ToolBtn
              active={activeTool === "path"}
              onClick={() => selectDrawTool("path")}
              label="Camino"
              icon={<Route className="size-3.5" />}
            />
            <ToolBtn
              active={placementTool === "tree"}
              onClick={() => selectPlacement("tree")}
              label="Arbol"
              icon={<Trees className="size-3.5" />}
            />
            <ToolBtn
              active={placementTool === "water"}
              onClick={() => selectPlacement("water")}
              label="Lago"
              icon={<Waves className="size-3.5" />}
            />
            <ToolBtn
              active={activeTool === "erase"}
              onClick={() => selectDrawTool("erase")}
              label="Borrar"
              icon={<Eraser className="size-3.5" />}
              className="col-span-2"
            />
          </div>

          {(activeTool === "zone" || activeTool === "rect") && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-1.5 text-xs font-medium text-slate-600">Color de zona</p>
              <div className="flex flex-wrap gap-1.5">
                {ZONE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => setZoneColor(c.hex)}
                    className={`size-7 rounded-full border-2 transition-transform ${
                      zoneColor === c.hex
                        ? "scale-110 border-slate-800"
                        : "border-white shadow-sm hover:scale-105"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
          )}

          <p className="mt-3 text-[11px] leading-snug text-slate-500">
            {activeTool === "zone" && "Click para vertices, doble click para cerrar la zona."}
            {activeTool === "rect" && "Arrastra para dibujar un rectangulo."}
            {activeTool === "path" && "Click para trazar un camino, doble click para terminar."}
            {activeTool === "erase" && "Click en una forma dibujada para borrarla."}
            {placementTool === "tree" && "Click en el mapa para colocar un arbol."}
            {placementTool === "water" && "Click en el mapa para colocar un lago."}
            {activeTool === "none" && placementTool === "none" &&
              "Modo Mover: arrastra zonas, rectangulos y caminos; usa los puntos en los extremos para rotar. Arboles, lagos y stands se arrastran directo. Click derecho borra arboles/lagos."}
          </p>
        </div>
      ) : null}

      {/* Leyenda / ayuda */}
      <div className="absolute bottom-4 left-4 z-1000 max-w-xs rounded-xl border border-slate-200 bg-white/95 p-3 text-xs text-slate-600 shadow-lg backdrop-blur">
        <div className="mb-1 flex items-center gap-1.5 font-semibold text-slate-800">
          <Store className="size-3.5" /> Cómo probarlo
        </div>
        <ul className="list-disc space-y-0.5 pl-4">
          <li>Con <b>Mover</b> activo, arrastra los puntos de zonas, rectángulos y caminos para rotarlos.</li>
          <li>Panel derecho: dibuja <b>zonas</b>, <b>caminos</b>, árboles y lagos.</li>
          <li>Cambia el <b>Fondo</b> (tema de colores del plano base).</li>
          <li>Activa <b>Mapa de calor</b> y toca <b>Simular actividad</b>.</li>
        </ul>
      </div>

      <MapContainer
        crs={L.CRS.Simple}
        bounds={IMAGE_BOUNDS}
        minZoom={-2}
        maxZoom={3}
        zoomSnap={0.25}
        maxBounds={IMAGE_BOUNDS}
        maxBoundsViscosity={1}
        attributionControl={false}
        style={{ height: "100%", width: "100%", background: "#e2e8f0" }}
      >
        <ImageOverlay
          key={theme.key}
          {...PM_IGNORE}
          ref={ignoreGeoman}
          url={svgUrl}
          bounds={IMAGE_BOUNDS}
        />

        <GeomanSetup editMode={editMode} activeTool={activeTool} zoneColor={zoneColor} />
        <ClearDrawnLayers signal={resetSignal} />
        <PlacementHandler
          placementTool={placementTool}
          editMode={editMode}
          activeTool={activeTool}
          onPlace={addDecoration}
        />

        <DecorationMarkers
          decorations={decorations}
          canDrag={canMove}
          onMove={moveDecoration}
          onRemove={removeDecoration}
        />

        <HeatLayer points={heatPoints} visible={showHeat} />

        {elements.map((el) => (
          <Marker
            key={el.id}
            {...PM_IGNORE}
            ref={ignoreGeoman}
            position={toLatLng(el.x, el.y)}
            icon={buildIcon(el)}
            draggable={canMove}
            eventHandlers={{
              dragend: (e) => {
                const ll = (e.target as L.Marker).getLatLng();
                updatePosition(el.id, ll.lng, VENUE_H - ll.lat);
              },
            }}
          >
            <Popup>
              <div className="text-sm">
                <div className="font-semibold">
                  {el.emoji} {el.label}
                </div>
                {el.type === "proveedor" && (
                  <div className="text-slate-500">
                    {el.orders} pedidos en la ventana
                  </div>
                )}
                <div className="mt-1 text-[11px] text-slate-400">
                  x: {el.x} · y: {el.y}
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Estilos del marcador (DivIcon)
// ---------------------------------------------------------------------------

function PocStyles() {
  return (
    <style>{`
      .poc-icon-wrap { background: transparent; border: 0; }
      .poc-stand {
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        cursor: grab;
      }
      .poc-stand:active { cursor: grabbing; }
      .poc-dot {
        width: 38px; height: 38px;
        display: flex; align-items: center; justify-content: center;
        font-size: 20px;
        background: #fff;
        border: 2.5px solid var(--c);
        border-radius: 50%;
        box-shadow: 0 2px 6px rgba(0,0,0,.18);
      }
      .poc-label {
        font: 600 11px/1 ui-sans-serif, system-ui, sans-serif;
        color: #0f172a;
        background: rgba(255,255,255,.9);
        padding: 2px 5px;
        border-radius: 5px;
        white-space: nowrap;
        box-shadow: 0 1px 3px rgba(0,0,0,.12);
      }
      .poc-badge {
        position: absolute;
        top: -6px; right: 14px;
        min-width: 18px; height: 18px;
        display: flex; align-items: center; justify-content: center;
        padding: 0 4px;
        font: 700 10px/1 ui-sans-serif, system-ui, sans-serif;
        color: #fff; background: #dc2626;
        border-radius: 9px;
        box-shadow: 0 1px 3px rgba(0,0,0,.25);
      }
      .poc-deco-wrap { background: transparent; border: 0; }
      .poc-tree-deco {
        font-size: 26px;
        line-height: 1;
        filter: drop-shadow(0 2px 3px rgba(0,0,0,.25));
        cursor: grab;
      }
      .poc-water-deco {
        width: 68px; height: 40px;
        border-radius: 50%;
        background: radial-gradient(ellipse at center, #7dd3fc 0%, #0284c7 100%);
        border: 2px solid #ffffff88;
        box-shadow: 0 2px 8px rgba(2,132,199,.35);
        cursor: grab;
      }
      .marker-icon {
        width: 12px !important;
        height: 12px !important;
        margin-left: -6px !important;
        margin-top: -6px !important;
        background: #fff;
        border: 2px solid #2563eb;
        border-radius: 50%;
        box-shadow: 0 1px 4px rgba(0,0,0,.35);
        cursor: grab;
      }
      .marker-icon:active { cursor: grabbing; }
    `}</style>
  );
}

function ToolBtn({
  active,
  onClick,
  label,
  icon,
  className = "",
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${className} ${
        active
          ? "border-primary bg-primary/10 text-primary"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
