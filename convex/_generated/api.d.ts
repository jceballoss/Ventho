/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as authHelpers from "../authHelpers.js";
import type * as branches from "../branches.js";
import type * as categories from "../categories.js";
import type * as crons from "../crons.js";
import type * as cuisineCategories from "../cuisineCategories.js";
import type * as dailyStats from "../dailyStats.js";
import type * as email from "../email.js";
import type * as eventMaps from "../eventMaps.js";
import type * as eventSlug from "../eventSlug.js";
import type * as events from "../events.js";
import type * as http from "../http.js";
import type * as inventory from "../inventory.js";
import type * as invitations from "../invitations.js";
import type * as lib_timezone from "../lib/timezone.js";
import type * as licitacionSlug from "../licitacionSlug.js";
import type * as licitaciones from "../licitaciones.js";
import type * as loyalty from "../loyalty.js";
import type * as marketing from "../marketing.js";
import type * as menu from "../menu.js";
import type * as mercadopago from "../mercadopago.js";
import type * as migrateBranches from "../migrateBranches.js";
import type * as migrateLicitacionSlugs from "../migrateLicitacionSlugs.js";
import type * as migrateOrderStages from "../migrateOrderStages.js";
import type * as migrateStaff from "../migrateStaff.js";
import type * as migrations from "../migrations.js";
import type * as notifications from "../notifications.js";
import type * as orderPayments from "../orderPayments.js";
import type * as orderStages from "../orderStages.js";
import type * as orders from "../orders.js";
import type * as permissions from "../permissions.js";
import type * as productOptions from "../productOptions.js";
import type * as products from "../products.js";
import type * as promotions from "../promotions.js";
import type * as proveedores from "../proveedores.js";
import type * as reports from "../reports.js";
import type * as reservations from "../reservations.js";
import type * as seedReports from "../seedReports.js";
import type * as sessions from "../sessions.js";
import type * as staff from "../staff.js";
import type * as tableSessions from "../tableSessions.js";
import type * as tables from "../tables.js";
import type * as users from "../users.js";
import type * as vendors from "../vendors.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  authHelpers: typeof authHelpers;
  branches: typeof branches;
  categories: typeof categories;
  crons: typeof crons;
  cuisineCategories: typeof cuisineCategories;
  dailyStats: typeof dailyStats;
  email: typeof email;
  eventMaps: typeof eventMaps;
  eventSlug: typeof eventSlug;
  events: typeof events;
  http: typeof http;
  inventory: typeof inventory;
  invitations: typeof invitations;
  "lib/timezone": typeof lib_timezone;
  licitacionSlug: typeof licitacionSlug;
  licitaciones: typeof licitaciones;
  loyalty: typeof loyalty;
  marketing: typeof marketing;
  menu: typeof menu;
  mercadopago: typeof mercadopago;
  migrateBranches: typeof migrateBranches;
  migrateLicitacionSlugs: typeof migrateLicitacionSlugs;
  migrateOrderStages: typeof migrateOrderStages;
  migrateStaff: typeof migrateStaff;
  migrations: typeof migrations;
  notifications: typeof notifications;
  orderPayments: typeof orderPayments;
  orderStages: typeof orderStages;
  orders: typeof orders;
  permissions: typeof permissions;
  productOptions: typeof productOptions;
  products: typeof products;
  promotions: typeof promotions;
  proveedores: typeof proveedores;
  reports: typeof reports;
  reservations: typeof reservations;
  seedReports: typeof seedReports;
  sessions: typeof sessions;
  staff: typeof staff;
  tableSessions: typeof tableSessions;
  tables: typeof tables;
  users: typeof users;
  vendors: typeof vendors;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
  migrations: import("@convex-dev/migrations/_generated/component.js").ComponentApi<"migrations">;
};
