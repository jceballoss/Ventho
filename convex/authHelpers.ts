import type { DatabaseReader } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { canPerform, type VendorAction, type VendorType } from "./permissions";

// --- Types ---

export type AuthUser = {
  user: Doc<"users">;
  identity: { tokenIdentifier: string; name?: string; email?: string };
};

type AuthContext = {
  db: DatabaseReader;
  auth: { getUserIdentity: () => Promise<{ tokenIdentifier: string; name?: string; email?: string; subject: string; issuer: string } | null> };
};

export type PermissionResult = {
  user: Doc<"users">;
  staff: Doc<"staff"> | null;
  vendor: Doc<"vendors">;
};

export type BranchPermissionResult = PermissionResult & {
  branch: Doc<"branches">;
};

// --- Helpers ---

/**
 * Resolve the current authenticated user from the Convex identity.
 * Returns null if not authenticated or no matching user document.
 */
export async function getAuthUser(ctx: AuthContext): Promise<AuthUser | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity === null) return null;

  const user = await ctx.db
    .query("users")
    .withIndex("byExternalId", (q) => q.eq("externalId", identity.tokenIdentifier))
    .unique();

  if (user === null) return null;
  return { user, identity };
}

/**
 * Get the staff membership record for a user+vendor pair.
 * Returns null if the user is not a staff member of this vendor.
 */
export async function getStaffMembership(
  ctx: AuthContext,
  userId: Id<"users">,
  vendorId: Id<"vendors">,
): Promise<Doc<"staff"> | null> {
  return await ctx.db
    .query("staff")
    .withIndex("byUserAndVendor", (q) =>
      q.eq("userId", userId).eq("vendorId", vendorId),
    )
    .unique();
}

/**
 * Authorize the current user to perform an action on a vendor.
 *
 * Flow:
 * 1. Platform admin → pass (bypass all checks).
 * 2. Vendor staff member → check permission matrix.
 * 3. Otherwise → throw "Not authorized".
 *
 * Throws an Error if the user is not authorized.
 */
export async function requirePermission(
  ctx: AuthContext,
  vendorId: Id<"vendors">,
  action: VendorAction,
): Promise<PermissionResult> {
  const auth = await getAuthUser(ctx);
  if (auth === null) throw new Error("Not authenticated");

  const { user } = auth;

  // Platform admin bypasses all checks
  if (user.isPlatformAdmin) {
    const vendor = await ctx.db.get(vendorId);
    if (vendor === null) throw new Error("Vendor not found");
    return { user, staff: null, vendor };
  }

  const vendor = await ctx.db.get(vendorId);
  if (vendor === null) throw new Error("Vendor not found");

  // Check staff membership
  const staff = await getStaffMembership(ctx, user._id, vendorId);
  if (staff === null) {
    throw new Error("Not authorized");
  }

  const vendorType = vendor.vendorType as VendorType;
  if (!canPerform(staff.role, vendorType, action)) {
    throw new Error("Insufficient permissions");
  }

  return { user, staff, vendor };
}

/**
 * Returns branches the current user can access for a vendor.
 * - Platform admin / owner → all active branches (includeInactive can show inactive too)
 * - Other staff → only branches with a branchStaff assignment
 */
export async function getAccessibleBranches(
  ctx: AuthContext,
  vendorId: Id<"vendors">,
  opts?: { includeInactive?: boolean },
): Promise<Doc<"branches">[]> {
  const auth = await getAuthUser(ctx);
  if (auth === null) return [];

  const allBranches = await ctx.db
    .query("branches")
    .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
    .collect();

  const filtered = opts?.includeInactive
    ? allBranches
    : allBranches.filter((b) => b.active);

  if (auth.user.isPlatformAdmin) {
    return filtered;
  }

  const staff = await getStaffMembership(ctx, auth.user._id, vendorId);
  if (staff === null) return [];

  if (staff.role === "owner") {
    return filtered;
  }

  const assignments = await ctx.db
    .query("branchStaff")
    .withIndex("byStaff", (q) => q.eq("staffId", staff._id))
    .collect();

  const assignedIds = new Set(assignments.map((a) => a.branchId));
  return filtered.filter((b) => assignedIds.has(b._id));
}

/**
 * Authorize the current user to perform an action on a specific branch.
 * Requires vendor-level permission AND branch access (owners see all).
 */
export async function requireBranchAccess(
  ctx: AuthContext,
  branchId: Id<"branches">,
  action: VendorAction,
): Promise<BranchPermissionResult> {
  const branch = await ctx.db.get(branchId);
  if (branch === null) throw new Error("Branch not found");

  const result = await requirePermission(ctx, branch.vendorId, action);

  // Platform admin and owners have implicit access to every branch.
  if (result.user.isPlatformAdmin || result.staff?.role === "owner") {
    return { ...result, branch };
  }

  if (result.staff === null) {
    throw new Error("Not authorized");
  }

  const assignment = await ctx.db
    .query("branchStaff")
    .withIndex("byStaffAndBranch", (q) =>
      q.eq("staffId", result.staff!._id).eq("branchId", branchId),
    )
    .unique();

  if (assignment === null) {
    throw new Error("Not authorized for this branch");
  }

  return { ...result, branch };
}

/**
 * Resolve a branch for a vendor. If branchId is provided, validate it belongs
 * to the vendor. Otherwise return the principal (or first) active branch.
 */
export async function resolveBranchForVendor(
  ctx: AuthContext,
  vendorId: Id<"vendors">,
  branchId?: Id<"branches">,
): Promise<Doc<"branches"> | null> {
  if (branchId !== undefined) {
    const branch = await ctx.db.get(branchId);
    if (branch === null || branch.vendorId !== vendorId) {
      throw new Error("Branch not found for this vendor");
    }
    return branch;
  }

  const branches = await ctx.db
    .query("branches")
    .withIndex("byVendor", (q) => q.eq("vendorId", vendorId))
    .collect();

  const active = branches.filter((b) => b.active);
  if (active.length === 0) return null;

  return active.find((b) => b.slug === "principal") ?? active[0];
}
