import { Navigate, useParams } from "react-router";

/** Legacy /m/:slug → /m/:slug/principal */
export function LegacyMenuRedirect() {
  const { slug } = useParams<{ slug: string }>();
  return <Navigate to={`/m/${slug}/principal`} replace />;
}
