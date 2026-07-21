import { Outlet } from "react-router";

/**
 * Minimal layout for customer-facing surfaces.
 * No Ventho branding, navbar, or auth elements.
 *
 * Mobile-only by design: the ordering flow is built for a phone. On wider
 * screens we center the content in a phone-width column over a steel backdrop
 * so it stays intentional instead of stretching to desktop.
 */
export function CustomerLayout() {
  return (
    <div className="min-h-screen bg-muted">
      <div className="relative mx-auto min-h-screen w-full max-w-[480px] bg-background pt-[env(safe-area-inset-top)] sm:border-x sm:border-border">
        <Outlet />
      </div>
    </div>
  );
}
