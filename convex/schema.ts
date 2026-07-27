import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** Shared operational config for vendors (legacy) and branches. */
export const branchConfigValidator = v.object({
  autoAcceptOrders: v.boolean(),
  preparationTimeDefault: v.number(),
  paymentMethods: v.array(v.string()),
  whatsappNotifications: v.boolean(),
  paymentMode: v.optional(v.union(v.literal("pay_first"), v.literal("pay_after"))),
  mercadoPago: v.optional(v.object({
    connected: v.boolean(),
    publicKey: v.optional(v.string()),
    mpUserId: v.optional(v.number()),
    connectedAt: v.optional(v.number()),
    refreshStatus: v.optional(v.union(v.literal("healthy"), v.literal("failed"))),
  })),
  // --- Propinas (tips) ---
  tipEnabled: v.optional(v.boolean()),
  tipSuggestedPercents: v.optional(v.array(v.number())), // ej. [10, 15, 20]
  // --- Fidelización (loyalty) ---
  loyaltyEnabled: v.optional(v.boolean()),
  // Puntos otorgados por unidad de moneda gastada (ej. 1 punto por $100 => 0.01).
  loyaltyPointsPerCurrency: v.optional(v.number()),
  // Valor de canje: cuánto vale 1 punto al redimir (ej. 1 punto = $1 => 1).
  loyaltyRedeemValue: v.optional(v.number()),
});

export default defineSchema({
  users: defineTable({
    name: v.string(),
    email: v.string(),
    externalId: v.string(), // Clerk identity.tokenIdentifier
    imageUrl: v.optional(v.string()),
    isPlatformAdmin: v.optional(v.boolean()),
    phone: v.optional(v.string()),
  })
    .index("byExternalId", ["externalId"])
    .index("byEmail", ["email"]),

  // --- User invitations (vendor staff onboarding via email) ---
  // Source of truth for "which vendor + role" a pending invite maps to.
  // Clerk only sends the email and creates the account; on user.created the
  // webhook matches pending invitations by email and creates the staff row.
  invitations: defineTable({
    vendorId: v.id("vendors"),
    email: v.string(), // always stored lowercased + trimmed
    name: v.optional(v.string()),
    role: v.string(),
    // Branches the invitee should be assigned to (owners ignore this).
    branchIds: v.optional(v.array(v.id("branches"))),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("revoked"),
    ),
    invitedBy: v.id("users"),
    clerkInvitationId: v.optional(v.string()),
    createdAt: v.number(),
    acceptedAt: v.optional(v.number()),
  })
    .index("byVendor", ["vendorId"])
    .index("byEmail", ["email"])
    .index("byVendorAndEmail", ["vendorId", "email"]),

  // --- RBAC: Staff memberships ---
  staff: defineTable({
    userId: v.id("users"),
    vendorId: v.id("vendors"),
    role: v.string(), // extensible — "owner", "manager", etc. (validated at app layer)
    invitedBy: v.optional(v.id("users")),
    acceptedAt: v.optional(v.number()),
  })
    .index("byUser", ["userId"])
    .index("byVendor", ["vendorId"])
    .index("byUserAndVendor", ["userId", "vendorId"]),

  vendors: defineTable({
    name: v.string(),
    slug: v.string(),
    ownerId: v.id("users"), // KEPT during migration. Removed in narrow phase.
    // productora: gestiona eventos y crea comercios hijos (parentVendorId).
    // local: comercio gastronómico (pedidos/menú). Independiente o creado por una productora.
    // restaurante: como local pero con módulo de mesas.
    vendorType: v.union(
      v.literal("productora"),
      v.literal("local"),
      v.literal("restaurante"),
    ),
    parentVendorId: v.optional(v.id("vendors")),
    logoStorageId: v.optional(v.id("_storage")),
    // Imagen de portada (hero) del menú del cliente. Distinta del logo.
    coverStorageId: v.optional(v.id("_storage")),
    // Rubro / tipo de cocina (taxonomía administrable). Usado para filtrar
    // comercios en la landing del evento.
    rubroId: v.optional(v.id("cuisineCategories")),
    description: v.optional(v.string()),
    active: v.boolean(),
    // Legacy vendor-level config. Operational config lives on branches for
    // local/restaurante; kept for productora and migration compatibility.
    config: branchConfigValidator,
    lastOrderNumber: v.optional(v.number()),
    // Timestamp (epoch ms) when the owner finished the in-app onboarding tour.
    // undefined => the guided tour has not been completed/skipped yet.
    onboardingCompletedAt: v.optional(v.number()),
  })
    .index("bySlug", ["slug"])
    .index("byOwner", ["ownerId"])
    .index("byParentVendor", ["parentVendorId"]),

  // --- Branches (sucursales) under a gastronomic vendor ---
  // Each branch has its own menu, orders, tables, reservations, and sessions.
  // Owners/platform admins see all branches; other staff need branchStaff rows.
  branches: defineTable({
    vendorId: v.id("vendors"),
    name: v.string(),
    address: v.string(),
    slug: v.string(), // unique per vendor (e.g. "principal")
    active: v.boolean(),
    createdAt: v.number(),
    config: branchConfigValidator,
    lastOrderNumber: v.optional(v.number()),
    logoStorageId: v.optional(v.id("_storage")),
    coverStorageId: v.optional(v.id("_storage")),
  })
    .index("byVendor", ["vendorId"])
    .index("byVendorAndSlug", ["vendorId", "slug"]),

  // Staff ↔ branch assignments (owners have implicit access to all branches).
  branchStaff: defineTable({
    staffId: v.id("staff"),
    branchId: v.id("branches"),
    assignedBy: v.optional(v.id("users")),
    assignedAt: v.number(),
  })
    .index("byStaff", ["staffId"])
    .index("byBranch", ["branchId"])
    .index("byStaffAndBranch", ["staffId", "branchId"]),

  // --- Productora: eventos ---
  // Un evento pertenece a una productora (vendorType === "productora").
  events: defineTable({
    productoraId: v.id("vendors"),
    name: v.string(),
    slug: v.optional(v.string()),
    startsAt: v.number(), // epoch ms (fecha + hora)
    logoStorageId: v.optional(v.id("_storage")),
    address: v.string(),
    addressLat: v.optional(v.number()), // listo para Google Maps (futuro)
    addressLng: v.optional(v.number()),
    expectedAttendees: v.optional(v.number()),
    mapTheme: v.optional(v.string()),
    mapPublished: v.optional(v.boolean()),
    createdBy: v.id("users"),
  })
    .index("byProductora", ["productoraId"])
    .index("bySlug", ["slug"]),

  // --- Productora <-> proveedor (comercio "local") por evento ---
  // Muchos-a-muchos: un proveedor puede operar en varios eventos.
  eventProveedores: defineTable({
    eventId: v.id("events"),
    proveedorVendorId: v.id("vendors"),
    linkedBy: v.id("users"),
    mapX: v.optional(v.number()),
    mapY: v.optional(v.number()),
  })
    .index("byEvent", ["eventId"])
    .index("byProveedor", ["proveedorVendorId"])
    .index("byEventAndProveedor", ["eventId", "proveedorVendorId"]),

  // --- Mapa del predio por evento (1:1 con events) ---
  eventMaps: defineTable({
    eventId: v.id("events"),
    theme: v.string(),
    published: v.boolean(),
    shapes: v.array(
      v.object({
        id: v.string(),
        type: v.union(
          v.literal("zone"),
          v.literal("rect"),
          v.literal("path"),
        ),
        color: v.string(),
        points: v.array(v.object({ x: v.number(), y: v.number() })),
        rotation: v.optional(v.number()),
      }),
    ),
    decorations: v.array(
      v.object({
        id: v.string(),
        kind: v.union(
          v.literal("tree"),
          v.literal("water"),
          v.literal("stage"),
          v.literal("bathroom"),
          v.literal("entrance"),
          v.literal("exit"),
          v.literal("bar"),
          v.literal("firstaid"),
          v.literal("cashier"),
          v.literal("parking"),
        ),
        x: v.number(),
        y: v.number(),
      }),
    ),
  }).index("byEvent", ["eventId"]),

  // --- Productora: licitaciones ---
  // Referencia a un evento + texto libre. Estado borrador/publicada.
  // Al publicar se persiste publishedAt (la web SEO externa queda pendiente).
  licitaciones: defineTable({
    productoraId: v.id("vendors"),
    eventId: v.id("events"),
    title: v.optional(v.string()),
    body: v.string(), // texto libre que escribe la productora
    // URL pública SEO-friendly (generado al publicar).
    slug: v.optional(v.string()),
    // draft: en edición | published: visible y recibe postulaciones
    // closed: cerrada (manual o automáticamente al vencer el deadline)
    status: v.union(
      v.literal("draft"),
      v.literal("published"),
      v.literal("closed"),
    ),
    // Tiempo límite para postular (epoch ms). Al vencer, un cron la cierra.
    deadline: v.optional(v.number()),
    publishedAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
    createdBy: v.id("users"),
  })
    .index("byProductora", ["productoraId"])
    .index("byEvent", ["eventId"])
    .index("byStatus", ["status"])
    .index("bySlug", ["slug"]),

  // --- Postulaciones de proveedores a una licitación ---
  licitacionApplications: defineTable({
    licitacionId: v.id("licitaciones"),
    // Opcional: postulaciones públicas (leads) no tienen proveedor vinculado.
    proveedorVendorId: v.optional(v.id("vendors")),
    message: v.optional(v.string()),
    // Datos de contacto para postulaciones públicas (sin cuenta).
    contactName: v.optional(v.string()),
    contactEmail: v.optional(v.string()),
    contactPhone: v.optional(v.string()),
    companyName: v.optional(v.string()),
    status: v.union(
      v.literal("pending"),
      v.literal("accepted"),
      v.literal("rejected"),
    ),
    rejectionReason: v.optional(v.string()),
    // self: postuló el proveedor | manual: la cargó la productora | public: sitio web
    source: v.optional(
      v.union(v.literal("self"), v.literal("manual"), v.literal("public")),
    ),
    createdAt: v.number(),
  })
    .index("byLicitacion", ["licitacionId"])
    .index("byProveedor", ["proveedorVendorId"])
    .index("byLicitacionAndProveedor", ["licitacionId", "proveedorVendorId"]),

  // --- Taxonomía de rubros / tipos de cocina (administrable por plataforma) ---
  // Set controlado usado para filtrar comercios en la landing del evento.
  cuisineCategories: defineTable({
    name: v.string(),
    slug: v.string(),
    iconKey: v.optional(v.string()), // mapea a un ícono lucide en el front
    imageStorageId: v.optional(v.id("_storage")), // override visual opcional
    sortOrder: v.number(),
    active: v.boolean(),
  }).index("bySlug", ["slug"]),

  categories: defineTable({
    vendorId: v.id("vendors"),
    // Required for new writes; optional until migrateBranches backfills.
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    sortOrder: v.number(),
    active: v.boolean(),
    menuVisible: v.boolean(),
    menuOrder: v.number(),
  })
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"]),

  products: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    categoryId: v.id("categories"),
    name: v.string(),
    description: v.optional(v.string()),
    price: v.number(),
    imageStorageId: v.optional(v.id("_storage")),
    available: v.boolean(),
    stockEnabled: v.boolean(),
    currentStock: v.optional(v.number()),
    preparationTimeMinutes: v.optional(v.number()),
    sortOrder: v.number(),
    menuVisible: v.boolean(),
    menuOrder: v.number(),
  })
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"])
    .index("byCategory", ["categoryId"])
    .index("byVendorAndCategory", ["vendorId", "categoryId"])
    .index("byBranchAndCategory", ["branchId", "categoryId"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["vendorId", "branchId"],
    }),

  // --- Opciones de item (modificadores) ---
  // Un producto puede tener grupos de opciones (ej. "Punto de cocción",
  // "Agregados"). Tablas separadas (no arrays embebidos) para evitar el límite
  // de 1MB por documento y poder indexar por producto. Mismo patrón que
  // promotions/promotionTargets.
  optionGroups: defineTable({
    productId: v.id("products"),
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    // single: elegir exactamente una (radio). multi: elegir varias (checkbox).
    selectionType: v.union(v.literal("single"), v.literal("multi")),
    // required: en single fuerza elegir 1; en multi implica minSelect >= 1.
    required: v.boolean(),
    // Solo relevantes en multi. undefined = sin límite explícito.
    minSelect: v.optional(v.number()),
    maxSelect: v.optional(v.number()),
    sortOrder: v.number(),
  })
    .index("byProduct", ["productId"])
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"]),

  options: defineTable({
    groupId: v.id("optionGroups"),
    productId: v.id("products"), // denormalizado para fetch/borrado por producto
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    priceDelta: v.number(), // 0 = incluido; puede ser negativo
    available: v.boolean(),
    sortOrder: v.number(),
  })
    .index("byGroup", ["groupId"])
    .index("byProduct", ["productId"])
    .index("byBranch", ["branchId"]),

  // --- Promociones ---
  // Una promoción aplica un descuento (% o monto fijo) a productos y/o
  // categorías de un comercio gastronómico (local / restaurante), vigente
  // dentro de una ventana temporal. Regla de negocio: un producto solo puede
  // estar afectado por una promoción a la vez (validado en la mutación).
  promotions: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    discountType: v.union(v.literal("percentage"), v.literal("fixed")),
    discountValue: v.number(), // % (1-100) o monto fijo en la moneda del menú
    startsAt: v.number(), // epoch ms
    endsAt: v.optional(v.number()), // epoch ms; undefined = sin fecha de fin
    active: v.boolean(),
  })
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"]),

  // Objetivos de una promoción. Tabla separada (no array) para evitar el límite
  // de 1MB por documento y para indexar por producto/categoría eficientemente.
  promotionTargets: defineTable({
    promotionId: v.id("promotions"),
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    targetType: v.union(v.literal("product"), v.literal("category")),
    productId: v.optional(v.id("products")),
    categoryId: v.optional(v.id("categories")),
  })
    .index("byPromotion", ["promotionId"])
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"])
    .index("byProduct", ["productId"])
    .index("byCategory", ["categoryId"]),

  orders: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    customerId: v.optional(v.id("users")),
    customerName: v.optional(v.string()),
    customerPhone: v.optional(v.string()),
    guestPhone: v.optional(v.string()),
    // Legacy coarse status bucket. The configurable workflow lives in
    // `orderStages` + `stageId`; this field is derived from the current stage's
    // `systemBucket` and kept for stats/indexes/notifications compatibility.
    status: v.union(
      v.literal("created"),
      v.literal("paid"),
      v.literal("in_preparation"),
      v.literal("ready"),
      v.literal("picked_up"),
      v.literal("cancelled"),
    ),
    // Current configurable stage (EtapaCicloOrden). Optional until migrated;
    // always set on new orders.
    stageId: v.optional(v.id("orderStages")),
    paymentStatus: v.union(
      v.literal("pending"),
      v.literal("completed"),
      v.literal("refunded"),
      v.literal("failed"),
    ),
    paymentMethod: v.optional(v.string()),
    paymentId: v.optional(v.string()),
    totalAmount: v.number(),
    // Descuento aplicado por cupón (informativo; totalAmount ya lo refleja).
    couponCode: v.optional(v.string()),
    discountAmount: v.optional(v.number()),
    items: v.array(
      v.object({
        productId: v.id("products"),
        productName: v.string(),
        quantity: v.number(),
        unitPrice: v.number(),
        subtotal: v.number(),
        notes: v.optional(v.string()),
        // Opciones elegidas, denormalizadas para cocina + integridad histórica.
        // unitPrice ya incluye la suma de priceDelta de estas opciones.
        options: v.optional(
          v.array(
            v.object({
              groupName: v.string(),
              optionName: v.string(),
              priceDelta: v.number(),
            }),
          ),
        ),
      }),
    ),
    note: v.optional(v.string()),
    pickupName: v.string(),
    orderNumber: v.number(),
    prepTimeMs: v.optional(v.number()),
    mpPreferenceId: v.optional(v.string()),
    tableSessionId: v.optional(v.id("tableSessions")),
    isTableOrder: v.optional(v.boolean()),
  })
    .index("byVendorAndStatus", ["vendorId", "status"])
    .index("byBranchAndStatus", ["branchId", "status"])
    .index("byVendorAndStage", ["vendorId", "stageId"])
    .index("byBranchAndStage", ["branchId", "stageId"])
    .index("byCustomer", ["customerId"])
    .index("byVendorAndOrderNumber", ["vendorId", "orderNumber"])
    .index("byBranchAndOrderNumber", ["branchId", "orderNumber"])
    .index("byTableSession", ["tableSessionId"])
    .index("byVendorAndTime", ["vendorId"])
    .index("byBranchAndTime", ["branchId"]),

  orderEvents: defineTable({
    orderId: v.id("orders"),
    fromStatus: v.optional(v.string()),
    toStatus: v.string(),
    // Configurable stage this transition landed on (+ denormalized name so
    // reports resolve even if the stage is later renamed/deactivated).
    stageId: v.optional(v.id("orderStages")),
    stageName: v.optional(v.string()),
    actorId: v.optional(v.id("users")),
    timestamp: v.number(),
  }).index("byOrder", ["orderId"]),

  // --- EtapaCicloOrden: configurable order lifecycle stages ---
  // Source of truth for the order workflow. Each vendor (optionally per branch)
  // defines its own ordered stages: name, order, responsible role, optional
  // target time (for KPI thresholds) and whether the stage is required or
  // skippable. `systemBucket` anchors payment/stats/notification semantics so
  // the rest of the platform stays workflow-agnostic. Stages are soft-deleted
  // (active=false) to preserve historical reports.
  orderStages: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    sortOrder: v.number(),
    role: v.union(
      v.literal("system"),
      v.literal("caja"),
      v.literal("cocina"),
      v.literal("garzon"),
      v.literal("admin"),
      v.literal("any"),
    ),
    targetMinutes: v.optional(v.number()),
    isRequired: v.boolean(),
    systemBucket: v.union(
      v.literal("created"),
      v.literal("paid"),
      v.literal("in_preparation"),
      v.literal("ready"),
      v.literal("picked_up"),
      v.literal("cancelled"),
    ),
    // Al entrar a esta etapa se descuentan insumos (BOM) y stock del producto.
    consumesInventory: v.boolean(),
    active: v.boolean(),
  })
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"])
    .index("byVendorAndActive", ["vendorId", "active"])
    .index("byBranchAndActive", ["branchId", "active"]),

  vendorSessions: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    status: v.union(v.literal("active"), v.literal("inactive")),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
  })
    .index("byVendorAndStatus", ["vendorId", "status"])
    .index("byVendor", ["vendorId"])
    .index("byBranchAndStatus", ["branchId", "status"])
    .index("byBranch", ["branchId"]),

  // --- Table Management tables ---

  tables: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    number: v.number(),
    shape: v.union(v.literal("round"), v.literal("square"), v.literal("rectangle")),
    seats: v.number(),
    status: v.union(
      v.literal("available"),
      v.literal("occupied"),
      v.literal("reserved"),
      v.literal("blocked"),
    ),
    x: v.number(), // percentage 0-100
    y: v.number(), // percentage 0-100
    width: v.number(), // percentage 0-100
    height: v.number(), // percentage 0-100
    // Garzón asignado a esta mesa (para la vista "mis mesas").
    assignedStaffId: v.optional(v.id("staff")),
  })
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"])
    .index("byAssignedStaff", ["assignedStaffId"]),

  tableSessions: defineTable({
    tableId: v.id("tables"),
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    status: v.union(v.literal("active"), v.literal("completed")),
    startedAt: v.number(),
    closedAt: v.optional(v.number()),
    closedBy: v.optional(v.id("users")),
  }).index("byTableAndStatus", ["tableId", "status"])
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"]),

  reservations: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    tableId: v.optional(v.id("tables")),
    customerName: v.string(),
    customerPhone: v.optional(v.string()),
    partySize: v.number(),
    date: v.string(),
    time: v.string(),
    status: v.union(
      v.literal("confirmed"),
      v.literal("seated"),
      v.literal("completed"),
      v.literal("cancelled"),
      v.literal("no_show"),
    ),
    notes: v.optional(v.string()),
    source: v.union(v.literal("app"), v.literal("phone"), v.literal("walk_in")),
  }).index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"])
    .index("byTableAndDate", ["tableId", "date"]),

  notifications: defineTable({
    userId: v.id("users"),
    orderId: v.optional(v.id("orders")),
    licitacionId: v.optional(v.id("licitaciones")),
    type: v.union(v.literal("browser"), v.literal("in_app")),
    title: v.string(),
    body: v.string(),
    status: v.union(v.literal("pending"), v.literal("sent"), v.literal("failed")),
    retryCount: v.number(),
    readAt: v.optional(v.number()),
    metadata: v.optional(v.string()),
  })
    .index("byUserAndStatus", ["userId", "status"])
    .index("byStatus", ["status"]),

  // --- Mercado Pago tables ---

  mercadopagoTokens: defineTable({
    vendorId: v.id("vendors"),
    accessToken: v.string(),     // SENSITIVE — never expose to client queries
    refreshToken: v.string(),    // SENSITIVE
    publicKey: v.optional(v.string()),       // safe for client
    mpUserId: v.optional(v.number()),
    expiresAt: v.number(),       // epoch ms
    scope: v.optional(v.string()),
    liveMode: v.optional(v.boolean()),
  })
    .index("byVendorId", ["vendorId"])
    .index("byMpUserId", ["mpUserId"]),

  oauthStates: defineTable({
    vendorId: v.id("vendors"),
    state: v.string(),           // random CSRF nonce
    expiresAt: v.number(),
  }).index("byState", ["state"]),

  mercadopagoPayments: defineTable({
    vendorId: v.id("vendors"),
    orderId: v.optional(v.id("orders")),
    mpPaymentId: v.string(),
    mpPreferenceId: v.optional(v.string()),
    status: v.string(),
    amount: v.number(),
    rawData: v.optional(v.string()),
  })
    .index("byMpPaymentId", ["mpPaymentId"])
    .index("byOrderId", ["orderId"]),

  // --- Pre-aggregated daily report metrics ---
  // One row per vendor+branch+date. Updated via shadow-writes from order
  // status mutations. Snapshot semantics: counters reflect CURRENT status
  // of orders created on that date — transitions decrement previous status
  // and increment new status on the order's creation date.
  dailyStats: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    date: v.string(), // "YYYY-MM-DD"
    totalOrders: v.number(),
    createdCount: v.number(),
    paidCount: v.number(),
    inPreparationCount: v.number(),
    readyCount: v.number(),
    pickedUpCount: v.number(),
    cancelledCount: v.number(),
    totalRevenue: v.number(),
    topProducts: v.array(
      v.object({
        productId: v.id("products"),
        productName: v.string(),
        quantity: v.number(),
        revenue: v.number(),
      }),
    ),
    prepTimeTotalMs: v.number(),
    prepTimeCount: v.number(),
    hourlyCounts: v.array(v.number()), // 24 elements, AR timezone
    activeMidnightSnapshot: v.optional(v.number()),
  })
    .index("byVendorAndDate", ["vendorId", "date"])
    .index("byBranchAndDate", ["branchId", "date"]),

  // --- Inventario: insumos / materia prima ---
  ingredients: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    unit: v.string(), // "g" | "kg" | "ml" | "l" | "un" (texto libre)
    currentQuantity: v.number(),
    lowStockThreshold: v.optional(v.number()),
    costPerUnit: v.optional(v.number()),
    active: v.boolean(),
  })
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"]),

  // --- Receta (BOM): que insumos consume cada producto y en que cantidad ---
  productIngredients: defineTable({
    vendorId: v.id("vendors"),
    productId: v.id("products"),
    ingredientId: v.id("ingredients"),
    quantity: v.number(), // cantidad de insumo por unidad de producto
  })
    .index("byProduct", ["productId"])
    .index("byIngredient", ["ingredientId"])
    .index("byVendor", ["vendorId"]),

  // --- Movimientos de inventario: compras, consumo, mermas, ajustes ---
  inventoryMovements: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    ingredientId: v.id("ingredients"),
    type: v.union(
      v.literal("purchase"),
      v.literal("consumption"),
      v.literal("waste"),
      v.literal("adjustment"),
    ),
    quantity: v.number(), // positivo entra, negativo sale
    reason: v.optional(v.string()),
    orderId: v.optional(v.id("orders")),
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
  })
    .index("byIngredient", ["ingredientId"])
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"]),

  // --- Pagos de orden: soporta split (por persona/item) y propinas ---
  orderPayments: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    orderId: v.id("orders"),
    amount: v.number(), // monto del item/persona (sin propina)
    tipAmount: v.optional(v.number()),
    method: v.string(), // "cash" | "mercadopago" | "transfer"
    // Garzon al que se asigna la propina.
    garzonStaffId: v.optional(v.id("staff")),
    // Etiqueta del split (ej. "Persona 1").
    splitLabel: v.optional(v.string()),
    createdBy: v.optional(v.id("users")),
    createdAt: v.number(),
  })
    .index("byOrder", ["orderId"])
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"])
    .index("byGarzon", ["garzonStaffId"]),

  // --- Cupones medibles ---
  coupons: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    code: v.string(), // unico por vendor (mayusculas)
    discountType: v.union(v.literal("percentage"), v.literal("fixed")),
    discountValue: v.number(),
    active: v.boolean(),
    startsAt: v.optional(v.number()),
    endsAt: v.optional(v.number()),
    usageLimit: v.optional(v.number()),
    redeemedCount: v.number(),
    campaignId: v.optional(v.id("campaigns")),
  })
    .index("byVendor", ["vendorId"])
    .index("byVendorAndCode", ["vendorId", "code"]),

  // --- Campanias de marketing directo (promos push) ---
  campaigns: defineTable({
    vendorId: v.id("vendors"),
    branchId: v.optional(v.id("branches")),
    name: v.string(),
    message: v.string(),
    channels: v.array(v.string()), // "in_app" | "whatsapp" | "sms"
    // Segmentacion de audiencia.
    segment: v.object({
      type: v.union(
        v.literal("all"),
        v.literal("frequency"),
        v.literal("avg_ticket"),
        v.literal("consumption"),
      ),
      minVisits: v.optional(v.number()),
      minAvgTicket: v.optional(v.number()),
      minTotalSpent: v.optional(v.number()),
    }),
    scheduledAt: v.optional(v.number()),
    status: v.union(
      v.literal("draft"),
      v.literal("scheduled"),
      v.literal("sent"),
    ),
    couponId: v.optional(v.id("coupons")),
    sentAt: v.optional(v.number()),
    recipientsCount: v.optional(v.number()),
    conversionsCount: v.optional(v.number()),
    createdBy: v.id("users"),
    createdAt: v.number(),
  })
    .index("byVendor", ["vendorId"])
    .index("byBranch", ["branchId"])
    .index("byStatus", ["status"]),

  // --- Destinatarios de campania (tracking de envio/conversion) ---
  campaignRecipients: defineTable({
    campaignId: v.id("campaigns"),
    vendorId: v.id("vendors"),
    userId: v.optional(v.id("users")),
    phone: v.optional(v.string()),
    channel: v.string(),
    status: v.union(
      v.literal("pending"),
      v.literal("sent"),
      v.literal("failed"),
    ),
    sentAt: v.optional(v.number()),
  })
    .index("byCampaign", ["campaignId"])
    .index("byVendor", ["vendorId"]),

  // --- Fidelización: cuenta de puntos por cliente (base para segmentación) ---
  loyaltyAccounts: defineTable({
    vendorId: v.id("vendors"),
    userId: v.optional(v.id("users")),
    phone: v.optional(v.string()),
    name: v.optional(v.string()),
    points: v.number(),
    visits: v.number(),
    totalSpent: v.number(),
    lastVisitAt: v.optional(v.number()),
    tier: v.optional(v.string()),
  })
    .index("byVendor", ["vendorId"])
    .index("byVendorAndUser", ["vendorId", "userId"])
    .index("byVendorAndPhone", ["vendorId", "phone"]),

  // --- Fidelización: movimientos de puntos ---
  loyaltyTransactions: defineTable({
    vendorId: v.id("vendors"),
    accountId: v.id("loyaltyAccounts"),
    orderId: v.optional(v.id("orders")),
    type: v.union(
      v.literal("earn"),
      v.literal("redeem"),
      v.literal("adjust"),
    ),
    points: v.number(), // positivo suma, negativo resta
    createdAt: v.number(),
  })
    .index("byAccount", ["accountId"])
    .index("byVendor", ["vendorId"]),
});
