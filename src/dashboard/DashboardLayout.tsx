import {
  Outlet,
  Link,
  useLocation,
} from "react-router";
import { UserButton } from "@clerk/react";
import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { SessionTimer } from "@/dashboard/SessionTimer";
import { OnboardingProvider } from "@/onboarding/OnboardingProvider";
import { NotificationBell } from "@/notifications/NotificationBell";
import { ViewCrossfade } from "@/shared/ViewCrossfade";
import { VIEW_EASE } from "@/shared/viewTransitions";
import type { Id } from "../../convex/_generated/dataModel";
import { useState } from "react";
import { toast } from "sonner";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ClipboardList,
  UtensilsCrossed,
  Package,
  BarChart3,
  Settings,
  Table2,
  Users,
  CalendarDays,
  Store,
  Gavel,
  Tag,
  Megaphone,
  Building2,
  ChefHat,
  Boxes,
  HeartHandshake,
} from "lucide-react";
import { ActiveBranchProvider, useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { BranchSelector } from "@/branches/BranchSelector";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type NavItem = {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  // Permiso requerido para ver el item (undefined = visible para cualquier staff).
  action?: string;
};

// ---------------------------------------------------------------------------
// Navigation items by vendor type
// ---------------------------------------------------------------------------
// Gastronomic vendors (local / restaurante) manage orders, menu, stock, etc.
const gastronomicNavItems: NavItem[] = [
  { href: "/dashboard/orders", label: "Pedidos", icon: ClipboardList, action: "orders.view" },
  { href: "/dashboard/kds", label: "Cocina (KDS)", icon: ChefHat, action: "orders.view" },
  { href: "/dashboard/menu", label: "Menú", icon: UtensilsCrossed, action: "menu.manage" },
  { href: "/dashboard/stock", label: "Stock", icon: Package, action: "stock.manage" },
  { href: "/dashboard/inventory", label: "Inventario", icon: Boxes, action: "stock.manage" },
  { href: "/dashboard/promotions", label: "Promociones", icon: Tag, action: "promotions.manage" },
  { href: "/dashboard/marketing", label: "Marketing", icon: Megaphone, action: "promotions.manage" },
  { href: "/dashboard/loyalty", label: "Fidelización", icon: HeartHandshake, action: "reports.view" },
  { href: "/dashboard/oportunidades", label: "Licitaciones", icon: Megaphone, action: "orders.view" },
  { href: "/dashboard/reports", label: "Reportes", icon: BarChart3, action: "reports.view" },
  { href: "/dashboard/branches", label: "Sucursales", icon: Building2, action: "branches.manage" },
  { href: "/dashboard/users", label: "Usuarios", icon: Users, action: "staff.manage" },
  { href: "/dashboard/settings", label: "Ajustes", icon: Settings, action: "settings.manage" },
];

// Productoras manage events, their proveedores, and tenders (licitaciones).
const productoraNavItems: NavItem[] = [
  { href: "/dashboard/events", label: "Eventos", icon: CalendarDays, action: "events.manage" },
  { href: "/dashboard/proveedores", label: "Proveedores", icon: Store, action: "proveedores.manage" },
  { href: "/dashboard/licitaciones", label: "Licitaciones", icon: Gavel, action: "licitaciones.manage" },
  { href: "/dashboard/users", label: "Usuarios", icon: Users, action: "staff.manage" },
  { href: "/dashboard/settings", label: "Ajustes", icon: Settings, action: "settings.manage" },
];

function navItemsForVendorType(vendorType: string | undefined): NavItem[] {
  if (vendorType === "productora") return productoraNavItems;
  const items = [...gastronomicNavItems];
  if (vendorType === "restaurante") {
    // Insertar "Mesas" luego de KDS.
    const idx = items.findIndex((i) => i.href === "/dashboard/menu");
    items.splice(idx, 0, {
      href: "/dashboard/tables",
      label: "Mesas",
      icon: Table2,
      action: "tables.manage",
    });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Session status label — crossfade on toggle
// ---------------------------------------------------------------------------
function SessionStatusLabel({
  isActive,
  activeLabel,
  pausedLabel,
  className,
}: {
  isActive: boolean;
  activeLabel: string;
  pausedLabel: string;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={isActive ? "active" : "paused"}
        className={className}
        initial={reduceMotion ? false : { opacity: 0, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reduceMotion ? undefined : { opacity: 0, y: -3 }}
        transition={{
          duration: reduceMotion ? 0 : 0.15,
          ease: VIEW_EASE,
        }}
      >
        {isActive ? activeLabel : pausedLabel}
      </motion.span>
    </AnimatePresence>
  );
}

// ---------------------------------------------------------------------------
// Sidebar nav item
// ---------------------------------------------------------------------------
function SidebarNavItem({
  item,
  isActive,
  iconOnly,
  activeLayoutId,
}: {
  item: NavItem;
  isActive: boolean;
  iconOnly?: boolean;
  activeLayoutId: string;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <Link
      to={item.href}
      title={iconOnly ? item.label : undefined}
      className={`relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-medium transition-colors duration-150 motion-reduce:transition-none active:scale-[0.98] motion-reduce:active:scale-100 ${isActive
        ? "text-primary-foreground"
        : "text-muted-foreground hover:text-foreground hover:bg-secondary"
        } ${iconOnly ? "justify-center px-0 size-11 mx-auto" : "min-h-11"}`}
    >
      {isActive ? (
        <motion.span
          layoutId={activeLayoutId}
          className="absolute inset-0 rounded-[10px] bg-primary"
          transition={{
            duration: reduceMotion ? 0 : 0.2,
            ease: VIEW_EASE,
          }}
        />
      ) : null}
      <item.icon className="relative z-10 size-5 shrink-0" />
      {!iconOnly ? (
        <span className="relative z-10">{item.label}</span>
      ) : null}
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Mobile bottom tab item
// ---------------------------------------------------------------------------
function MobileTabItem({
  item,
  isActive,
}: {
  item: NavItem;
  isActive: boolean;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <Link
      to={item.href}
      className={`relative flex flex-col items-center justify-center gap-0.5 min-w-0 flex-1 px-1 py-1.5 transition-colors duration-150 motion-reduce:transition-none active:scale-[0.96] motion-reduce:active:scale-100 ${isActive
        ? "text-primary"
        : "text-muted-foreground"
        }`}
    >
      {isActive ? (
        <motion.span
          layoutId="dashboard-mobile-tab-active"
          className="absolute inset-x-2 top-0 h-0.5 rounded-full bg-primary"
          transition={{
            duration: reduceMotion ? 0 : 0.2,
            ease: VIEW_EASE,
          }}
        />
      ) : null}
      <item.icon className="size-5 shrink-0" />
      <span className="text-xs leading-none truncate max-w-full">
        {item.label}
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Session control
// ---------------------------------------------------------------------------
function useSessionToggle(
  vendor: { _id: Id<"vendors"> } | undefined,
  branchId: Id<"branches"> | undefined,
  activeSession: unknown,
) {
  const toggle = useMutation(api.sessions.toggle);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const isActive = optimistic !== null ? optimistic : activeSession !== null;

  async function handleToggle() {
    if (!vendor) return;
    const next = !isActive;
    setOptimistic(next);
    try {
      await toggle({ vendorId: vendor._id, branchId });
      setOptimistic(null);
    } catch (err) {
      setOptimistic(null);
      toast.error(
        err instanceof Error ? err.message : "Error al cambiar estado",
      );
    }
  }

  return { isActive, handleToggle };
}

// ---------------------------------------------------------------------------
// Session toggle switch (reusable)
// ---------------------------------------------------------------------------
function SessionToggleSwitch({
  isActive,
  onToggle,
  size = "default",
}: {
  isActive: boolean;
  onToggle: () => void;
  size?: "default" | "compact";
}) {
  const reduceMotion = useReducedMotion();
  const thumbOn = size === "compact" ? 16 : 20;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isActive}
      aria-label={isActive ? "Pausar recepción de pedidos" : "Activar recepción de pedidos"}
      onClick={onToggle}
      className={`relative inline-flex items-center rounded-full transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.25,1,0.5,1)] motion-reduce:transition-none active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${size === "compact" ? "h-5 w-9" : "h-6 w-11"
        } ${isActive ? "bg-primary" : "bg-border"
        }`}
    >
      <motion.span
        className={`inline-block rounded-full bg-white shadow-sm ${size === "compact" ? "size-3.5" : "size-4"
          }`}
        animate={{ x: isActive ? thumbOn : 2 }}
        transition={{
          duration: reduceMotion ? 0 : 0.2,
          ease: VIEW_EASE,
        }}
      />
    </button>
  );
}

// ---------------------------------------------------------------------------
// DashboardLayout
// ---------------------------------------------------------------------------
export function DashboardLayout() {
  return (
    <ActiveBranchProvider>
      <DashboardShell />
    </ActiveBranchProvider>
  );
}

function DashboardShell() {
  const location = useLocation();
  const { vendor, branch } = useActiveBranch();
  const activeSession = useQuery(
    api.sessions.getActive,
    vendor
      ? { vendorId: vendor._id, branchId: branch?._id }
      : "skip",
  );
  const { isActive, handleToggle } = useSessionToggle(
    vendor,
    branch?._id,
    activeSession,
  );

  const permissions = useQuery(
    api.staff.myPermissions,
    vendor ? { vendorId: vendor._id } : "skip",
  );
  const allowedActions = permissions?.actions;

  const navItems = navItemsForVendorType(vendor?.vendorType).filter((item) => {
    // Mientras cargan los permisos, mostramos todo (evita parpadeo).
    if (allowedActions === undefined) return true;
    if (item.action === undefined) return true;
    return allowedActions.includes(item.action);
  });

  // The order-reception session toggle only applies to gastronomic vendors.
  const showSession = vendor !== undefined && vendor.vendorType !== "productora";

  return (
    <OnboardingProvider vendor={vendor}>
      <div className="min-h-screen bg-background">
        {/* Skip link */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:inline-flex focus:items-center focus:gap-2 focus:rounded-[10px] focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:shadow-[var(--shadow-float)]"
        >
          Saltar al contenido
        </a>

        {/* ---- Header (desktop + tablet) ---- */}
        <header className="hidden md:sticky md:top-0 md:z-50 md:flex md:h-14 md:items-center md:gap-4 md:border-b md:border-border md:bg-white md:px-5">
          <Link
            to="/"
            className="font-bold text-[1.1875rem] leading-none tracking-[-0.02em] text-foreground no-underline"
          >
            Ventho
          </Link>
          {showSession && (
            <>
              <span aria-hidden="true" className="h-6 w-px bg-border" />
              <SessionTimer
                active={isActive}
                startedAt={activeSession?.startedAt}
              />
            </>
          )}
          <div className="flex-1" />
          <BranchSelector />
          <div className="flex items-center gap-3">
            <NotificationBell />
            <UserButton />
          </div>
        </header>

        <div className="flex flex-col md:flex-row">
          {/* ---- Desktop sidebar (≥1024px) ---- */}
          <aside className="hidden lg:flex lg:w-56 lg:shrink-0 lg:flex-col lg:border-r lg:border-sidebar-border lg:bg-sidebar lg:min-h-[calc(100vh-3.5rem)] lg:px-3 lg:py-4">
            <nav className="flex-1 space-y-1.5">
              {navItems.map((item) => {
                const isActive =
                  location.pathname === item.href ||
                  location.pathname.startsWith(item.href + "/");
                return (
                  <SidebarNavItem
                    key={item.href}
                    item={item}
                    isActive={isActive}
                    activeLayoutId="dashboard-sidebar-active-desktop"
                  />
                );
              })}
            </nav>

            {/* Session toggle — bottom of sidebar */}
            {showSession && (
              <div
                id="tour-session-toggle"
                className="border-t border-sidebar-border pt-3 mt-auto"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <SessionStatusLabel
                    isActive={isActive}
                    activeLabel="Recibiendo pedidos"
                    pausedLabel="Recepción pausada"
                    className="text-xs font-medium text-muted-foreground leading-tight"
                  />
                  <SessionToggleSwitch isActive={isActive} onToggle={handleToggle} />
                </div>
              </div>
            )}
          </aside>

          {/* ---- Tablet sidebar (768-1023px, icon-only) ---- */}
          <aside className="hidden md:flex lg:hidden md:w-14 md:shrink-0 md:flex-col md:border-r md:border-sidebar-border md:bg-sidebar md:min-h-[calc(100vh-3.5rem)] md:px-1.5 md:py-4">
            <nav className="flex-1 space-y-1.5">
              {navItems.map((item) => {
                const isActive =
                  location.pathname === item.href ||
                  location.pathname.startsWith(item.href + "/");
                return (
                  <SidebarNavItem
                    key={item.href}
                    item={item}
                    isActive={isActive}
                    iconOnly
                    activeLayoutId="dashboard-sidebar-active-tablet"
                  />
                );
              })}
            </nav>

            {/* Session toggle — bottom of icon sidebar */}
            {showSession && (
              <div className="border-t border-sidebar-border pt-3 mt-auto flex justify-center">
                <SessionToggleSwitch
                  isActive={isActive}
                  onToggle={handleToggle}
                  size="compact"
                />
              </div>
            )}
          </aside>

          {/* ---- Mobile header strip ---- */}
          <div className="md:hidden w-full flex items-center justify-between gap-2 px-4 py-2 border-b border-border bg-white">
            <span className="text-sm font-semibold text-foreground truncate">
              Ventho
            </span>
            <BranchSelector compact />
            <div className="flex items-center gap-2 shrink-0">
              {showSession && (
                <>
                  <SessionStatusLabel
                    isActive={isActive}
                    activeLabel="Recibiendo"
                    pausedLabel="Pausado"
                    className="text-xs text-muted-foreground"
                  />
                  <SessionToggleSwitch
                    isActive={isActive}
                    onToggle={handleToggle}
                    size="compact"
                  />
                </>
              )}
              <NotificationBell />
            </div>
          </div>

          {/* ---- Main content ---- */}
          <main
            id="main-content"
            className="flex-1 min-w-0 p-4 md:p-6 pb-20 md:pb-6"
          >
            <ViewCrossfade viewKey={location.pathname}>
              <Outlet />
            </ViewCrossfade>
          </main>
        </div>

        {/* ---- Mobile bottom tab bar (<768px) ---- */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 flex items-center justify-around h-14 bg-white border-t border-border">
          {navItems.map((item) => {
            const isActive =
              location.pathname === item.href ||
              location.pathname.startsWith(item.href + "/");
            return (
              <MobileTabItem
                key={item.href}
                item={item}
                isActive={isActive}
              />
            );
          })}
        </nav>
      </div>
    </OnboardingProvider>
  );
}
