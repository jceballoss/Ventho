import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useLocation, useNavigationType, Outlet } from "react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  computeTransitionDirection,
  getCustomerRouteRank,
  transitionDurationSec,
  VIEW_EASE,
  type ViewTransitionDirection,
} from "./viewTransitions";

const SLIDE = "18%";

function motionProps(
  direction: ViewTransitionDirection,
  reduceMotion: boolean | null,
) {
  const duration = reduceMotion ? 0 : transitionDurationSec(direction);

  if (reduceMotion || direction === "none") {
    return {
      initial: false as const,
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 1, x: 0 },
      transition: { duration: 0 },
    };
  }

  if (direction === "crossfade") {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration, ease: VIEW_EASE },
    };
  }

  if (direction === "forward") {
    return {
      initial: { opacity: 0.88, x: SLIDE },
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 0.88, x: `-${SLIDE}` },
      transition: { duration, ease: VIEW_EASE },
    };
  }

  return {
    initial: { opacity: 0.88, x: `-${SLIDE}` },
    animate: { opacity: 1, x: 0 },
    exit: { opacity: 0.88, x: SLIDE },
    transition: { duration, ease: VIEW_EASE },
  };
}

/**
 * Stack navigation transitions — mobile-style push/pop for the customer flow.
 */
export function StackNavigator({ children }: { children?: ReactNode }) {
  const location = useLocation();
  const navigationType = useNavigationType();
  const reduceMotion = useReducedMotion();
  const prevRef = useRef<{ key: string; rank: number } | null>(null);

  const rank = getCustomerRouteRank(location.pathname);
  const direction = computeTransitionDirection(
    prevRef.current,
    location.key,
    rank,
    navigationType,
  );

  useLayoutEffect(() => {
    prevRef.current = { key: location.key, rank };
  }, [location.key, rank]);

  const pageMotion = motionProps(direction, reduceMotion);

  return (
    <div className="stack-navigator relative min-h-screen overflow-x-clip bg-background">
      <AnimatePresence initial={false}>
        <motion.div
          key={location.key}
          className="stack-page min-h-screen w-full bg-background"
          {...pageMotion}
        >
          {children ?? <Outlet />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
