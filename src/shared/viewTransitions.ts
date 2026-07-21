import type { NavigationType } from "react-router";

/**
 * Semantic stack ranks for the customer ordering flow.
 * Used by StackNavigator to pick push / pop / crossfade instead of raw path depth.
 */
const CUSTOMER_ROUTE_RANK: Array<{ test: (path: string) => boolean; rank: number }> = [
  { test: (p) => /^\/e\/[^/]+$/.test(p), rank: 0 },
  { test: (p) => /^\/m\/[^/]+$/.test(p), rank: 0 },
  { test: (p) => /^\/m\/[^/]+\/table-picker$/.test(p), rank: 1 },
  { test: (p) => /^\/m\/[^/]+\/item\/[^/]+$/.test(p), rank: 1 },
  { test: (p) => /^\/m\/[^/]+\/cart$/.test(p), rank: 2 },
  { test: (p) => /^\/m\/[^/]+\/checkout$/.test(p), rank: 3 },
  { test: (p) => /^\/payment\/callback$/.test(p), rank: 3 },
  { test: (p) => /^\/order\/[^/]+$/.test(p), rank: 4 },
];

export function getCustomerRouteRank(pathname: string): number {
  for (const { test, rank } of CUSTOMER_ROUTE_RANK) {
    if (test(pathname)) return rank;
  }
  return pathname.split("/").filter(Boolean).length;
}

export type ViewTransitionDirection = "forward" | "back" | "crossfade" | "none";

export function computeTransitionDirection(
  prev: { key: string; rank: number } | null,
  nextKey: string,
  nextRank: number,
  navigationType: NavigationType,
): ViewTransitionDirection {
  if (!prev || prev.key === nextKey) return "none";
  if (navigationType === "POP") return "back";
  if (nextRank > prev.rank) return "forward";
  if (nextRank < prev.rank) return "back";
  return "crossfade";
}

export const VIEW_EASE = [0.25, 1, 0.5, 1] as const;

export function transitionDurationSec(
  direction: ViewTransitionDirection,
): number {
  switch (direction) {
    case "forward":
      return 0.25;
    case "back":
      return 0.2;
    case "crossfade":
      return 0.15;
    default:
      return 0;
  }
}
