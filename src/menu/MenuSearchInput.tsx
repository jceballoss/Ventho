import { Search, X } from "lucide-react";
import { Input } from "@/shared/ui/input";

interface MenuSearchInputProps {
  value: string;
  onChange: (value: string) => void;
}

export function MenuSearchInput({ value, onChange }: MenuSearchInputProps) {
  return (
    <div className="px-3 pt-1 pb-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              onChange("");
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder="Buscar productos…"
          aria-label="Buscar productos"
          className="h-11 bg-card! pl-9 pr-9 shadow-rest"
        />
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label="Limpiar búsqueda"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
    </div>
  );
}
