import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { HeartHandshake } from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";

/**
 * Tarjeta de fidelización para el cliente: muestra su saldo de puntos y el
 * valor de canje. Se oculta si el programa está desactivado o no hay saldo.
 */
export function CustomerLoyaltyCard({
  vendorId,
  phone,
}: {
  vendorId: Id<"vendors">;
  phone?: string;
}) {
  const account = useQuery(api.loyalty.getAccountForCustomer, {
    vendorId,
    phone,
  });

  if (account === undefined || account === null) return null;
  if (account.points <= 0 && account.visits <= 0) return null;

  const value = Math.round(account.points * account.redeemValue);

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-rest">
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-full bg-[var(--status-ready-light)] text-[var(--status-ready)]">
          <HeartHandshake className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-foreground">
            Tenés {account.points} puntos
          </p>
          <p className="text-xs text-muted-foreground">
            {value > 0
              ? `Equivalen a $${value.toLocaleString("es")} en tu próxima visita`
              : "Seguí sumando en tus próximas compras"}
            {account.visits > 0 ? ` · ${account.visits} visitas` : ""}
          </p>
        </div>
      </div>
    </section>
  );
}
