import { X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerContent,
  DrawerTitle,
  DrawerDescription,
} from "@/shared/ui/drawer";
import { useIsDesktop } from "@/orders/useIsDesktop";
import { cn } from "@/lib/utils";
import { VIEW_EASE } from "@/shared/viewTransitions";

interface TableSidePanelProps {
  /** Controls the mobile drawer visibility. Desktop aside is always shown. */
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  /** Status dot color shown before the title, when applicable. */
  statusColor?: string;
  /** Key for panel body transitions when mode or selection changes. */
  contentKey: string;
  children: React.ReactNode;
}

function PanelHeader({
  title,
  subtitle,
  statusColor,
  onClose,
  asDrawer,
}: {
  title: string;
  subtitle?: string;
  statusColor?: string;
  onClose: () => void;
  asDrawer?: boolean;
}) {
  const TitleTag = asDrawer ? DrawerTitle : "h2";
  const DescTag = asDrawer ? DrawerDescription : "p";

  return (
    <div className="flex items-start justify-between gap-2 border-b border-border px-5 py-4">
      <div className="min-w-0">
        <TitleTag className="flex items-center gap-2 text-base font-semibold text-foreground">
          {statusColor && (
            <span
              className="inline-block size-2.5 rounded-full shrink-0"
              style={{ backgroundColor: statusColor }}
              aria-hidden
            />
          )}
          <span className="truncate">{title}</span>
        </TitleTag>
        {subtitle && (
          <DescTag className="mt-0.5 text-xs text-muted-foreground truncate">
            {subtitle}
          </DescTag>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar panel"
        className="flex size-9 items-center justify-center rounded-[10px] text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

/**
 * Contextual panel for the tables surface. On desktop it's a persistent aside
 * (no modal, per product principles); on mobile it's a bottom drawer that opens
 * on selection. Content (live detail / inline form / empty hint) is composed by
 * the parent.
 */
function PanelBody({
  contentKey,
  children,
}: {
  contentKey: string;
  children: React.ReactNode;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={contentKey}
          className="flex min-h-0 flex-1 flex-col"
          initial={reduceMotion ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: -2 }}
          transition={{
            duration: reduceMotion ? 0 : 0.2,
            ease: VIEW_EASE,
          }}
        >
          {children}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

export function TableSidePanel({
  open,
  onClose,
  title,
  subtitle,
  statusColor,
  contentKey,
  children,
}: TableSidePanelProps) {
  const isDesktop = useIsDesktop();

  if (isDesktop) {
    return (
      <aside className="flex w-[360px] shrink-0 flex-col overflow-hidden rounded-[14px] border border-border bg-card shadow-rest">
        <PanelHeader
          title={title}
          subtitle={subtitle}
          statusColor={statusColor}
          onClose={onClose}
        />
        <PanelBody contentKey={contentKey}>{children}</PanelBody>
      </aside>
    );
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
      direction="bottom"
      modal
    >
      <DrawerPortal>
        <DrawerOverlay
          className={cn(
            "fixed inset-0 z-40 bg-black/30",
            "data-open:animate-in data-open:fade-in-0 data-open:duration-150",
            "data-closed:animate-out data-closed:fade-out-0 data-closed:duration-150",
            "motion-reduce:transition-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none",
          )}
        />
        <DrawerContent
          className={cn(
            "fixed inset-x-0 bottom-0 z-50 flex max-h-[85vh] flex-col rounded-t-[14px] bg-card shadow-[var(--shadow-raised)] outline-none",
            "data-open:animate-in data-open:slide-in-from-bottom data-open:duration-200",
            "data-closed:animate-out data-closed:slide-out-to-bottom data-closed:duration-150",
            "motion-reduce:transition-none motion-reduce:data-open:animate-none motion-reduce:data-closed:animate-none",
          )}
        >
          <div className="flex justify-center pt-3 pb-1">
            <div className="h-1.5 w-12 rounded-full bg-muted" />
          </div>
          <PanelHeader
            title={title}
            subtitle={subtitle}
            statusColor={statusColor}
            onClose={onClose}
            asDrawer
          />
          <PanelBody contentKey={contentKey}>{children}</PanelBody>
        </DrawerContent>
      </DrawerPortal>
    </Drawer>
  );
}
