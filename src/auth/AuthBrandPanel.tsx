import { Link, useLocation } from "react-router";

const AUTH_IMAGE = "/auth/kitchen-pass.png";

function panelCopy(pathname: string) {
  if (pathname.startsWith("/sign-up")) {
    return {
      eyebrow: "Crear cuenta",
      headline: "Tu cocina, conectada",
      description: "Menú, pedidos y avisos en un solo lugar.",
    };
  }

  return {
    eyebrow: "Iniciar sesión",
    headline: "El camino corto al pedido",
  };
}

export function AuthBrandPanel() {
  const { pathname } = useLocation();
  const copy = panelCopy(pathname);

  return (
    <aside className="relative flex min-h-[240px] flex-col overflow-hidden sm:min-h-[280px] lg:min-h-svh">
      <img
        src={AUTH_IMAGE}
        alt=""
        className="absolute inset-0 size-full object-cover object-[center_42%]"
        loading="eager"
        decoding="async"
      />

      <div
        aria-hidden
        className="absolute inset-0 bg-linear-to-t from-black/80 via-black/45 to-black/30"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-primary/15 mix-blend-multiply"
      />

      <div className="relative z-10 flex flex-1 flex-col justify-between px-6 py-7 lg:px-10 lg:py-12">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-2 text-lg font-semibold tracking-tight text-white transition-opacity hover:opacity-80"
        >
          Ventho
        </Link>

        <div className="mt-auto lg:my-auto lg:mt-0 lg:max-w-sm">
          <p className="mb-2 text-xs font-medium tracking-wide text-white/65">
            {copy.eyebrow}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-white text-balance lg:text-[1.75rem] lg:leading-tight">
            {copy.headline}
          </h1>
          {"description" in copy && copy.description ? (
            <p className="mt-2 text-sm leading-relaxed text-white/75 text-pretty">
              {copy.description}
            </p>
          ) : null}
        </div>

        <p className="mt-5 hidden text-xs text-white/55 lg:block">
          Hecho para cocinas, salones y eventos.
        </p>
      </div>
    </aside>
  );
}
