import { ArrowLeft, Search, Share2, Store, X } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { Doc } from "../../convex/_generated/dataModel";

interface VendorHeroProps {
  vendor: Doc<"vendors"> & { logoUrl: string | null };
  /** Cover image URL. Backend field pending — falls back to a gradient. */
  coverUrl?: string | null;
  searchValue: string;
  onSearchChange: (value: string) => void;
  /** When searching, collapse the hero and hide the vendor identity block. */
  compact?: boolean;
}

const iconBtnClass =
  "grid size-10 shrink-0 place-items-center rounded-full text-[#dfe2e7] transition-[color,transform] duration-150 hover:text-white active:scale-90 [&_svg]:drop-shadow-[0_1px_3px_rgba(12,10,9,0.5)]";

export function VendorHero({
  vendor,
  coverUrl,
  searchValue,
  onSearchChange,
  compact = false,
}: VendorHeroProps) {
  const navigate = useNavigate();

  function handleBack() {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/");
    }
  }

  async function handleShare() {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: vendor.name, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Enlace copiado");
      }
    } catch {
      // User cancelled the share sheet — ignore.
    }
  }

  return (
    <div className="relative">
      {/* Cover */}
      <div
        className={cn(
          "relative overflow-hidden bg-secondary transition-[height] duration-200",
          compact ? "h-[110px]" : "h-[190px]",
        )}
      >
        {coverUrl ? (
          <img src={coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <div className="size-full bg-linear-to-br from-secondary to-border" />
        )}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[100px] bg-linear-to-b from-black/45 to-transparent" />
        {!compact && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[90px] bg-linear-to-t from-black/30 to-transparent" />
        )}

        {/* Top controls: back · search · share */}
        <div className="absolute inset-x-3 top-3 z-2 flex items-center gap-2">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Volver"
            className={iconBtnClass}
          >
            <ArrowLeft className="size-6" strokeWidth={2.1} />
          </button>

          <label className="flex min-h-11 flex-1 items-center gap-2.5 rounded-full border border-border bg-card px-4 shadow-float focus-within:border-2 focus-within:border-primary focus-within:px-[15px]">
            <Search className="size-[18px] shrink-0 text-muted-foreground" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  onSearchChange("");
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="Buscar en la carta"
              aria-label="Buscar productos"
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            {searchValue.length > 0 && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                aria-label="Limpiar búsqueda"
                className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
              >
                <X className="size-3.5" strokeWidth={2.2} />
              </button>
            )}
          </label>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Compartir"
            className={iconBtnClass}
          >
            <Share2 className="size-6" strokeWidth={2.1} />
          </button>
        </div>
      </div>

      {/* Vendor identity — logo overlaps the cover */}
      {!compact && (
        <div className="relative z-1 mt-[-34px] px-4 pb-1">
          {vendor.logoUrl ? (
            <img
              src={vendor.logoUrl}
              alt={`${vendor.name} logo`}
              className="size-[68px] rounded-[18px] border-[3px] border-card object-cover shadow-lift"
            />
          ) : (
            <div className="grid size-[68px] place-items-center rounded-[18px] border-[3px] border-card bg-secondary text-muted-foreground shadow-lift">
              <Store className="size-6" />
            </div>
          )}
          <h1 className="mt-2.5 text-2xl font-semibold leading-tight tracking-tight text-foreground">
            {vendor.name}
          </h1>
          {vendor.description && (
            <p className="mt-1 line-clamp-2 text-sm leading-snug text-muted-foreground">
              {vendor.description}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
