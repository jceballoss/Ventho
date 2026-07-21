// Mock for Next.js navigation so `nextstepjs` can be used in this Vite + React
// Router app. The library imports `next/navigation` unconditionally; we alias it
// here (see vite.config.ts). Navigation itself is handled by the React Router
// adapter passed to <NextStepReact navigationAdapter={useReactRouterAdapter} />,
// so these stubs only exist to satisfy the import and never run.

export const useRouter = () => ({
  push: () => {},
  replace: () => {},
  prefetch: () => {},
  back: () => {},
  forward: () => {},
  refresh: () => {},
});

export const usePathname = () => "";

export const useSearchParams = () => new URLSearchParams();

export const useParams = () => ({});

export const redirect = () => {};

export const notFound = () => {};
