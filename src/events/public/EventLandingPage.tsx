import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import { useQuery } from "@/lib/convex";
import { LayoutGrid, MapPin, Search, Store, X } from "lucide-react";
import { api } from "../../../convex/_generated/api";
import { cn } from "@/lib/utils";
import { rubroIcon } from "@/lib/rubros";
import { usePrefetchQuery } from "@/shared/hooks/usePrefetchQuery";

type PromoCard = {
  vendorSlug: string;
  comercioName: string;
  imageUrl: string | null;
  name: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
};

type Comercio = {
  vendorId: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  open: boolean;
  hasPromo: boolean;
  rubroId: string | null;
};

type EventCategory = {
  id: string;
  name: string;
  slug: string;
  iconKey: string | null;
  sortOrder: number;
};

function formatDiscount(p: {
  discountType: "percentage" | "fixed";
  discountValue: number;
}): string {
  if (p.discountType === "percentage") return `-${p.discountValue}%`;
  return `-${new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(p.discountValue)}`;
}

const CONNECTORS = new Set(["de", "del", "la", "las", "el", "los", "y", "en"]);

function eventInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => !CONNECTORS.has(w.toLowerCase()));
  const picked = (words.length > 0 ? words : name.trim().split(/\s+/)).slice(0, 2);
  return picked.map((w) => w.charAt(0).toUpperCase()).join("") || "?";
}

function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || "?";
}

export function EventLandingPage() {
  const { eventSlug } = useParams<{ eventSlug: string }>();
  const data = useQuery(
    api.events.getPublicLanding,
    eventSlug ? { slug: eventSlug } : "skip",
  );

  const prefetch = usePrefetchQuery();
  const prefetchMenu = (slug: string) =>
    prefetch(api.menu.getBySlug, { slug });

  const [search, setSearch] = useState("");
  const [selectedRubro, setSelectedRubro] = useState<string | null>(null);
  const query = search.trim().toLowerCase();
  const isSearching = query.length > 0;

  const comercios = (data?.comercios ?? []) as Comercio[];
  const promos = (data?.promos ?? []) as PromoCard[];
  const categories = (data?.categories ?? []) as EventCategory[];

  const searchResults = useMemo(() => {
    if (!isSearching) return comercios;
    return comercios.filter(
      (c) =>
        c.name.toLowerCase().includes(query) ||
        (c.description?.toLowerCase().includes(query) ?? false),
    );
  }, [comercios, isSearching, query]);

  const byRubro = useMemo(() => {
    if (!selectedRubro) return comercios;
    return comercios.filter((c) => c.rubroId === selectedRubro);
  }, [comercios, selectedRubro]);

  if (data === undefined) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (data === null) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-semibold">Evento no encontrado</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          El enlace puede estar incorrecto o el evento ya no está disponible.
        </p>
      </div>
    );
  }

  const { event } = data;

  return (
    <div className="pb-8">
      {/* Brand header (Fuego, rounded bottom) */}
      <div className="rounded-b-[32px] bg-primary px-4 pb-6 pt-5 text-primary-foreground shadow-rest">
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-[17px] font-semibold leading-tight tracking-tight">
              {event.name}
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-primary-foreground/85">
              <MapPin className="size-3.5 shrink-0" strokeWidth={1.9} />
              <span className="truncate">{event.address}</span>
            </p>
          </div>
          <div className="grid size-[46px] shrink-0 place-items-center overflow-hidden rounded-[14px] bg-card text-sm font-bold text-primary shadow-rest">
            {event.logoUrl ? (
              <img
                src={event.logoUrl}
                alt={`Logo de ${event.name}`}
                className="size-full object-cover"
              />
            ) : (
              eventInitials(event.name)
            )}
          </div>
        </header>

        <label className="mt-4 flex min-h-[46px] items-center gap-2.5 rounded-full bg-card px-4 shadow-lift focus-within:ring-2 focus-within:ring-[#9A1E12]">
          <Search className="size-[18px] shrink-0 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSearch("");
            }}
            placeholder="Buscar comercios o platos"
            aria-label="Buscar en el evento"
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          {search.length > 0 && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Limpiar búsqueda"
              className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
            >
              <X className="size-3.5" strokeWidth={2.2} />
            </button>
          )}
        </label>
      </div>

      {isSearching ? (
        <div className="px-4">
          <p className="mb-2 mt-4 text-xs font-medium tracking-wide text-muted-foreground">
            Resultados para &quot;{search.trim()}&quot;
          </p>
          {searchResults.length === 0 ? (
            <div className="mt-2 rounded-md border border-dashed border-border bg-card p-4 text-center text-sm text-muted-foreground">
              No se encontraron comercios para &quot;{search.trim()}&quot;
            </div>
          ) : (
            <ComercioGrid comercios={searchResults} onPrefetch={prefetchMenu} />
          )}
        </div>
      ) : comercios.length === 0 ? (
        <div className="grid min-h-[45vh] place-items-center px-8 text-center">
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            <span className="mb-1.5 block text-[17px] font-semibold text-foreground">
              Todavía no hay comercios
            </span>
            Cuando la productora sume comercios al evento, van a aparecer acá.
          </p>
        </div>
      ) : (
        <>
          {/* Promotions slider */}
          {promos.length > 0 && (
            <section>
              <div className="px-4 pb-2.5 pt-5">
                <span className="text-lg font-semibold text-foreground">
                  Promociones
                </span>
              </div>
              <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pb-2 scrollbar-hide">
                {promos.map((p, i) => (
                  <Link
                    key={`${p.vendorSlug}-${i}`}
                    to={`/m/${p.vendorSlug}/principal`}
                    onPointerDown={() => prefetchMenu(p.vendorSlug)}
                    onMouseEnter={() => prefetchMenu(p.vendorSlug)}
                    onFocus={() => prefetchMenu(p.vendorSlug)}
                    className="relative aspect-5/2 w-[calc(100%-64px)] shrink-0 snap-start overflow-hidden rounded-[14px] bg-secondary shadow-lift"
                  >
                    {p.imageUrl && (
                      <img
                        src={p.imageUrl}
                        alt=""
                        className="absolute inset-0 size-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/30 to-transparent" />
                    <span className="absolute left-3 top-3 inline-flex min-h-6 items-center rounded-full bg-primary px-2.5 text-xs font-bold text-primary-foreground shadow-rest">
                      {formatDiscount(p)}
                    </span>
                    <div className="absolute inset-x-3.5 bottom-3 text-primary-foreground">
                      <p className="text-[17px] font-bold leading-tight">
                        {p.name}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-primary-foreground/85">
                        {p.comercioName}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Categorías (rubros presentes en el evento) */}
          {categories.length > 0 && (
            <section>
              <div className="px-4 pb-2.5 pt-5">
                <span className="text-lg font-semibold text-foreground">
                  Categorías
                </span>
              </div>
              <div className="flex gap-3.5 overflow-x-auto px-4 pb-1 scrollbar-hide">
                <CategoryTile
                  label="Todos"
                  active={selectedRubro === null}
                  onClick={() => setSelectedRubro(null)}
                >
                  <LayoutGrid className="size-[26px]" strokeWidth={1.7} />
                </CategoryTile>
                {categories.map((cat) => {
                  const Icon = rubroIcon(cat.iconKey);
                  return (
                    <CategoryTile
                      key={cat.id}
                      label={cat.name}
                      active={selectedRubro === cat.id}
                      onClick={() =>
                        setSelectedRubro((cur) =>
                          cur === cat.id ? null : cat.id,
                        )
                      }
                    >
                      <Icon className="size-[26px]" strokeWidth={1.7} />
                    </CategoryTile>
                  );
                })}
              </div>
            </section>
          )}

          {/* Comercios directory */}
          <div className="px-4 pb-2.5 pt-5">
            <span className="text-lg font-semibold text-foreground">
              ¿Qué querés comer hoy?
            </span>
          </div>
          <div className="px-4">
            {byRubro.length === 0 ? (
              <div className="rounded-md border border-dashed border-border bg-card p-4 text-center text-sm text-muted-foreground">
                No hay comercios en esta categoría.
              </div>
            ) : (
              <ComercioGrid comercios={byRubro} onPrefetch={prefetchMenu} />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function CategoryTile({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-[66px] shrink-0 flex-col items-center gap-1.5"
    >
      <span
        className={cn(
          "grid size-[66px] place-items-center overflow-hidden rounded-[20px] border bg-secondary transition-colors",
          active
            ? "border-2 border-primary text-primary"
            : "border-border text-muted-foreground",
        )}
      >
        {children}
      </span>
      <span
        className={cn(
          "text-center text-xs font-semibold leading-tight",
          active ? "text-primary" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </button>
  );
}

function ComercioGrid({
  comercios,
  onPrefetch,
}: {
  comercios: Comercio[];
  onPrefetch?: (slug: string) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {comercios.map((c) => (
        <ComercioCard key={c.vendorId} comercio={c} onPrefetch={onPrefetch} />
      ))}
    </div>
  );
}

function ComercioCard({
  comercio,
  onPrefetch,
}: {
  comercio: Comercio;
  onPrefetch?: (slug: string) => void;
}) {
  const prefetch = onPrefetch ? () => onPrefetch(comercio.slug) : undefined;
  return (
    <Link
      to={`/m/${comercio.slug}/principal`}
      onPointerDown={prefetch}
      onMouseEnter={prefetch}
      onFocus={prefetch}
      className={cn(
        "relative flex flex-col overflow-hidden rounded-[14px] border border-border bg-card text-left shadow-rest transition-[box-shadow,transform] duration-150 hover:shadow-lift active:scale-[0.99]",
        !comercio.open && "opacity-[0.66]",
      )}
    >
      <div className="relative aspect-4/3 overflow-hidden bg-secondary">
        {comercio.imageUrl ? (
          <img
            src={comercio.imageUrl}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center bg-linear-to-br from-secondary to-border">
            <div className="flex flex-col items-center gap-1 text-muted-foreground">
              <span className="text-[30px] font-bold leading-none text-foreground/55">
                {initialOf(comercio.name)}
              </span>
              <Store className="size-5 opacity-70" strokeWidth={1.6} />
            </div>
          </div>
        )}

        {!comercio.open ? (
          <span className="absolute left-2 top-2 inline-flex min-h-[22px] items-center rounded-full bg-card px-2 text-[11px] font-bold text-muted-foreground shadow-rest">
            Cerrado
          </span>
        ) : (
          comercio.hasPromo && (
            <span className="absolute left-2 top-2 inline-flex min-h-[22px] items-center rounded-full bg-primary px-2 text-[11px] font-bold uppercase tracking-wide text-primary-foreground shadow-rest">
              Promo
            </span>
          )
        )}
      </div>

      <div className="flex flex-1 flex-col gap-0.5 px-[11px] pb-3 pt-2.5">
        <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
          {comercio.name}
        </h3>
        {comercio.description && (
          <p className="line-clamp-1 text-xs leading-snug text-muted-foreground">
            {comercio.description}
          </p>
        )}
      </div>
    </Link>
  );
}
