import { shadcn } from "@clerk/ui/themes";
import type { Appearance } from "@clerk/ui/internal";

/**
 * Shared Clerk appearance — shadcn theme wired to Ventho CSS tokens (Fuego, Steel, Geist).
 * Used globally on ClerkProvider and overridden per-screen where needed.
 */
export const clerkAppearance: Appearance = {
  theme: shadcn,
  variables: {
    borderRadius: "0.625rem",
    fontFamily: "'Geist Variable', 'Inter', system-ui, -apple-system, sans-serif",
    colorPrimary: "oklch(0.50 0.18 25)",
  },
  elements: {
    rootBox: "w-full",
    cardBox:
      "shadow-none border-0 bg-transparent w-full max-w-none p-0 gap-6",
    logoBox: "hidden",
    headerTitle: "text-xl font-semibold tracking-tight text-foreground",
    headerSubtitle: "text-sm text-muted-foreground",
    socialButtonsBlockButton:
      "h-11 border-border bg-background hover:bg-muted transition-colors duration-150",
    formButtonPrimary:
      "h-11 bg-primary hover:bg-primary/90 shadow-rest transition-all duration-150",
    formFieldInput:
      "h-11 bg-background border-input focus:border-ring focus:ring-2 focus:ring-ring/50",
    footerActionLink: "text-primary hover:text-primary/80 font-medium",
    identityPreviewEditButton: "text-primary",
    formResendCodeLink: "text-primary",
    otpCodeFieldInput: "h-11",
  },
};
