import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { VIEW_EASE } from "./viewTransitions";

interface ViewCrossfadeProps {
  /** Changes to this key trigger a short crossfade. */
  viewKey: string;
  children: ReactNode;
  className?: string;
}

/**
 * In-page view switch — 150ms fade-in on enter.
 * For tabs and segmented controls where spatial direction isn't meaningful.
 */
export function ViewCrossfade({ viewKey, children, className }: ViewCrossfadeProps) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      key={viewKey}
      className={cn("min-h-0", className)}
      initial={reduceMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: reduceMotion ? 0 : 0.15,
        ease: VIEW_EASE,
      }}
    >
      {children}
    </motion.div>
  );
}
