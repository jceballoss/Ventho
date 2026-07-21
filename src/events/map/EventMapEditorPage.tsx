import { useCallback, useEffect, useRef, useState } from "react";
import type L from "leaflet";
import { useNavigate, useParams } from "react-router";
import { useMutation, useQuery } from "@/lib/convex";
import { toast } from "sonner";
import {
  ArrowLeft,
  Eraser,
  ExternalLink,
  Eye,
  EyeOff,
  MapPin,
  MousePointer2,
  Palette,
  Pencil,
  Route,
  Save,
  Shapes,
  Store,
} from "lucide-react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/shared/ui/button";
import {
  ASSET_CATALOG,
  DecorationMarkers,
  GeomanSetup,
  PlacementHandler,
  useDecorationState,
  ZONE_COLORS,
  type DrawTool,
  type PlacementTool,
} from "@/events/map/EventMapDrawLayer";
import { LoadSavedShapes } from "@/events/map/LoadSavedShapes";
import { MapRefBridge, ProveedorPlacementHandler } from "@/events/map/MapRefBridge";
import { serializeDrawnLayers } from "@/events/map/mapSerialization";
import type { MapDecoration, MapProveedor } from "@/events/map/mapTypes";
import { ProveedorMarkers } from "@/events/map/ProveedorMarkers";
import { VenueMap, THEMES } from "@/events/map/VenueMap";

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
      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors ${className} ${active
          ? "border-primary bg-primary/10 text-primary"
          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
    >
      {icon}
      {label}
    </button>
  );
}

export function EventMapEditorPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const mapRef = useRef<L.Map | null>(null);

  const data = useQuery(
    api.eventMaps.getForEditor,
    eventId ? { eventId: eventId as Id<"events"> } : "skip",
  );
  const saveMap = useMutation(api.eventMaps.save);

  const [themeKey, setThemeKey] = useState<string | null>(null);
  const [published, setPublished] = useState(false);
  const [proveedores, setProveedores] = useState<MapProveedor[]>([]);
  const [loadSignal, setLoadSignal] = useState(0);
  const [savedShapes, setSavedShapes] = useState<import("@/events/map/mapTypes").MapShape[]>([]);
  const [initialized, setInitialized] = useState(false);

  const [activeTool, setActiveTool] = useState<DrawTool>("none");
  const [placementTool, setPlacementTool] = useState<PlacementTool>("none");
  const [zoneColor, setZoneColor] = useState<string>(ZONE_COLORS[0].hex);
  const [placingVendorId, setPlacingVendorId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const {
    decorations,
    addDecoration,
    moveDecoration,
    removeDecoration,
    setDecorations,
  } = useDecorationState();

  // Sync from server once
  useEffect(() => {
    if (!data || initialized) return;
    setThemeKey(data.theme);
    setPublished(data.published);
    setProveedores(
      data.proveedores.map((p) => ({
        vendorId: p.vendorId,
        name: p.name,
        slug: p.slug,
        mapX: p.mapX,
        mapY: p.mapY,
      })),
    );
    setSavedShapes(data.shapes);
    setDecorations(data.decorations as MapDecoration[]);
    setLoadSignal(1);
    setInitialized(true);
  }, [data, initialized, setDecorations]);

  const themeIdx = THEMES.findIndex((t) => t.key === (themeKey ?? "pasto"));

  const selectDrawTool = useCallback((tool: DrawTool) => {
    setPlacementTool("none");
    setPlacingVendorId(null);
    setActiveTool((prev) => (prev === tool ? "none" : tool));
  }, []);

  const selectPlacement = useCallback((tool: PlacementTool) => {
    setActiveTool("none");
    setPlacingVendorId(null);
    setPlacementTool((prev) => (prev === tool ? "none" : tool));
  }, []);

  const canMove =
    activeTool === "none" && placementTool === "none" && !placingVendorId;

  const handleProveedorMove = useCallback((vendorId: string, x: number, y: number) => {
    setProveedores((prev) =>
      prev.map((p) => (p.vendorId === vendorId ? { ...p, mapX: x, mapY: y } : p)),
    );
  }, []);

  const handleProveedorPlace = useCallback((vendorId: string, x: number, y: number) => {
    setProveedores((prev) =>
      prev.map((p) => (p.vendorId === vendorId ? { ...p, mapX: x, mapY: y } : p)),
    );
    setPlacingVendorId(null);
    toast.success("Proveedor ubicado en el mapa");
  }, []);

  const handleSave = async (publish?: boolean) => {
    if (!eventId || !mapRef.current || themeKey === null) return;
    setSaving(true);
    try {
      const shapes = serializeDrawnLayers(mapRef.current);
      const nextPublished = publish !== undefined ? publish : published;

      await saveMap({
        eventId: eventId as Id<"events">,
        theme: themeKey,
        published: nextPublished,
        shapes,
        decorations,
        positions: proveedores
          .filter((p) => p.mapX !== undefined && p.mapY !== undefined)
          .map((p) => ({
            proveedorVendorId: p.vendorId as Id<"vendors">,
            x: p.mapX!,
            y: p.mapY!,
          })),
      });

      if (publish !== undefined) setPublished(nextPublished);
      toast.success(publish ? "Mapa publicado" : "Mapa guardado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const cycleTheme = () => {
    const next = THEMES[(themeIdx + 1) % THEMES.length];
    setThemeKey(next.key);
  };

  if (!eventId) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-muted-foreground">Evento no encontrado</p>
      </div>
    );
  }

  if (data === undefined || !initialized || themeKey === null) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  const theme = THEMES[themeIdx >= 0 ? themeIdx : 0];
  const unplaced = proveedores.filter((p) => p.mapX === undefined || p.mapY === undefined);

  return (
    <div className="relative flex h-screen w-full flex-col bg-slate-100">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-4 py-3">
        <Button variant="ghost" size="sm" onClick={() => navigate("/dashboard/events")}>
          <ArrowLeft className="size-4" />
          Eventos
        </Button>
        <span className="text-sm font-semibold text-slate-800">{data.event.name}</span>
        <span className="text-xs text-muted-foreground">Editor de mapa</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={cycleTheme}>
            <Palette className="size-4" />
            {theme.emoji} {theme.label}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPublished((v) => !v)}
          >
            {published ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            {published ? "Publicado" : "Borrador"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.open(`/e/${data.event.slug}`, "_blank")}
          >
            <ExternalLink className="size-4" />
            Ver como cliente
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleSave()} disabled={saving}>
            <Save className="size-4" />
            Guardar
          </Button>
          <Button size="sm" onClick={() => handleSave(true)} disabled={saving}>
            Publicar mapa
          </Button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div className="absolute right-4 top-4 z-1000 w-60 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Dibujar
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <ToolBtn
              active={activeTool === "none" && placementTool === "none" && !placingVendorId}
              onClick={() => {
                setActiveTool("none");
                setPlacementTool("none");
                setPlacingVendorId(null);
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
                    className={`size-7 rounded-full border-2 transition-transform ${zoneColor === c.hex
                        ? "scale-110 border-slate-800"
                        : "border-white shadow-sm hover:scale-105"
                      }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 border-t border-slate-100 pt-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <MapPin className="size-3.5" />
              Assets
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {ASSET_CATALOG.map((asset) => (
                <ToolBtn
                  key={asset.kind}
                  active={placementTool === asset.kind}
                  onClick={() => selectPlacement(asset.kind)}
                  label={asset.label}
                  icon={<span className="text-sm leading-none">{asset.emoji}</span>}
                />
              ))}
            </div>
            {placementTool !== "none" && (
              <p className="mt-2 text-[11px] text-primary">
                Click en el mapa para colocar. Click derecho elimina (en modo Mover).
              </p>
            )}
          </div>
        </div>

        <div className="absolute left-4 top-4 z-1000 w-56 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Store className="size-3.5" />
            Proveedores
          </p>
          {proveedores.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Vincula proveedores al evento desde la lista de eventos.
            </p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto">
              {proveedores.map((p) => {
                const placed = p.mapX !== undefined && p.mapY !== undefined;
                const selecting = placingVendorId === p.vendorId;
                return (
                  <li key={p.vendorId}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTool("none");
                        setPlacementTool("none");
                        setPlacingVendorId(selecting ? null : p.vendorId);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${selecting
                          ? "bg-primary/10 text-primary"
                          : "hover:bg-slate-50"
                        }`}
                    >
                      <span className="truncate font-medium">{p.name}</span>
                      <span
                        className={`ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${placed
                            ? "bg-green-100 text-green-700"
                            : "bg-amber-100 text-amber-700"
                          }`}
                      >
                        {placed ? "En mapa" : "Sin ubicar"}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {placingVendorId && (
            <p className="mt-2 text-[11px] text-primary">
              Click en el mapa para ubicar al proveedor seleccionado.
            </p>
          )}
          {unplaced.length > 0 && !placingVendorId && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              {unplaced.length} proveedor(es) sin ubicar. Selecciona uno para colocarlo.
            </p>
          )}
        </div>

        <VenueMap themeKey={themeKey}>
          <MapRefBridge mapRef={mapRef} />
          <GeomanSetup editMode={true} activeTool={activeTool} zoneColor={zoneColor} />
          <LoadSavedShapes shapes={savedShapes} loadSignal={loadSignal} editable />
          <PlacementHandler
            placementTool={placementTool}
            editMode
            activeTool={activeTool}
            onPlace={addDecoration}
          />
          <ProveedorPlacementHandler
            vendorId={placingVendorId}
            onPlace={handleProveedorPlace}
          />
          <DecorationMarkers
            decorations={decorations}
            canDrag={canMove}
            onMove={moveDecoration}
            onRemove={removeDecoration}
          />
          <ProveedorMarkers
            proveedores={proveedores}
            draggable={canMove}
            onMove={handleProveedorMove}
          />
        </VenueMap>
      </div>
    </div>
  );
}
