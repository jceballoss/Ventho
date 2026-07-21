import { SignIn } from "@clerk/react";
import { clerkAppearance } from "@/auth/clerkAppearance";

export function SignInPage() {
  return (
    <SignIn
      routing="path"
      path="/sign-in"
      signUpUrl="/sign-up"
      appearance={clerkAppearance}
      fallbackRedirectUrl="/dashboard"
    />
  );
}
