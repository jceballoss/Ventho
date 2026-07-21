import { Navigate, useLocation } from "react-router";
import { useConvexAuth } from "convex/react";
import { useQuery } from "@/lib/convex";
import { useUser } from "@clerk/react";
import { api } from "../../convex/_generated/api";
import type { ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";

interface ProtectedRouteProps {
  children: ReactNode;
  /** If true, requires the user to be a staff member of at least one vendor (or platform admin). */
  requireStaffAccess?: boolean;
  /** If requireStaffAccess is true, optionally restrict to a specific vendor. */
  vendorId?: Id<"vendors">;
}

export function ProtectedRoute({ children, requireStaffAccess, vendorId }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const location = useLocation();

  // Fast path: check isPlatformAdmin from Clerk JWT claims (instant, no query)
  const { user: clerkUser } = useUser();
  const isPlatformAdmin =
    (clerkUser?.publicMetadata?.isPlatformAdmin as boolean) ?? false;

  // Reactive: query current user from Convex
  const currentUser = useQuery(
    api.users.getCurrentUser,
    isAuthenticated ? {} : "skip",
  );

  // Staff memberships (only needed if requireStaffAccess and not already admin)
  const memberships = useQuery(
    api.staff.getMyMemberships,
    isAuthenticated && requireStaffAccess && !isPlatformAdmin ? {} : "skip",
  );

  // Loading state: any auth or required query still pending
  if (isLoading || (isAuthenticated && currentUser === undefined)) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/sign-in" state={{ from: location }} replace />;
  }

  // Staff access gate
  if (requireStaffAccess) {
    // Platform admins always pass
    if (isPlatformAdmin) {
      return <>{children}</>;
    }

    // Still loading staff memberships
    if (memberships === undefined) {
      return (
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      );
    }

    // If vendorId is specified, check membership for that specific vendor
    if (vendorId) {
      const hasAccess = memberships.some((m) => m.vendorId === vendorId);
      if (!hasAccess) {
        return <Navigate to="/" replace />;
      }
    } else if (memberships.length === 0) {
      // No business yet → send them to onboarding to create their first one.
      return <Navigate to="/onboarding" replace />;
    }
  }

  return <>{children}</>;
}
