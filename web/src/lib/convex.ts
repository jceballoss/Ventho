import { ConvexHttpClient } from "convex/browser";
import { api } from "../../../convex/_generated/api";

let client: ConvexHttpClient | null = null;

export function getConvexClient(): ConvexHttpClient {
  const url = import.meta.env.PUBLIC_CONVEX_URL;
  if (!url || url.includes("your-deployment")) {
    throw new Error(
      "PUBLIC_CONVEX_URL no está configurada. Copia web/.env.example a web/.env y usa la misma URL que VITE_CONVEX_URL en .env.local",
    );
  }
  if (client === null) {
    client = new ConvexHttpClient(url);
  }
  return client;
}

export { api };
