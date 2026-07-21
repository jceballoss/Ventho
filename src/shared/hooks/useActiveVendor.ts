import { useActiveBranch } from "@/shared/hooks/useActiveBranch";

/**
 * The current user's active vendor. Thin wrapper over useActiveBranch for
 * productora pages and legacy call sites that only need the vendor.
 */
export function useActiveVendor() {
  const { vendor, vendors, isLoading } = useActiveBranch();
  return {
    vendor,
    vendors,
    isLoading,
  };
}
