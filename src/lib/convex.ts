/**
 * Central Convex React re-export.
 *
 * Re-exports everything from `convex/react`, but overrides the query hooks with
 * the cache-aware versions from `convex-helpers`. These keep a query's
 * subscription warm for a TTL after the last component unmounts (see
 * `ConvexQueryCacheProvider` in `main.tsx`), so navigating back to a screen
 * resolves instantly instead of re-fetching.
 *
 * Import Convex hooks from here (`@/lib/convex`) instead of `convex/react`.
 */
export * from "convex/react";
export {
  useQuery,
  useQueries,
  usePaginatedQuery,
} from "convex-helpers/react/cache";
