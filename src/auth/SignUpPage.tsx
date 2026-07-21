import { SignUp } from "@clerk/react";
import { clerkAppearance } from "@/auth/clerkAppearance";

export function SignUpPage() {
  return (
    <SignUp
      routing="path"
      path="/sign-up"
      signInUrl="/sign-in"
      appearance={clerkAppearance}
      fallbackRedirectUrl="/onboarding"
    />
  );
}
