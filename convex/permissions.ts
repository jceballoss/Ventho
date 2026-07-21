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

export type VendorRole = string; // "owner", "manager", "staff" — extensible

export type VendorType =
  | "productora"
  | "local"
  | "restaurante";

const OWNER_PERMISSIONS: VendorAction[] = [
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
 * Returns true if the given staff role is allowed to perform the action
 * on a vendor of the given type.
 *
 * Architecture pass: only "owner" has permissions.
 * Future roles (manager, staff) will be added here.
 */
export function canPerform(
  role: VendorRole,
  _vendorType: VendorType,
  action: VendorAction,
): boolean {
  if (role === "owner") return OWNER_PERMISSIONS.includes(action);
  return false;
}
