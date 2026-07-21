import { HandleSSOCallback } from "@clerk/react";
import { useNavigate } from "react-router";

export function SsoCallbackPage() {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-4">
      <div
        className="size-8 animate-spin rounded-full border-2 border-border border-b-primary"
        aria-hidden
      />
      <p className="text-sm text-muted-foreground">Completando ingreso…</p>
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const destination = decorateUrl("/dashboard");
          if (destination.startsWith("http")) {
            window.location.href = destination;
            return;
          }
          navigate(destination);
        }}
        navigateToSignIn={() => navigate("/sign-in")}
        navigateToSignUp={() => navigate("/sign-up")}
      />
    </div>
  );
}
