import { useConvex } from "convex/react";
import { useCallback } from "react";
import type { FunctionArgs, FunctionReference } from "convex/server";

/**
 * Imperatively warms the Convex client cache for a query so the destination
 * screen resolves instantly.
 *
 * Convex keeps a query subscribed while at least one listener is attached. We
 * open a short-lived subscription (on pointer-down / hover) and release it after
 * a few seconds — long enough for the navigated screen's `useQuery` to take
 * over the same `(query, args)` subscription (Convex dedupes it) before it drops.
 */
export function usePrefetchQuery() {
  const convex = useConvex();

  return useCallback(
    <Query extends FunctionReference<"query">>(
      query: Query,
      args: FunctionArgs<Query>,
    ) => {
      const watch = convex.watchQuery(query, args);
      // Already loaded (or currently warm) — nothing to prefetch.
      try {
        if (watch.localQueryResult() !== undefined) return;
      } catch {
        // localQueryResult throws if the query previously errored — let the
        // real subscription surface the error; skip prefetch.
        return;
      }
      const unsubscribe = watch.onUpdate(() => {});
      window.setTimeout(unsubscribe, 10_000);
    },
    [convex],
  );
}
