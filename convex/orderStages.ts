import { query, mutation } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { requireBranchAccess, resolveBranchForVendor } from "./authHelpers";

// --- Types ---

export type SystemBucket =
  | "created"
  | "paid"
  | "in_preparation"
  | "ready"
  | "picked_up"
  | "cancelled";

export type StageRole =
  | "system"
  | "caja"
  | "cocina"
  | "garzon"
  | "admin"
  | "any";

type StageTemplateEntry = {
  name: string;
  role: StageRole;
  systemBucket: SystemBucket;
  isRequired: boolean;
  consumesInventory: boolean;
  targetMinutes?: number;
};

/**
 * Plantilla por defecto editable del ciclo de vida de la orden.
 * El comercio la ajusta desde Ajustes (renombrar, reordenar, quitar/agregar,
 * rol responsable, tiempo objetivo, obligatoria/saltable). Cada etapa lleva un
 * `systemBucket` que ancla la semántica de pago/stats/notificaciones.
 */
export const DEFAULT_STAGE_TEMPLATE: StageTemplateEntry[] = [
  {
    name: "Pendiente de pago",
    role: "caja",
    systemBucket: "created",
    isRequired: true,
    consumesInventory: false,
  },
  {
    name: "Pagado",
    role: "caja",
    systemBucket: "paid",
    isRequired: true,
    consumesInventory: false,
  },
  {
    name: "Recibido en cocina",
    role: "cocina",
    systemBucket: "in_preparation",
    isRequired: true,
    consumesInventory: true,
    targetMinutes: 5,
  },
  {
    name: "En preparación",
    role: "cocina",
    systemBucket: "in_preparation",
    isRequired: true,
    consumesInventory: false,
    targetMinutes: 20,
  },
  {
    name: "Listo",
    role: "cocina",
    systemBucket: "ready",
    isRequired: true,
    consumesInventory: false,
  },
  {
    name: "Entregado",
    role: "garzon",
    systemBucket: "picked_up",
    isRequired: true,
    consumesInventory: false,
    targetMinutes: 10,
  },
  {
    name: "Cerrado",
    role: "caja",
    systemBucket: "picked_up",
    isRequired: false,
    consumesInventory: false,
  },
  // Etapa de cancelación (fuera del flujo lineal; siempre disponible con permiso).
  {
    name: "Cancelado",
    role: "admin",
    systemBucket: "cancelled",
    isRequired: false,
    consumesInventory: false,
  },
];

// --- Pure helpers (reusable from orders.ts / mercadopago.ts) ---

/** Etapas del flujo lineal (activas, excluyendo cancelación), ordenadas. */
export function flowStages(stages: Doc<"orderStages">[]): Doc<"orderStages">[] {
  return stages
    .filter((s) => s.active && s.systemBucket !== "cancelled")
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/** Primera etapa del flujo (donde nacen las órdenes nuevas). */
export function initialStage(
  stages: Doc<"orderStages">[],
): Doc<"orderStages"> | null {
  const flow = flowStages(stages);
  return flow[0] ?? null;
}

/** Etapa de cancelación activa (si existe). */
export function cancellationStage(
  stages: Doc<"orderStages">[],
): Doc<"orderStages"> | null {
  return (
    stages.find((s) => s.active && s.systemBucket === "cancelled") ?? null
  );
}

/**
 * Etapas a las que se puede avanzar desde `current`: cualquier etapa posterior,
 * pero sin saltarse una etapa obligatoria intermedia (se debe pasar por ellas).
 */
export function allowedNextStages(
  stages: Doc<"orderStages">[],
  current: Doc<"orderStages">,
): Doc<"orderStages">[] {
  const flow = flowStages(stages);
  const forward = flow.filter((s) => s.sortOrder > current.sortOrder);
  const result: Doc<"orderStages">[] = [];
  for (const candidate of forward) {
    const requiredBetween = forward.some(
      (s) =>
        s.isRequired &&
        s.sortOrder > current.sortOrder &&
        s.sortOrder < candidate.sortOrder,
    );
    if (!requiredBetween) result.push(candidate);
  }
  return result;
}

/** Etapa activa cuyo bucket coincide (prefiere la obligatoria de menor orden). */
export function stageForBucket(
  stages: Doc<"orderStages">[],
  bucket: SystemBucket,
): Doc<"orderStages"> | null {
  const matches = stages
    .filter((s) => s.active && s.systemBucket === bucket)
    .sort((a, b) => {
      if (a.isRequired !== b.isRequired) return a.isRequired ? -1 : 1;
      return a.sortOrder - b.sortOrder;
    });
  return matches[0] ?? null;
}

// --- DB helpers ---

/**
 * Carga las etapas configuradas para un comercio, resolviendo por sucursal
 * primero (si la sucursal tiene su propio set) y cayendo a las del vendor.
 */
export async function loadStages(
  ctx: QueryCtx | MutationCtx,
  vendorId: Id<"vendors">,
  branchId?: Id<"branches">,
): Promise<Doc<"orderStages">[]> {
  if (branchId !== undefined) {
    const branchStages = await ctx.db
      .query("orderStages")
      .withIndex("byBranch", (q) => q.eq("branchId", branchId))
      .collect();
    if (branchStages.some((s) => s.active)) return branchStages;
  }
  // Etapas a nivel vendor (branchId indefinido).
  const vendorStages = await ctx.db
    .query("orderStages")
    .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
    .collect();
  return vendorStages.filter((s) => s.branchId === undefined);
}

/**
 * Garantiza que exista un set de etapas para el comercio; si no hay ninguna,
 * siembra la plantilla por defecto a nivel vendor. Devuelve las etapas activas.
 */
export async function ensureStages(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  branchId?: Id<"branches">,
): Promise<Doc<"orderStages">[]> {
  const existing = await loadStages(ctx, vendorId, branchId);
  if (existing.some((s) => s.active)) return existing;
  await seedDefaultStages(ctx, vendorId, undefined);
  return await loadStages(ctx, vendorId, branchId);
}

/** Siembra la plantilla por defecto para un comercio (idempotente por vendor). */
export async function seedDefaultStages(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  branchId: Id<"branches"> | undefined,
): Promise<void> {
  const existing = await ctx.db
    .query("orderStages")
    .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
    .collect();
  const scoped = existing.filter((s) => s.branchId === branchId);
  if (scoped.length > 0) return; // ya tiene etapas
  let sortOrder = 0;
  for (const entry of DEFAULT_STAGE_TEMPLATE) {
    await ctx.db.insert("orderStages", {
      vendorId,
      branchId,
      name: entry.name,
      sortOrder: sortOrder++,
      role: entry.role,
      targetMinutes: entry.targetMinutes,
      isRequired: entry.isRequired,
      systemBucket: entry.systemBucket,
      consumesInventory: entry.consumesInventory,
      active: true,
    });
  }
}

/** Devuelve el id de etapa para un bucket dado, sembrando defaults si hace falta. */
export async function stageIdForBucket(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  branchId: Id<"branches"> | undefined,
  bucket: SystemBucket,
): Promise<{ stageId: Id<"orderStages">; stageName: string } | null> {
  const stages = await ensureStages(ctx, vendorId, branchId);
  const stage = stageForBucket(stages, bucket);
  if (stage === null) return null;
  return { stageId: stage._id, stageName: stage.name };
}

/**
 * ¿El comercio tiene órdenes activas (no terminales)? Bloquea la edición del
 * ciclo de vida mientras haya órdenes en curso con la configuración anterior.
 */
export async function countActiveOrders(
  ctx: QueryCtx | MutationCtx,
  vendorId: Id<"vendors">,
  branchId?: Id<"branches">,
): Promise<number> {
  const nonTerminal: SystemBucket[] = [
    "created",
    "paid",
    "in_preparation",
    "ready",
  ];
  let total = 0;
  for (const bucket of nonTerminal) {
    const rows =
      branchId !== undefined
        ? await ctx.db
            .query("orders")
            .withIndex("byBranchAndStatus", (q) =>
              q.eq("branchId", branchId).eq("status", bucket),
            )
            .collect()
        : await ctx.db
            .query("orders")
            .withIndex("byVendorAndStatus", (q) =>
              q.eq("vendorId", vendorId).eq("status", bucket),
            )
            .collect();
    total += rows.length;
  }
  return total;
}

// --- Convex functions ---

export const listForVendor = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const stages = await loadStages(ctx, args.vendorId, args.branchId);
    return stages
      .filter((s) => s.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  },
});

export const hasActiveOrders = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
  },
  handler: async (ctx, args) => {
    const count = await countActiveOrders(ctx, args.vendorId, args.branchId);
    return { count, blocked: count > 0 };
  },
});

async function assertEditable(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
): Promise<void> {
  const branch = await resolveBranchForVendor(ctx, vendorId, undefined);
  if (branch !== null) {
    await requireBranchAccess(ctx, branch._id, "settings.manage");
  }
  const count = await countActiveOrders(ctx, vendorId);
  if (count > 0) {
    throw new Error(
      `No podés editar las etapas mientras haya ${count} pedido(s) en curso. Cerrá o cancelá los pedidos activos primero.`,
    );
  }
}

export const seedDefaults = mutation({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    await requireBranchAccessForVendor(ctx, args.vendorId, "settings.manage");
    await seedDefaultStages(ctx, args.vendorId, undefined);
  },
});

async function requireBranchAccessForVendor(
  ctx: MutationCtx,
  vendorId: Id<"vendors">,
  action: "settings.manage",
): Promise<void> {
  const branch = await resolveBranchForVendor(ctx, vendorId, undefined);
  if (branch !== null) {
    await requireBranchAccess(ctx, branch._id, action);
  }
}

export const createStage = mutation({
  args: {
    vendorId: v.id("vendors"),
    name: v.string(),
    role: v.union(
      v.literal("system"),
      v.literal("caja"),
      v.literal("cocina"),
      v.literal("garzon"),
      v.literal("admin"),
      v.literal("any"),
    ),
    systemBucket: v.union(
      v.literal("created"),
      v.literal("paid"),
      v.literal("in_preparation"),
      v.literal("ready"),
      v.literal("picked_up"),
      v.literal("cancelled"),
    ),
    isRequired: v.boolean(),
    consumesInventory: v.optional(v.boolean()),
    targetMinutes: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await assertEditable(ctx, args.vendorId);
    const stages = await loadStages(ctx, args.vendorId);
    const maxOrder = stages.reduce(
      (max, s) => (s.systemBucket !== "cancelled" ? Math.max(max, s.sortOrder) : max),
      -1,
    );
    return await ctx.db.insert("orderStages", {
      vendorId: args.vendorId,
      branchId: undefined,
      name: args.name.trim(),
      sortOrder: maxOrder + 1,
      role: args.role,
      systemBucket: args.systemBucket,
      isRequired: args.isRequired,
      consumesInventory: args.consumesInventory ?? false,
      targetMinutes: args.targetMinutes,
      active: true,
    });
  },
});

export const updateStage = mutation({
  args: {
    stageId: v.id("orderStages"),
    name: v.optional(v.string()),
    role: v.optional(
      v.union(
        v.literal("system"),
        v.literal("caja"),
        v.literal("cocina"),
        v.literal("garzon"),
        v.literal("admin"),
        v.literal("any"),
      ),
    ),
    isRequired: v.optional(v.boolean()),
    consumesInventory: v.optional(v.boolean()),
    targetMinutes: v.optional(v.union(v.number(), v.null())),
  },
  handler: async (ctx, args) => {
    const stage = await ctx.db.get(args.stageId);
    if (stage === null) throw new Error("Etapa no encontrada");
    await assertEditable(ctx, stage.vendorId);
    const patch: Partial<Doc<"orderStages">> = {};
    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.role !== undefined) patch.role = args.role;
    if (args.isRequired !== undefined) patch.isRequired = args.isRequired;
    if (args.consumesInventory !== undefined)
      patch.consumesInventory = args.consumesInventory;
    if (args.targetMinutes !== undefined)
      patch.targetMinutes =
        args.targetMinutes === null ? undefined : args.targetMinutes;
    await ctx.db.patch(args.stageId, patch);
  },
});

export const reorderStages = mutation({
  args: {
    vendorId: v.id("vendors"),
    orderedStageIds: v.array(v.id("orderStages")),
  },
  handler: async (ctx, args) => {
    await assertEditable(ctx, args.vendorId);
    let sortOrder = 0;
    for (const stageId of args.orderedStageIds) {
      const stage = await ctx.db.get(stageId);
      if (stage === null || stage.vendorId !== args.vendorId) continue;
      await ctx.db.patch(stageId, { sortOrder: sortOrder++ });
    }
  },
});

export const removeStage = mutation({
  args: { stageId: v.id("orderStages") },
  handler: async (ctx, args) => {
    const stage = await ctx.db.get(args.stageId);
    if (stage === null) throw new Error("Etapa no encontrada");
    await assertEditable(ctx, stage.vendorId);
    // Soft-delete para preservar reportes históricos.
    await ctx.db.patch(args.stageId, { active: false });
  },
});

export const resetToDefault = mutation({
  args: { vendorId: v.id("vendors") },
  handler: async (ctx, args) => {
    await assertEditable(ctx, args.vendorId);
    const existing = await ctx.db
      .query("orderStages")
      .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
      .collect();
    for (const s of existing.filter((s) => s.branchId === undefined)) {
      await ctx.db.patch(s._id, { active: false });
    }
    // Reinsertar plantilla fresca.
    let sortOrder = 0;
    for (const entry of DEFAULT_STAGE_TEMPLATE) {
      await ctx.db.insert("orderStages", {
        vendorId: args.vendorId,
        branchId: undefined,
        name: entry.name,
        sortOrder: sortOrder++,
        role: entry.role,
        targetMinutes: entry.targetMinutes,
        isRequired: entry.isRequired,
        systemBucket: entry.systemBucket,
        consumesInventory: entry.consumesInventory,
        active: true,
      });
    }
  },
});
