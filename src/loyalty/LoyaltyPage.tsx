import { useState } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { toast } from "sonner";
import { HeartHandshake, Search } from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";

const money = (n: number) => `$${Math.round(n).toLocaleString("es")}`;

export function LoyaltyPage() {
  const { vendor, isLoading } = useActiveBranch();
  const accounts = useQuery(
    api.loyalty.listAccounts,
    vendor ? { vendorId: vendor._id } : "skip",
  );
  const adjust = useMutation(api.loyalty.adjustPoints);
  const redeem = useMutation(api.loyalty.redeemPoints);
  const [search, setSearch] = useState("");

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }
  if (!vendor) {
    return (
      <div className="py-12 text-center text-muted-foreground">
        No hay un negocio activo.
      </div>
    );
  }

  const loyaltyOn = vendor.config.loyaltyEnabled ?? false;
  const filtered = (accounts ?? []).filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      (a.name ?? "").toLowerCase().includes(q) ||
      (a.phone ?? "").includes(q)
    );
  });

  async function handleAdjust(accountId: Id<"loyaltyAccounts">, delta: number) {
    try {
      await adjust({ accountId, points: delta });
      toast.success("Puntos actualizados");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    }
  }

  async function handleRedeem(accountId: Id<"loyaltyAccounts">, points: number) {
    const raw = window.prompt("¿Cuántos puntos canjear?");
    if (raw === null) return;
    const p = Number(raw);
    if (!p || p <= 0) {
      toast.error("Cantidad inválida");
      return;
    }
    if (p > points) {
      toast.error("Puntos insuficientes");
      return;
    }
    try {
      const res = await redeem({ accountId, points: p });
      toast.success(`Canjeado por ${money(res.value)}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error");
    }
  }

  return (
    <>
      <div className="mb-6 flex items-center gap-2">
        <HeartHandshake className="size-6 text-primary" />
        <div>
          <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.01em]">
            Fidelización
          </h1>
          <p className="text-sm text-muted-foreground">
            Clientes frecuentes y su saldo de puntos
          </p>
        </div>
      </div>

      {!loyaltyOn && (
        <div className="mb-4 rounded-lg border border-dashed border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
          El programa de puntos está desactivado. Activalo en Ajustes →
          Fidelización para empezar a acumular.
        </div>
      )}

      <div className="mb-4 relative max-w-sm">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nombre o teléfono"
          className="h-10 pl-9"
        />
      </div>

      {accounts === undefined ? (
        <div className="animate-pulse space-y-2">
          <div className="h-16 rounded-lg bg-muted" />
          <div className="h-16 rounded-lg bg-muted" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Todavía no hay clientes con puntos.
        </p>
      ) : (
        <div className="space-y-2">
          {filtered.map((a) => (
            <div
              key={a._id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3"
            >
              <div className="min-w-[160px] flex-1">
                <p className="font-medium">{a.name ?? a.phone ?? "Cliente"}</p>
                <p className="text-xs text-muted-foreground">
                  {a.visits} visitas · {money(a.totalSpent)} gastados
                </p>
              </div>
              <div className="text-right">
                <p className="text-lg font-bold tabular-nums text-primary">
                  {a.points} pts
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleAdjust(a._id, 10)}
                >
                  +10
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleAdjust(a._id, -10)}
                >
                  −10
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleRedeem(a._id, a.points)}
                  disabled={a.points <= 0}
                >
                  Canjear
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
