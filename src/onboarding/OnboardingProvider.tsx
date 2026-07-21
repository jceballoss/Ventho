import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { useMutation } from "convex/react";
import { NextStepProvider, NextStepReact, useNextStep } from "nextstepjs";
import { useReactRouterAdapter } from "nextstepjs/adapters/react-router";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { OnboardingTourCard } from "@/onboarding/OnboardingTourCard";
import { LOCAL_TOUR, buildLocalTourSteps } from "@/onboarding/tour/steps";

type Vendor = Doc<"vendors">;

const guardKey = (id: string) => `ventho:onboarding:${id}`;

/** Vendor types that get the gastronomic "local" onboarding tour. */
function shouldOnboard(vendor: Vendor | undefined): vendor is Vendor {
  return (
    vendor !== undefined &&
    (vendor.vendorType === "local" || vendor.vendorType === "restaurante") &&
    vendor.onboardingCompletedAt == null
  );
}

/**
 * Auto-starts the local onboarding tour for a freshly created account, once,
 * when the user lands on the orders board (so the first highlighted element
 * exists). A localStorage guard prevents a flash re-trigger before the Convex
 * flag round-trips.
 */
function OnboardingAutoStart({ vendor }: { vendor: Vendor | undefined }) {
  const { startNextStep } = useNextStep();
  const location = useLocation();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    if (!shouldOnboard(vendor)) return;
    if (location.pathname !== "/dashboard/orders") return;
    try {
      if (localStorage.getItem(guardKey(vendor._id))) return;
    } catch {
      /* ignore storage access errors */
    }
    started.current = true;
    const t = setTimeout(() => startNextStep(LOCAL_TOUR), 700);
    return () => clearTimeout(t);
  }, [vendor, location.pathname, startNextStep]);

  return null;
}

/**
 * Wraps the dashboard with the NextStep onboarding tour, wired to React Router
 * navigation. Persists completion (finished or skipped) to the vendor so the
 * tour only runs once per business.
 */
export function OnboardingProvider({
  vendor,
  children,
}: {
  vendor: Vendor | undefined;
  children: ReactNode;
}) {
  const steps = useMemo(() => buildLocalTourSteps(vendor?.slug), [vendor?.slug]);
  const completeOnboarding = useMutation(api.vendors.completeOnboarding);

  const finish = useCallback(() => {
    if (!vendor) return;
    try {
      localStorage.setItem(guardKey(vendor._id), "1");
    } catch {
      /* ignore storage access errors */
    }
    completeOnboarding({ vendorId: vendor._id }).catch(() => {
      /* best-effort: the localStorage guard still suppresses re-trigger */
    });
  }, [vendor, completeOnboarding]);

  return (
    <NextStepProvider>
      <NextStepReact
        steps={steps}
        navigationAdapter={useReactRouterAdapter}
        cardComponent={OnboardingTourCard}
        displayArrow
        clickThroughOverlay
        onComplete={finish}
        onSkip={finish}
      >
        {children}
      </NextStepReact>
      <OnboardingAutoStart vendor={vendor} />
    </NextStepProvider>
  );
}
