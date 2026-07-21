import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "dispatchNotifications",
  { seconds: 30 },
  internal.notifications.dispatch,
  {},
);

crons.interval(
  "refreshMercadoPagoTokens",
  { seconds: 60 * 60 }, // every 60 minutes
  internal.mercadopago.refreshTokens,
  {},
);

crons.interval(
  "closeExpiredLicitaciones",
  { seconds: 60 * 5 }, // every 5 minutes
  internal.licitaciones.closeExpired,
  {},
);

export default crons;