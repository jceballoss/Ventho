import { Link, Outlet } from "react-router";
import { ArrowLeft } from "lucide-react";
import { AuthBrandPanel } from "@/auth/AuthBrandPanel";

export function AuthLayout() {
  return (
    <div className="min-h-svh grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] bg-background">
      <AuthBrandPanel />

      <div className="flex min-h-svh flex-col">
        <header className="flex items-center border-b border-border px-4 py-3 lg:hidden">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Volver
          </Link>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-8 sm:px-6 lg:px-10">
          <div className="w-full max-w-md animate-panel-content-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
