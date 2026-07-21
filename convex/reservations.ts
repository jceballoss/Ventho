import { query, mutation } from "./_generated/server";
import { v } from "convex/values";
import { requirePermission, requireBranchAccess } from "./authHelpers";

// Valid state transitions for the reservation state machine
const VALID_TRANSITIONS: Record<string, string[]> = {
  confirmed: ["seated", "cancelled", "no_show"],
  seated: ["completed"],
  completed: [], // Terminal state
  cancelled: [], // Terminal state
  no_show: [], // Terminal state
};

export const listByVendorAndDate = query({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    date: v.string(),
  },
  handler: async (ctx, args) => {
    const reservations =
      args.branchId !== undefined
        ? await ctx.db
            .query("reservations")
            .withIndex("byBranch", (q) => q.eq("branchId", args.branchId))
            .filter((q) => q.eq(q.field("date"), args.date))
            .collect()
        : await ctx.db
            .query("reservations")
            .withIndex("byVendor", (q) => q.eq("vendorId", args.vendorId))
            .filter((q) => q.eq(q.field("date"), args.date))
            .collect();

    // Sort by time ascending
    reservations.sort((a, b) => a.time.localeCompare(b.time));

    return reservations;
  },
});

export const create = mutation({
  args: {
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    tableId: v.optional(v.id("tables")),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    partySize: v.number(),
    date: v.string(),
    time: v.string(),
    notes: v.optional(v.string()),
    source: v.union(v.literal("app"), v.literal("phone"), v.literal("walk_in")),
  },
  handler: async (ctx, args) => {
    let effectiveVendorId = args.vendorId;

    if (args.branchId !== undefined) {
      const { branch } = await requireBranchAccess(ctx, args.branchId, "reservations.manage");
      effectiveVendorId = branch.vendorId;
    } else {
      await requirePermission(ctx, args.vendorId, "reservations.manage");
    }

    // If a table is assigned, validate its state
    const warnings: string[] = [];

    if (args.tableId) {
      const table = await ctx.db.get(args.tableId);
      if (table === null) {
        throw new Error("Table not found");
      }

      // Block reservation if table has an active session (occupied)
      if (table.status === "occupied") {
        throw new Error("La mesa está ocupada en este momento");
      }

      // Warn if table is already reserved
      if (table.status === "reserved") {
        warnings.push("La mesa ya tiene una reserva existente");
      }

      // Set table to reserved if it was available
      if (table.status === "available") {
        await ctx.db.patch(args.tableId, { status: "reserved" });
      }
    }

    const reservationId = await ctx.db.insert("reservations", {
      vendorId: effectiveVendorId,
      branchId: args.branchId,
      tableId: args.tableId,
      customerName: args.customerName,
      customerPhone: args.customerPhone,
      partySize: args.partySize,
      date: args.date,
      time: args.time,
      status: "confirmed",
      notes: args.notes,
      source: args.source,
    });

    return { reservationId, warnings };
  },
});

export const updateStatus = mutation({
  args: {
    reservationId: v.id("reservations"),
    status: v.union(
      v.literal("seated"),
      v.literal("completed"),
      v.literal("cancelled"),
      v.literal("no_show"),
    ),
  },
  handler: async (ctx, args) => {
    const reservation = await ctx.db.get(args.reservationId);
    if (reservation === null) {
      throw new Error("Reservation not found");
    }

    if (reservation.branchId !== undefined) {
      await requireBranchAccess(ctx, reservation.branchId, "reservations.manage");
    } else {
      await requirePermission(ctx, reservation.vendorId, "reservations.manage");
    }

    // Validate state transition
    const allowedTransitions = VALID_TRANSITIONS[reservation.status];
    if (!allowedTransitions || !allowedTransitions.includes(args.status)) {
      throw new Error(
        `No se puede cambiar de "${reservation.status}" a "${args.status}"`,
      );
    }

    // Special rule: no_show only allowed if >30min past reservation time
    if (args.status === "no_show") {
      const reservationDateTime = new Date(
        `${reservation.date}T${reservation.time}:00`,
      );
      const now = new Date();
      const minutesSinceReservation =
        (now.getTime() - reservationDateTime.getTime()) / 60000;

      if (minutesSinceReservation < 30) {
        throw new Error(
          "No se puede marcar como 'no presentado' antes de 30 minutos de la hora de reserva",
        );
      }
    }

    // Transition to seated: set table to occupied
    if (args.status === "seated" && reservation.tableId) {
      const table = await ctx.db.get(reservation.tableId);
      if (table !== null && table.status !== "occupied") {
        await ctx.db.patch(reservation.tableId, { status: "occupied" });
      }
    }

    // Transition to completed or cancelled or no_show: free the table
    if (
      (args.status === "completed" || args.status === "cancelled" || args.status === "no_show") &&
      reservation.tableId
    ) {
      const table = await ctx.db.get(reservation.tableId);
      if (table !== null) {
        // Only free if currently reserved or occupied by this reservation
        if (table.status === "reserved" || table.status === "occupied") {
          await ctx.db.patch(reservation.tableId, { status: "available" });
        }
      }
    }

    await ctx.db.patch(args.reservationId, { status: args.status });
  },
});

export const update = mutation({
  args: {
    reservationId: v.id("reservations"),
    tableId: v.optional(v.id("tables")),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    partySize: v.number(),
    date: v.string(),
    time: v.string(),
    notes: v.optional(v.string()),
    source: v.union(v.literal("app"), v.literal("phone"), v.literal("walk_in")),
  },
  handler: async (ctx, args) => {
    const reservation = await ctx.db.get(args.reservationId);
    if (reservation === null) {
      throw new Error("Reservation not found");
    }

    if (reservation.branchId !== undefined) {
      await requireBranchAccess(ctx, reservation.branchId, "reservations.manage");
    } else {
      await requirePermission(ctx, reservation.vendorId, "reservations.manage");
    }

    // Only allow editing confirmed reservations
    if (reservation.status !== "confirmed") {
      throw new Error("Solo se pueden editar reservas confirmadas");
    }

    const warnings: string[] = [];

    // Handle table assignment changes
    if (args.tableId && args.tableId !== reservation.tableId) {
      const table = await ctx.db.get(args.tableId);
      if (table === null) {
        throw new Error("Table not found");
      }

      if (table.status === "occupied") {
        throw new Error("La mesa está ocupada en este momento");
      }

      if (table.status === "reserved") {
        warnings.push("La mesa ya tiene una reserva existente");
      }

      // Free previous table if any
      if (reservation.tableId) {
        const prevTable = await ctx.db.get(reservation.tableId);
        if (prevTable !== null && prevTable.status === "reserved") {
          await ctx.db.patch(reservation.tableId, { status: "available" });
        }
      }

      // Set new table to reserved
      if (table.status === "available") {
        await ctx.db.patch(args.tableId, { status: "reserved" });
      }
    }

    const { reservationId, ...fields } = args;
    await ctx.db.patch(reservationId, fields);

    return { warnings };
  },
});

export const cancel = mutation({
  args: {
    reservationId: v.id("reservations"),
  },
  handler: async (ctx, args) => {
    const reservation = await ctx.db.get(args.reservationId);
    if (reservation === null) {
      throw new Error("Reservation not found");
    }

    if (reservation.branchId !== undefined) {
      await requireBranchAccess(ctx, reservation.branchId, "reservations.manage");
    } else {
      await requirePermission(ctx, reservation.vendorId, "reservations.manage");
    }

    await ctx.db.patch(args.reservationId, { status: "cancelled" });

    // Free the table if one was assigned
    if (reservation.tableId) {
      const table = await ctx.db.get(reservation.tableId);
      if (table !== null && (table.status === "reserved" || table.status === "occupied")) {
        await ctx.db.patch(reservation.tableId, { status: "available" });
      }
    }
  },
});
