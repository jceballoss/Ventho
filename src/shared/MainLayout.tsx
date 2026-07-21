import { Outlet, Link } from "react-router";
import { SignInButton, UserButton, useUser } from "@clerk/react";
import { useConvexAuth } from "convex/react";
import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";

export function MainLayout() {
  const { isAuthenticated } = useConvexAuth();

  // Fast path: check isPlatformAdmin from Clerk JWT claims
  const { user: clerkUser } = useUser();
  const isPlatformAdmin =
    (clerkUser?.publicMetadata?.isPlatformAdmin as boolean) ?? false;

  // Staff memberships for showing dashboard link
  const memberships = useQuery(
    api.staff.getMyMemberships,
    isAuthenticated ? {} : "skip",
  );

  const hasDashboardAccess =
    isPlatformAdmin || (memberships !== undefined && memberships.length > 0);

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex h-14 items-center px-4 mx-auto">
          <Link to="/" className="font-bold text-lg mr-6">
            Ventho
          </Link>
          <nav className="flex items-center space-x-4 text-sm font-medium flex-1">
            {hasDashboardAccess && (
              <Link to="/dashboard" className="text-foreground/60 hover:text-foreground transition-colors">
                Dashboard
              </Link>
            )}
            {isAuthenticated && (
              <Link to="/my-orders" className="text-foreground/60 hover:text-foreground transition-colors">
                Mis pedidos
              </Link>
            )}
          </nav>
          <div className="flex items-center space-x-2">
            {!isAuthenticated && <SignInButton mode="modal" />}
            {isAuthenticated && <UserButton />}
          </div>
        </div>
      </header>
      <main className="container mx-auto px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
