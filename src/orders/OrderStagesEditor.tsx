import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/shared/ui/select";
import { toast } from "sonner";
import { ArrowUp, ArrowDown, Trash2, Plus, AlertTriangle, RotateCcw } from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";

const ROLE_LABELS: Record<string, string> = {
  system: "Sistema",
  caja: "Caja",
  cocina: "Cocina",
  garzon: "Garzón",
  admin: "Admin",
  any: "Cualquiera",
};

const BUCKET_LABELS: Record<string, string> = {
  created: "Inicio / Pendiente",
  paid: "Pago",
  in_preparation: "Preparación",
  ready: "Listo",
  picked_up: "Entrega / Cierre",
  cancelled: "Cancelación",
};

type Role = "system" | "caja" | "cocina" | "garzon" | "admin" | "any";
type Bucket =
  | "created"
  | "paid"
  | "in_preparation"
  | "ready"
  | "picked_up"
  | "cancelled";

export function OrderStagesEditor({
  vendorId,
  branchId,
}: {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
}) {
  const stages = useQuery(api.orderStages.listForVendor, { vendorId, branchId });
  const active = useQuery(api.orderStages.hasActiveOrders, { vendorId, branchId });

  const createStage = useMutation(api.orderStages.createStage);
  const updateStage = useMutation(api.orderStages.updateStage);
  const reorderStages = useMutation(api.orderStages.reorderStages);
  const removeStage = useMutation(api.orderStages.removeStage);
  const resetToDefault = useMutation(api.orderStages.resetToDefault);

  const [busy, setBusy] = useState(false);
  const blocked = active?.blocked ?? false;

  async function guarded(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setBusy(false);
    }
  }

  // Flujo lineal (sin cancelación), ordenado.
  const flow = (stages ?? [])
    .filter((s) => s.systemBucket !== "cancelled")
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const cancel = (stages ?? []).filter((s) => s.systemBucket === "cancelled");

  async function move(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= flow.length) return;
    const ids = flow.map((s) => s._id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    await guarded(() => reorderStages({ vendorId, orderedStageIds: ids }));
  }

  if (stages === undefined) {
    return (
      <div className="animate-pulse space-y-2">
        <div className="h-14 rounded-lg bg-muted" />
        <div className="h-14 rounded-lg bg-muted" />
        <div className="h-14 rounded-lg bg-muted" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {blocked && (
        <div className="flex items-start gap-2 rounded-lg border border-[var(--status-paid)] bg-[var(--status-paid-light)] p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--status-paid)]" />
          <p className="text-foreground">
            Hay <strong>{active?.count}</strong> pedido(s) en curso. No podés editar
            las etapas hasta cerrarlos o cancelarlos (los pedidos activos conservan
            la configuración actual).
          </p>
        </div>
      )}

      <div className="space-y-2.5">
        {flow.map((stage, index) => (
          <div
            key={stage._id}
            className="rounded-lg border border-border bg-secondary/40 p-3"
          >
            <div className="flex items-start gap-2">
              <div className="flex flex-col gap-0.5 pt-1">
                <button
                  type="button"
                  disabled={blocked || busy || index === 0}
                  onClick={() => move(index, -1)}
                  className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                  aria-label="Subir etapa"
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  type="button"
                  disabled={blocked || busy || index === flow.length - 1}
                  onClick={() => move(index, 1)}
                  className="text-muted-foreground hover:text-foreground disabled:opacity-30"
                  aria-label="Bajar etapa"
                >
                  <ArrowDown className="size-4" />
                </button>
              </div>

              <div className="flex-1 space-y-2">
                <div className="flex items-center gap-2">
                  <Input
                    defaultValue={stage.name}
                    disabled={blocked || busy}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (name && name !== stage.name) {
                        void guarded(() => updateStage({ stageId: stage._id, name }));
                      }
                    }}
                    className="h-9 font-medium"
                    aria-label="Nombre de la etapa"
                  />
                  <span className="shrink-0 rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {BUCKET_LABELS[stage.systemBucket] ?? stage.systemBucket}
                  </span>
                  <button
                    type="button"
                    disabled={blocked || busy}
                    onClick={() =>
                      void guarded(() => removeStage({ stageId: stage._id }))
                    }
                    className="shrink-0 text-muted-foreground hover:text-destructive disabled:opacity-30"
                    aria-label="Quitar etapa"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {/* Rol responsable */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">Responsable</span>
                    <Select
                      value={stage.role}
                      onValueChange={(v) =>
                        void guarded(() =>
                          updateStage({ stageId: stage._id, role: (v ?? "any") as Role }),
                        )
                      }
                    >
                      <SelectTrigger className="h-8 w-[130px]" disabled={blocked || busy}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(ROLE_LABELS) as Role[]).map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABELS[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Tiempo objetivo */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">Objetivo (min)</span>
                    <Input
                      type="number"
                      min="0"
                      defaultValue={stage.targetMinutes ?? ""}
                      disabled={blocked || busy}
                      onBlur={(e) => {
                        const raw = e.target.value.trim();
                        const val = raw === "" ? null : Number(raw);
                        void guarded(() =>
                          updateStage({ stageId: stage._id, targetMinutes: val }),
                        );
                      }}
                      className="h-8 w-20"
                      aria-label="Tiempo objetivo en minutos"
                    />
                  </div>

                  {/* Obligatoria */}
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Switch
                      checked={stage.isRequired}
                      disabled={blocked || busy}
                      onCheckedChange={(c) =>
                        void guarded(() =>
                          updateStage({ stageId: stage._id, isRequired: c }),
                        )
                      }
                    />
                    Obligatoria
                  </label>

                  {/* Consume inventario */}
                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Switch
                      checked={stage.consumesInventory}
                      disabled={blocked || busy}
                      onCheckedChange={(c) =>
                        void guarded(() =>
                          updateStage({ stageId: stage._id, consumesInventory: c }),
                        )
                      }
                    />
                    Descuenta stock
                  </label>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={blocked || busy}
          onClick={() =>
            void guarded(() =>
              createStage({
                vendorId,
                name: "Nueva etapa",
                role: "cocina" as Role,
                systemBucket: "in_preparation" as Bucket,
                isRequired: false,
                consumesInventory: false,
              }),
            )
          }
        >
          <Plus className="size-4" /> Agregar etapa
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={blocked || busy}
          onClick={() =>
            void guarded(async () => {
              await resetToDefault({ vendorId });
              toast.success("Etapas restauradas a la plantilla por defecto");
            })
          }
        >
          <RotateCcw className="size-4" /> Restaurar plantilla
        </Button>
      </div>

      {cancel.length > 0 && (
        <p className="text-xs text-muted-foreground">
          La etapa de cancelación (&quot;{cancel[0].name}&quot;) está siempre
          disponible con autorización y no forma parte del flujo lineal.
        </p>
      )}
    </div>
  );
}
