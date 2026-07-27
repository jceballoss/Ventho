import { useState } from "react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Card, CardContent } from "@/shared/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/shared/ui/tabs";
import { toast } from "sonner";
import { Plus, Trash2, Send, Ticket, Megaphone } from "lucide-react";
import type { Id } from "../../convex/_generated/dataModel";

const money = (n: number) => `$${Math.round(n).toLocaleString("es")}`;

export function MarketingPage() {
  const { vendor, branch, isLoading } = useActiveBranch();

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

  return (
    <>
      <div className="mb-6 flex items-center gap-2">
        <Megaphone className="size-6 text-primary" />
        <div>
          <h1 className="text-[1.5rem] font-semibold leading-tight tracking-[-0.01em]">
            Marketing
          </h1>
          <p className="text-sm text-muted-foreground">
            Cupones medibles y campañas segmentadas a tus clientes
          </p>
        </div>
      </div>

      <Tabs defaultValue="coupons">
        <TabsList>
          <TabsTrigger value="coupons">Cupones</TabsTrigger>
          <TabsTrigger value="campaigns">Campañas</TabsTrigger>
        </TabsList>
        <TabsContent value="coupons" className="mt-4">
          <CouponsTab vendorId={vendor._id} branchId={branch?._id} />
        </TabsContent>
        <TabsContent value="campaigns" className="mt-4">
          <CampaignsTab vendorId={vendor._id} branchId={branch?._id} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function CouponsTab({
  vendorId,
  branchId,
}: {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
}) {
  const coupons = useQuery(api.marketing.listCoupons, { vendorId, branchId });
  const create = useMutation(api.marketing.createCoupon);
  const update = useMutation(api.marketing.updateCoupon);

  const [code, setCode] = useState("");
  const [type, setType] = useState<"percentage" | "fixed">("percentage");
  const [value, setValue] = useState("");
  const [limit, setLimit] = useState("");

  async function handleCreate() {
    if (!code.trim() || !(Number(value) > 0)) {
      toast.error("Completá código y valor");
      return;
    }
    try {
      await create({
        vendorId,
        branchId,
        code,
        discountType: type,
        discountValue: Number(value),
        usageLimit: limit === "" ? undefined : Number(limit),
      });
      setCode("");
      setValue("");
      setLimit("");
      toast.success("Cupón creado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear");
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-4">
          <div className="w-40">
            <label className="text-xs text-muted-foreground">Código</label>
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="VERANO10"
              className="h-10"
            />
          </div>
          <div className="w-36">
            <label className="text-xs text-muted-foreground">Tipo</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as "percentage" | "fixed")}
              className="h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
            >
              <option value="percentage">Porcentaje</option>
              <option value="fixed">Monto fijo</option>
            </select>
          </div>
          <div className="w-28">
            <label className="text-xs text-muted-foreground">
              {type === "percentage" ? "%" : "$"}
            </label>
            <Input
              type="number"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="h-10"
            />
          </div>
          <div className="w-28">
            <label className="text-xs text-muted-foreground">Límite usos</label>
            <Input
              type="number"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              className="h-10"
            />
          </div>
          <Button onClick={handleCreate} className="h-10">
            <Plus className="size-4" /> Crear
          </Button>
        </CardContent>
      </Card>

      {coupons === undefined ? (
        <div className="animate-pulse space-y-2">
          <div className="h-14 rounded-lg bg-muted" />
          <div className="h-14 rounded-lg bg-muted" />
        </div>
      ) : coupons.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Todavía no creaste cupones.
        </p>
      ) : (
        <div className="space-y-2">
          {coupons.map((c) => (
            <div
              key={c._id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-card p-3"
            >
              <Ticket className="size-4 text-primary" />
              <span className="font-mono font-semibold">{c.code}</span>
              <span className="text-sm text-muted-foreground">
                {c.discountType === "percentage"
                  ? `${c.discountValue}%`
                  : money(c.discountValue)}
              </span>
              <span className="text-xs text-muted-foreground">
                {c.redeemedCount} usos
                {c.usageLimit !== undefined ? ` / ${c.usageLimit}` : ""}
              </span>
              <div className="ml-auto flex items-center gap-2">
                <span
                  className="rounded-full px-2 py-0.5 text-xs font-medium"
                  style={
                    c.active
                      ? { backgroundColor: "var(--status-ready-light)", color: "var(--status-ready)" }
                      : { backgroundColor: "var(--muted)", color: "var(--muted-foreground)" }
                  }
                >
                  {c.active ? "Activo" : "Inactivo"}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void update({ couponId: c._id, active: !c.active }).catch(
                      (err) =>
                        toast.error(err instanceof Error ? err.message : "Error"),
                    )
                  }
                >
                  {c.active ? "Desactivar" : "Activar"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const SEGMENT_LABELS: Record<string, string> = {
  all: "Todos los clientes",
  frequency: "Por frecuencia de visitas",
  avg_ticket: "Por ticket promedio",
  consumption: "Por consumo total",
};

function CampaignsTab({
  vendorId,
  branchId,
}: {
  vendorId: Id<"vendors">;
  branchId?: Id<"branches">;
}) {
  const campaigns = useQuery(api.marketing.listCampaigns, { vendorId, branchId });
  const coupons = useQuery(api.marketing.listCoupons, { vendorId, branchId });
  const create = useMutation(api.marketing.createCampaign);
  const send = useMutation(api.marketing.sendCampaign);
  const remove = useMutation(api.marketing.deleteCampaign);

  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [segType, setSegType] = useState<
    "all" | "frequency" | "avg_ticket" | "consumption"
  >("all");
  const [threshold, setThreshold] = useState("");
  const [channels, setChannels] = useState<string[]>(["in_app"]);
  const [couponId, setCouponId] = useState<string>("");

  const segment = {
    type: segType,
    minVisits: segType === "frequency" ? Number(threshold) || 0 : undefined,
    minAvgTicket: segType === "avg_ticket" ? Number(threshold) || 0 : undefined,
    minTotalSpent: segType === "consumption" ? Number(threshold) || 0 : undefined,
  };

  const preview = useQuery(api.marketing.previewAudience, { vendorId, segment });

  function toggleChannel(ch: string) {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch],
    );
  }

  async function handleCreate() {
    if (!name.trim() || !message.trim()) {
      toast.error("Completá nombre y mensaje");
      return;
    }
    if (channels.length === 0) {
      toast.error("Elegí al menos un canal");
      return;
    }
    try {
      await create({
        vendorId,
        branchId,
        name,
        message,
        channels,
        segment,
        couponId: couponId === "" ? undefined : (couponId as Id<"coupons">),
      });
      setName("");
      setMessage("");
      setCouponId("");
      toast.success("Campaña creada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear");
    }
  }

  async function handleSend(id: Id<"campaigns">) {
    try {
      const res = await send({ campaignId: id });
      toast.success(`Enviada a ${res.recipients} destinatarios`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo enviar");
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-3 pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs text-muted-foreground">Nombre</label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="2x1 martes"
                className="h-10"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground">
                Cupón asociado (opcional)
              </label>
              <select
                value={couponId}
                onChange={(e) => setCouponId(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
              >
                <option value="">Sin cupón</option>
                {(coupons ?? [])
                  .filter((c) => c.active)
                  .map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.code}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs text-muted-foreground">Mensaje</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={2}
              placeholder="Escribí el mensaje que verán tus clientes…"
              className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs text-muted-foreground">Segmento</label>
              <select
                value={segType}
                onChange={(e) => setSegType(e.target.value as typeof segType)}
                className="h-10 w-full rounded-lg border border-border bg-card px-2 text-sm"
              >
                {Object.entries(SEGMENT_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {segType !== "all" && (
              <div>
                <label className="text-xs text-muted-foreground">
                  {segType === "frequency"
                    ? "Mínimo de visitas"
                    : segType === "avg_ticket"
                      ? "Ticket promedio mínimo ($)"
                      : "Consumo total mínimo ($)"}
                </label>
                <Input
                  type="number"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  className="h-10"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted-foreground">Canales:</span>
            {[
              { id: "in_app", label: "In-app" },
              { id: "whatsapp", label: "WhatsApp" },
              { id: "sms", label: "SMS" },
            ].map((ch) => (
              <label key={ch.id} className="flex items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={channels.includes(ch.id)}
                  onChange={() => toggleChannel(ch.id)}
                />
                {ch.label}
              </label>
            ))}
            <span className="ml-auto text-xs text-muted-foreground">
              Audiencia estimada:{" "}
              <strong className="text-foreground">{preview?.count ?? "…"}</strong>
            </span>
          </div>

          <p className="text-xs text-muted-foreground">
            WhatsApp y SMS quedan registrados como enviados (integración pendiente).
            In-app se entrega como notificación real a clientes con cuenta.
          </p>

          <Button onClick={handleCreate} className="h-10">
            <Plus className="size-4" /> Crear campaña
          </Button>
        </CardContent>
      </Card>

      {campaigns === undefined ? (
        <div className="animate-pulse space-y-2">
          <div className="h-16 rounded-lg bg-muted" />
        </div>
      ) : campaigns.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Todavía no creaste campañas.
        </p>
      ) : (
        <div className="space-y-2">
          {campaigns.map((c) => (
            <div
              key={c._id}
              className="rounded-lg border border-border bg-card p-3"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium">{c.name}</span>
                <span
                  className="rounded-full px-2 py-0.5 text-xs font-medium"
                  style={
                    c.status === "sent"
                      ? { backgroundColor: "var(--status-ready-light)", color: "var(--status-ready)" }
                      : { backgroundColor: "var(--status-paid-light)", color: "var(--status-paid)" }
                  }
                >
                  {c.status === "sent"
                    ? "Enviada"
                    : c.status === "scheduled"
                      ? "Programada"
                      : "Borrador"}
                </span>
                <div className="ml-auto flex items-center gap-2">
                  {c.status !== "sent" && (
                    <Button size="sm" onClick={() => handleSend(c._id)}>
                      <Send className="size-4" /> Enviar
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void remove({ campaignId: c._id }).catch((err) =>
                        toast.error(err instanceof Error ? err.message : "Error"),
                      )
                    }
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Eliminar campaña"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{c.message}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>{SEGMENT_LABELS[c.segment.type]}</span>
                <span>Canales: {c.channels.join(", ")}</span>
                {c.status === "sent" && (
                  <>
                    <span>{c.recipientsCount ?? 0} enviados</span>
                    <span>{c.conversionsCount ?? 0} conversiones</span>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
