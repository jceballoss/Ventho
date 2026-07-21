import {
  createContext,
  use,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@/lib/convex";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";

type ActiveBranchContextValue = {
  vendor: Doc<"vendors"> | undefined;
  vendors: Doc<"vendors">[] | undefined;
  branch: Doc<"branches"> | undefined;
  branches: Doc<"branches">[] | undefined;
  setActiveBranch: (branchId: Id<"branches">) => void;
  isLoading: boolean;
};

const ActiveBranchContext = createContext<ActiveBranchContextValue | null>(null);

function storageKey(vendorId: Id<"vendors">): string {
  return `ventho:activeBranch:${vendorId}`;
}

function readStoredBranchId(vendorId: Id<"vendors">): Id<"branches"> | null {
  try {
    const raw = localStorage.getItem(storageKey(vendorId));
    return raw ? (raw as Id<"branches">) : null;
  } catch {
    return null;
  }
}

function writeStoredBranchId(
  vendorId: Id<"vendors">,
  branchId: Id<"branches">,
): void {
  try {
    localStorage.setItem(storageKey(vendorId), branchId);
  } catch {
    // ignore quota / private mode
  }
}

function resolveBranch(
  branches: Doc<"branches">[] | undefined,
  preferredId: Id<"branches"> | null,
  storedId: Id<"branches"> | null,
): Doc<"branches"> | undefined {
  if (!branches || branches.length === 0) return undefined;

  if (preferredId) {
    const preferred = branches.find((b) => b._id === preferredId);
    if (preferred) return preferred;
  }

  if (storedId) {
    const stored = branches.find((b) => b._id === storedId);
    if (stored) return stored;
  }

  return branches.find((b) => b.slug === "principal") ?? branches[0];
}

export function ActiveBranchProvider({ children }: { children: ReactNode }) {
  const vendors = useQuery(api.vendors.getMyVendors);
  const vendor = vendors?.[0];

  const branches = useQuery(
    api.branches.listForVendor,
    vendor
      ? { vendorId: vendor._id, includeInactive: false }
      : "skip",
  );

  // Explicit user selection; null means "use stored / default".
  const [selectedBranchId, setSelectedBranchId] = useState<
    Id<"branches"> | null
  >(null);

  const storedBranchId = vendor ? readStoredBranchId(vendor._id) : null;

  const branch = useMemo(
    () => resolveBranch(branches, selectedBranchId, storedBranchId),
    [branches, selectedBranchId, storedBranchId],
  );

  const setActiveBranch = useCallback(
    (branchId: Id<"branches">) => {
      setSelectedBranchId(branchId);
      if (vendor) {
        writeStoredBranchId(vendor._id, branchId);
      }
    },
    [vendor],
  );

  const value = useMemo<ActiveBranchContextValue>(
    () => ({
      vendor,
      vendors,
      branch,
      branches,
      setActiveBranch,
      isLoading:
        vendors === undefined ||
        (vendor !== undefined &&
          vendor.vendorType !== "productora" &&
          branches === undefined),
    }),
    [vendor, vendors, branch, branches, setActiveBranch],
  );

  return (
    <ActiveBranchContext value={value}>{children}</ActiveBranchContext>
  );
}

/**
 * Active vendor + branch for the dashboard. Must be used under ActiveBranchProvider.
 * Falls back to vendor-only loading when used outside (e.g. onboarding).
 */
// eslint-disable-next-line react-refresh/only-export-components -- hook colocated with provider
export function useActiveBranch(): ActiveBranchContextValue {
  const ctx = use(ActiveBranchContext);
  const vendors = useQuery(api.vendors.getMyVendors);

  if (ctx !== null) return ctx;

  // Fallback when provider is not mounted (onboarding, productora pages).
  return {
    vendor: vendors?.[0],
    vendors,
    branch: undefined,
    branches: undefined,
    setActiveBranch: () => {},
    isLoading: vendors === undefined,
  };
}
