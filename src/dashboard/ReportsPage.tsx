import { useMemo, useState } from "react";
import { useQuery } from "@/lib/convex";
import { useNavigate } from "react-router";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import type { DateRange } from "react-day-picker";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button, buttonVariants } from "@/shared/ui/button";
import { KpiCard } from "@/shared/ui/kpi-card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from "@/shared/ui/popover";
import { Calendar } from "@/shared/ui/calendar";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/shared/ui/chart";
import { cn } from "@/lib/utils";
import { DollarSign, Receipt, CircleCheck, Ban, CalendarDays } from "lucide-react";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";

// ── Helpers ────────────────────────────────────────────────────────────────
const money = (n: number) => `$${Math.round(n).toLocaleString("es")}`;

function formatMin(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const m = Math.floor(totalSec / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function formatPrep(ms: number | null): string {
  if (ms == null) return "—";
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("es", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x.getTime();
};
const endOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x.getTime();
};
const fmtDay = (d: Date) =>
  d.toLocaleDateString("es", { day: "numeric", month: "short" });

function rangeLabel(r: DateRange | undefined): string {
  if (!r?.from) return "Elige fechas";
  if (r.to) return `${fmtDay(r.from)} – ${fmtDay(r.to)}`;
  return fmtDay(r.from);
}

type SessionRow = {
  _id: Id<"vendorSessions">;
  status: "active" | "inactive";
  startedAt: number;
  endedAt?: number;
};

function sessionLabel(s: SessionRow): string {
  const start = new Date(s.startedAt);
  const day = start.toLocaleDateString("es", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const startT = formatTime(s.startedAt);
  const endT = s.endedAt ? formatTime(s.endedAt) : "en curso";
  return `${day} · ${startT}–${endT}`;
}

const chartConfig = {
  ventas: { label: "Ventas", color: "var(--primary)" },
} satisfies ChartConfig;

const SECTION_LABEL =
  "mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const CARD = "rounded-xl border bg-card shadow-rest";

// ── Page ─────────────────────────────────────────────────────────────────────
export function ReportsPage() {
  const navigate = useNavigate();
  const { vendor, branch, isLoading } = useActiveBranch();

  const sessions = useQuery(
    api.sessions.listForVendor,
    vendor ? { vendorId: vendor._id, branchId: branch?._id } : "skip",
  );

  const [scope, setScope] = useState<string>("current");
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  const sessionList = (sessions ?? []) as SessionRow[];
  const activeSession = sessionList.find((s) => s.status === "active") ?? null;
  const pastSessions = sessionList.filter((s) => s.status === "inactive");

  // Resolve the [from, to] window from the selected scope
  const { from, to } = useMemo(() => {
    if (scope === "range") {
      return {
        from: dateRange?.from ? startOfDay(dateRange.from) : undefined,
        to: dateRange?.to
          ? endOfDay(dateRange.to)
          : dateRange?.from
            ? endOfDay(dateRange.from)
            : undefined,
      };
    }
    if (scope === "current") {
      const startOfToday = new Date(
        new Date().toISOString().split("T")[0] + "T00:00:00",
      ).getTime();
      return { from: activeSession?.startedAt ?? startOfToday, to: undefined };
    }
    const s = sessionList.find((x) => x._id === scope);
    return { from: s?.startedAt, to: s?.endedAt };
  }, [scope, dateRange, activeSession, sessionList]);

  const report = useQuery(
    api.reports.sessionReport,
    vendor ? { vendorId: vendor._id, branchId: branch?._id, from, to } : "skip",
  );

  const tips = useQuery(
    api.orderPayments.tipsByGarzon,
    vendor && from !== undefined
      ? {
          vendorId: vendor._id,
          branchId: branch?._id,
          from,
          to: to ?? Date.now(),
        }
      : "skip",
  );

  const kpis = useQuery(
    api.reports.stageKpis,
    vendor ? { vendorId: vendor._id, branchId: branch?._id, from, to } : "skip",
  );

  // Hourly chart data: window from first to last active hour
  const hourData = useMemo(() => {
    const byHour = report?.salesByHour ?? [];
    const active = byHour
      .map((count, hour) => ({ hour, count }))
      .filter((h) => h.count > 0);
    if (active.length === 0) return [];
    const minH = active[0].hour;
    const maxH = active[active.length - 1].hour;
    const out: { label: string; ventas: number }[] = [];
    for (let h = minH; h <= maxH; h++) {
      out.push({ label: `${h}`, ventas: byHour[h] ?? 0 });
    }
    return out;
  }, [report]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="py-12 text-center">
        <h2 className="mb-2 text-xl font-semibold">No tienes un negocio registrado</h2>
        <Button onClick={() => navigate("/dashboard/settings")}>Ir a Ajustes</Button>
      </div>
    );
  }

  const scopeItems: Record<string, string> = {
    current: "Sesión actual",
    ...Object.fromEntries(pastSessions.map((s) => [s._id, sessionLabel(s)])),
    range: "Rango de fechas",
  };

  return (
    <div className="space-y-6">
      {/* Header + filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Reportes</h1>
          <p className="mt-1.5 text-sm text-muted-foreground max-w-prose">
            El desempeño de tus sesiones de pedidos.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={scope} onValueChange={(v) => setScope(v ?? "current")} items={scopeItems}>
            <SelectTrigger className="h-11 w-full sm:w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="current">Sesión actual</SelectItem>
              {pastSessions.map((s) => (
                <SelectItem key={s._id} value={s._id}>
                  {sessionLabel(s)}
                </SelectItem>
              ))}
              <SelectItem value="range">Rango de fechas</SelectItem>
            </SelectContent>
          </Select>
          {scope === "range" && (
            <Popover>
              <PopoverTrigger
                className={cn(
                  buttonVariants({ variant: "outline", size: "touch" }),
                  "justify-start gap-2 font-normal",
                  !dateRange?.from && "text-muted-foreground",
                )}
              >
                <CalendarDays className="size-4" />
                {rangeLabel(dateRange)}
              </PopoverTrigger>
              <PopoverContent align="end" className="p-2">
                <Calendar
                  mode="range"
                  numberOfMonths={2}
                  selected={dateRange}
                  onSelect={setDateRange}
                  defaultMonth={dateRange?.from}
                />
              </PopoverContent>
            </Popover>
          )}
        </div>
      </div>

      {report === undefined ? (
        <div className="flex items-center justify-center py-16">
          <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard
              label="Ventas totales"
              value={money(report.revenue)}
              icon={<DollarSign />}
            />
            <KpiCard
              label="Pedidos"
              value={report.totalOrders}
              sub={`${report.deliveredOrders} entregados · ${report.activeOrders} activos`}
              icon={<Receipt />}
            />
            <KpiCard
              label="Tasa de entregas"
              value={`${Math.round(report.deliveryRate * 100)}%`}
              icon={<CircleCheck />}
            />
            <KpiCard
              label="Canceladas"
              value={report.cancelledOrders}
              critical={report.cancelledOrders > 0}
              icon={<Ban />}
            />
          </div>

          {/* Desempeño de productos */}
          <section>
            <p className={SECTION_LABEL}>Desempeño de productos</p>
            <div className="grid gap-4 lg:grid-cols-3">
              <div className={`${CARD} p-5 lg:col-span-2`}>
                <h2 className="mb-4 text-base font-semibold">Top 5 productos vendidos</h2>
                {report.topProducts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin datos en este rango.</p>
                ) : (
                  <ol className="space-y-2">
                    {report.topProducts.map((p, i) => (
                      <li
                        key={i}
                        className="flex items-center gap-3 rounded-lg border bg-secondary/30 px-3 py-2.5"
                      >
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-muted-foreground tabular-nums">
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {p.name}
                        </span>
                        <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                          {p.quantity} vendidos
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              <div className="grid gap-4">
                <div className={`${CARD} flex flex-col justify-between gap-2 p-5`}>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Ticket promedio
                  </p>
                  <p className="text-3xl font-bold tracking-tight tabular-nums">
                    {money(report.avgTicket)}
                  </p>
                  <p className="text-xs text-muted-foreground">Por pedido entregado.</p>
                </div>
                <div className={`${CARD} flex flex-col justify-between gap-2 p-5`}>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Tiempo de preparación
                  </p>
                  <p className="text-3xl font-bold tracking-tight tabular-nums">
                    {formatPrep(report.avgPrepMs)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Desde que se confirma hasta que está listo.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Ventas recientes */}
          <section>
            <p className={SECTION_LABEL}>Ventas recientes</p>
            <div className={`${CARD} p-5`}>
              {report.recentSales.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">Sin datos</p>
              ) : (
                <ul className="divide-y">
                  {report.recentSales.map((s) => (
                    <li
                      key={s.orderNumber}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span className="min-w-0 truncate text-sm font-medium">
                        #{s.orderNumber} · {s.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="text-sm font-semibold tabular-nums">
                          {money(s.totalAmount)}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatTime(s.at)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* KPIs por etapa (agnóstico al ciclo de vida) */}
          {kpis && kpis.stages.length > 0 && (
            <section>
              <p className={SECTION_LABEL}>Operación por etapa</p>
              <div className="grid gap-4 lg:grid-cols-3">
                <div className={`${CARD} p-5 lg:col-span-2`}>
                  <h2 className="mb-4 text-base font-semibold">
                    Tiempo promedio por etapa
                  </h2>
                  <ul className="space-y-2">
                    {kpis.stages.map((s) => {
                      const isBottleneck =
                        kpis.bottleneck?.stageId === s.stageId;
                      return (
                        <li
                          key={s.stageId}
                          className="flex items-center gap-3 rounded-lg border bg-secondary/30 px-3 py-2.5"
                        >
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">
                            {s.name}
                            {isBottleneck && (
                              <span className="ml-2 rounded-full bg-[var(--status-cancelled-light)] px-2 py-0.5 text-[10px] font-semibold text-[var(--status-cancelled)]">
                                Cuello de botella
                              </span>
                            )}
                          </span>
                          {s.targetMinutes !== undefined && (
                            <span
                              className="text-xs tabular-nums"
                              style={{
                                color:
                                  s.breachRate > 0.25
                                    ? "var(--status-cancelled)"
                                    : "var(--muted-foreground)",
                              }}
                            >
                              {Math.round(s.breachRate * 100)}% sobre umbral
                            </span>
                          )}
                          <span className="shrink-0 text-sm font-semibold tabular-nums">
                            {formatMin(s.avgMs)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="grid gap-4">
                  <div className={`${CARD} flex flex-col justify-between gap-2 p-5`}>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Rotación de mesas
                    </p>
                    <p className="text-3xl font-bold tracking-tight tabular-nums">
                      {kpis.tableMetrics.turnsPerTable}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {kpis.tableMetrics.sessions} sesiones ·{" "}
                      {kpis.tableMetrics.avgSessionMin} min promedio
                    </p>
                  </div>
                  <div className={`${CARD} flex flex-col justify-between gap-2 p-5`}>
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Ticket por mesa
                    </p>
                    <p className="text-3xl font-bold tracking-tight tabular-nums">
                      {money(kpis.tableMetrics.avgTableTicket)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Promedio por sesión de mesa cerrada.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Propinas por garzón */}
          {tips && (tips.rows.length > 0 || tips.unassigned > 0) && (
            <section>
              <p className={SECTION_LABEL}>Propinas por garzón</p>
              <div className={`${CARD} p-5`}>
                <ul className="divide-y">
                  {tips.rows.map((r) => (
                    <li
                      key={r.staffId ?? r.name}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <span className="min-w-0 truncate text-sm font-medium">
                        {r.name}
                        <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                          {r.count} pagos
                        </span>
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {money(r.tips)}
                      </span>
                    </li>
                  ))}
                  {tips.unassigned > 0 && (
                    <li className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="text-sm text-muted-foreground">
                        Sin asignar
                      </span>
                      <span className="shrink-0 text-sm font-semibold tabular-nums">
                        {money(tips.unassigned)}
                      </span>
                    </li>
                  )}
                </ul>
              </div>
            </section>
          )}

          {/* Análisis de tiempo */}
          <section>
            <p className={SECTION_LABEL}>Análisis de tiempo</p>
            <div className={`${CARD} p-5`}>
              <h2 className="mb-4 text-base font-semibold">Ventas por hora</h2>
              {hourData.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin datos</p>
              ) : (
                <ChartContainer config={chartConfig} className="aspect-auto h-[200px] w-full">
                  <AreaChart data={hourData} margin={{ left: 8, right: 8, top: 8 }}>
                    <defs>
                      <linearGradient id="fillVentas" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--color-ventas)" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="var(--color-ventas)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tickMargin={8}
                    />
                    <ChartTooltip
                      cursor={false}
                      content={
                        <ChartTooltipContent
                          labelFormatter={(v) => `${v}:00 h`}
                          indicator="dot"
                        />
                      }
                    />
                    <Area
                      dataKey="ventas"
                      type="monotone"
                      stroke="var(--color-ventas)"
                      strokeWidth={2}
                      fill="url(#fillVentas)"
                      dot={{ fill: "var(--background)", stroke: "var(--color-ventas)", r: 3 }}
                    />
                  </AreaChart>
                </ChartContainer>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
