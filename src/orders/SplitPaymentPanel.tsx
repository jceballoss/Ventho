import { useState } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";

function formatPrice(price: number): string {
  return new Intl.NumberFormat("es", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

const METHOD_LABELS: Record<string, string> = {
  cash: "Efectivo",
  mercadopago: "Mercado Pago",
  transfer: "Transferencia",
  card: "Tarjeta",
};

export function SplitPaymentPanel({
  orderId,
  vendorId,
  totalAmount,
}: {
  orderId: Id<"orders">;
  vendorId: Id<"vendors">;
  totalAmount: number;
}) {
  const { branch, vendor } = useActiveBranch();
  const config = branch?.config ?? vendor?.config;
  const tipEnabled = config?.tipEnabled ?? false;
  const tipPercents = config?.tipSuggestedPercents ?? [10, 15, 20];

  const payments = useQuery(api.orderPayments.listByOrder, { orderId });
  const assignable = useQuery(api.staff.listAssignable, { vendorId });
  const record = useMutation(api.orderPayments.recordPayment);

  const paid = (payments ?? []).reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(0, totalAmount - paid);

  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [tip, setTip] = useState("");
  const [garzon, setGarzon] = useState<string>("");
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);

  const amountNum = Number(amount) || 0;

  async function handleAdd() {
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      toast.error("Ingresá un monto");
      return;
    }
    setSaving(true);
    try {
      await record({
        orderId,
        amount: amt,
        tipAmount: tip === "" ? undefined : Number(tip) || undefined,
        method,
        garzonStaffId:
          garzon === "" ? undefined : (garzon as Id<"staff">),
        splitLabel: label.trim() || undefined,
      });
      setAmount("");
      setTip("");
      setLabel("");
      toast.success("Pago registrado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo registrar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h2 className="text-xs font-medium tracking-[0.02em] uppercase text-muted-foreground mb-2">
        Cobro y división de cuenta
      </h2>

      {/* Resumen */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Cobrado</span>
        <span className="font-medium tabular-nums">{formatPrice(paid)}</span>
      </div>
      <div className="flex items-center justify-between text-sm mt-1">
        <span className="text-muted-foreground">Restante</span>
        <span
          className="font-semibold tabular-nums"
          style={{ color: remaining <= 0 ? "var(--status-ready)" : undefined }}
        >
          {formatPrice(remaining)}
        </span>
      </div>

      {/* Pagos registrados */}
      {(payments ?? []).length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {(payments ?? []).map((p) => (
            <li
              key={p._id}
              className="flex items-center justify-between rounded-md border border-border bg-secondary/30 px-2.5 py-1.5 text-xs"
            >
              <span className="truncate">
                {p.splitLabel ? `${p.splitLabel} · ` : ""}
                {METHOD_LABELS[p.method] ?? p.method}
                {p.tipAmount ? ` · propina ${formatPrice(p.tipAmount)}` : ""}
              </span>
              <span className="font-medium tabular-nums">
                {formatPrice(p.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* Alta de pago */}
      {remaining > 0 && (
        <div className="mt-3 space-y-2 rounded-lg border border-border p-3">
          <div className="flex gap-2">
            <Input
              type="number"
              placeholder="Monto"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-9"
            />
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="h-9 rounded-lg border border-border bg-card px-2 text-sm"
            >
              <option value="cash">Efectivo</option>
              <option value="mercadopago">Mercado Pago</option>
              <option value="card">Tarjeta</option>
              <option value="transfer">Transferencia</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAmount(String(remaining))}
            className="text-xs text-primary hover:underline"
          >
            Cobrar restante ({formatPrice(remaining)})
          </button>

          <Input
            placeholder="Etiqueta (ej. Persona 1)"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="h-9"
          />

          {tipEnabled && (
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Propina:</span>
                {tipPercents.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() =>
                      setTip(String(Math.round((amountNum * pct) / 100)))
                    }
                    className="rounded-full border border-border px-2 py-0.5 text-xs hover:bg-secondary"
                  >
                    {pct}%
                  </button>
                ))}
                <Input
                  type="number"
                  placeholder="$"
                  value={tip}
                  onChange={(e) => setTip(e.target.value)}
                  className="h-8 w-20"
                />
              </div>
              {(assignable ?? []).length > 0 && (
                <select
                  value={garzon}
                  onChange={(e) => setGarzon(e.target.value)}
                  className="mt-2 h-9 w-full rounded-lg border border-border bg-card px-2 text-sm"
                >
                  <option value="">Propina para… (garzón)</option>
                  {(assignable ?? []).map((s) => (
                    <option key={s.staffId} value={s.staffId}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <Button
            onClick={handleAdd}
            disabled={saving}
            className="h-9 w-full"
          >
            <Plus className="size-4" /> Registrar pago
          </Button>
        </div>
      )}
    </div>
  );
}
