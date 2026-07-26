/**
 * Permission matrix for multi-tenant staff roles.
 *
 * Platform admins bypass this matrix entirely — checked in authHelpers.
 * This module defines which actions each vendor-level role can perform.
 */

export type VendorAction =
  | "orders.manage"
  | "orders.view"
  | "menu.manage"
  | "promotions.manage"
  | "stock.manage"
  | "sessions.manage"
  | "tables.manage"
  | "reservations.manage"
  | "reports.view"
  | "settings.manage"
  | "staff.manage"
  | "branches.manage"
  | "vendor.update"
  | "vendor.delete"
  // productora-specific
  | "events.manage"
  | "proveedores.manage"
  | "licitaciones.manage";

// Roles operativos del comercio (RBAC). "staff" se mantiene como alias legacy
// de "manager" para compatibilidad con invitaciones antiguas.
export type VendorRole = string;

export type VendorType =
  | "productora"
  | "local"
  | "restaurante";

export const ALL_ACTIONS: VendorAction[] = [
  "orders.manage",
  "orders.view",
  "menu.manage",
  "promotions.manage",
  "stock.manage",
  "sessions.manage",
  "tables.manage",
  "reservations.manage",
  "reports.view",
  "settings.manage",
  "staff.manage",
  "branches.manage",
  "vendor.update",
  "vendor.delete",
  "events.manage",
  "proveedores.manage",
  "licitaciones.manage",
];

/**
 * Matriz de permisos por rol.
 * - owner: todo.
 * - admin: todo salvo eliminar el negocio.
 * - manager: operación completa (sin ajustes globales, staff ni sucursales).
 * - garzon: pedidos + mesas + reservas (su sala).
 * - cocina: ver y avanzar pedidos (KDS).
 * - caja: pedidos, cobros/cierre, sesiones y reportes.
 */
const ROLE_PERMISSIONS: Record<string, VendorAction[]> = {
  owner: ALL_ACTIONS,
  admin: ALL_ACTIONS.filter((a) => a !== "vendor.delete"),
  manager: [
    "orders.manage",
    "orders.view",
    "menu.manage",
    "promotions.manage",
    "stock.manage",
    "sessions.manage",
    "tables.manage",
    "reservations.manage",
    "reports.view",
    "events.manage",
    "proveedores.manage",
    "licitaciones.manage",
  ],
  garzon: [
    "orders.manage",
    "orders.view",
    "tables.manage",
    "reservations.manage",
  ],
  cocina: ["orders.manage", "orders.view"],
  caja: [
    "orders.manage",
    "orders.view",
    "sessions.manage",
    "reports.view",
  ],
};

/**
 * Returns true if the given staff role is allowed to perform the action
 * on a vendor of the given type.
 */
export function canPerform(
  role: VendorRole,
  _vendorType: VendorType,
  action: VendorAction,
): boolean {
  // Alias legacy: "staff" se comporta como "manager".
  const normalized = role === "staff" ? "manager" : role;
  const perms = ROLE_PERMISSIONS[normalized];
  if (perms === undefined) return false;
  return perms.includes(action);
}

/** Lista de roles asignables desde la UI de invitaciones. */
export const ASSIGNABLE_ROLES = [
  "admin",
  "manager",
  "garzon",
  "cocina",
  "caja",
] as const;
