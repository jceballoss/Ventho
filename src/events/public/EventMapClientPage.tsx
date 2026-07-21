import { useNavigate, useParams, Link } from "react-router";
import { useQuery } from "@/lib/convex";
import { ArrowLeft } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { buttonVariants } from "@/shared/ui/button";
import { DecorationMarkers, type Decoration } from "@/events/map/EventMapDrawLayer";
import { LoadSavedShapes } from "@/events/map/LoadSavedShapes";
import { ProveedorMarkers } from "@/events/map/ProveedorMarkers";
import { VenueMap } from "@/events/map/VenueMap";

export function EventMapClientPage() {
  const { eventSlug } = useParams<{ eventSlug: string }>();
  const navigate = useNavigate();

  const data = useQuery(
    api.eventMaps.getPublicBySlug,
    eventSlug ? { slug: eventSlug } : "skip",
  );

  if (data === undefined) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-100">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (data === null) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-muted-foreground">Evento no encontrado</p>
        <Link to="/" className={buttonVariants({ variant: "outline" })}>
          Volver
        </Link>
      </div>
    );
  }

  if (!data.mapPublished || data.map === null) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="font-medium">{data.event.name}</p>
        <p className="text-sm text-muted-foreground">El mapa aún no está publicado.</p>
        <Link
          to={`/e/${data.event.slug}`}
          className={buttonVariants({ variant: "outline" })}
        >
          Volver al evento
        </Link>
      </div>
    );
  }

  const { map, event } = data;

  return (
    <div className="relative h-screen w-full bg-slate-100">
      <div className="absolute left-0 right-0 top-0 z-1000 flex items-center gap-2 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <Link
          to={`/e/${event.slug}`}
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          <ArrowLeft className="size-4" />
          {event.name}
        </Link>
        <span className="ml-auto text-xs text-muted-foreground">Toca un local para ver su menú</span>
      </div>

      <div className="h-full pt-12">
        <VenueMap themeKey={map.theme}>
          <LoadSavedShapes shapes={map.shapes} loadSignal={1} />
          <DecorationMarkers
            decorations={map.decorations as Decoration[]}
            canDrag={false}
            onMove={() => { }}
            onRemove={() => { }}
          />
          <ProveedorMarkers
            proveedores={map.proveedores.map((p) => ({
              vendorId: p.vendorId,
              name: p.name,
              slug: p.slug,
              mapX: p.mapX,
              mapY: p.mapY,
            }))}
            onClick={(p) => navigate(`/m/${p.slug}`)}
          />
        </VenueMap>
      </div>
    </div>
  );
}
