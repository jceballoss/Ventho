import { createBrowserRouter, Navigate } from "react-router";
import { MainLayout } from "@/shared/MainLayout";
import { CustomerLayout } from "@/shared/CustomerLayout";
import { StackNavigator } from "@/shared/StackNavigator";
import { DashboardLayout } from "@/dashboard/DashboardLayout";
import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { AuthLayout } from "@/auth/AuthLayout";
import { SignInPage } from "@/auth/SignInPage";
import { SignUpPage } from "@/auth/SignUpPage";
import { SsoCallbackPage } from "@/auth/SsoCallbackPage";
import { MenuPage } from "@/menu/MenuPage";
import { ItemDetailPage } from "@/menu/ItemDetailPage";
import { CartPage } from "@/cart/CartPage";
import { CheckoutPage } from "@/checkout/CheckoutPage";
import { PaymentCallbackPage } from "@/checkout/PaymentCallbackPage";
import { OrderTrackingPage } from "@/orders/OrderTrackingPage";
import { MyOrdersPage } from "@/orders/MyOrdersPage";
import { OrderBoardPage } from "@/orders/OrderBoardPage";
import { KdsPage } from "@/orders/KdsPage";
import { TableOrderPickerPage } from "@/orders/TableOrderPickerPage";
import { StockPage } from "@/menu/StockPage";
import { InventoryPage } from "@/inventory/InventoryPage";
import { MarketingPage } from "@/marketing/MarketingPage";
import { LoyaltyPage } from "@/loyalty/LoyaltyPage";
import { PromotionsPage } from "@/menu/PromotionsPage";
import { MenuBuilderPage } from "@/menu/MenuBuilderPage";
import { ReportsPage } from "@/dashboard/ReportsPage";
import { SettingsPage } from "@/dashboard/SettingsPage";
import { TableManagerPage } from "@/tables/TableManagerPage";
import { UsersPage } from "@/users/UsersPage";
import { BranchesPage } from "@/branches/BranchesPage";
import { EventsPage } from "@/events/EventsPage";
import { ProveedoresPage } from "@/proveedores/ProveedoresPage";
import { LicitacionesPage } from "@/licitaciones/LicitacionesPage";
import { ProveedorLicitacionesPage } from "@/licitaciones/ProveedorLicitacionesPage";
import { OnboardingPage } from "@/onboarding/OnboardingPage";
import { DashboardIndex } from "@/dashboard/DashboardIndex";
import { EventMapPocPage } from "@/events/map/EventMapPocPage";
import { EventMapEditorPage } from "@/events/map/EventMapEditorPage";
import { EventLandingPage } from "@/events/public/EventLandingPage";
import { EventMapClientPage } from "@/events/public/EventMapClientPage";
import { LegacyMenuRedirect } from "@/menu/LegacyMenuRedirect";

export const router = createBrowserRouter([
  { path: "/map-poc", element: <EventMapPocPage /> },
  { path: "/e/:eventSlug/mapa", element: <EventMapClientPage /> },
  { path: "/sso-callback", element: <SsoCallbackPage /> },
  {
    element: <AuthLayout />,
    children: [
      { path: "/sign-in", element: <SignInPage /> },
      { path: "/sign-in/*", element: <SignInPage /> },
      { path: "/sign-up", element: <SignUpPage /> },
      { path: "/sign-up/*", element: <SignUpPage /> },
    ],
  },
  {
    element: <MainLayout />,
    children: [
      { path: "/", element: <Navigate to="/sign-in" replace /> },
      {
        path: "/my-orders",
        element: (
          <ProtectedRoute>
            <MyOrdersPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "/onboarding",
        element: (
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        ),
      },
    ],
  },
  {
    element: <CustomerLayout />,
    children: [
      {
        element: <StackNavigator />,
        children: [
          { path: "/e/:eventSlug", element: <EventLandingPage /> },
          { path: "/m/:slug", element: <LegacyMenuRedirect /> },
          { path: "/m/:slug/:branchSlug", element: <MenuPage /> },
          {
            path: "/m/:slug/:branchSlug/item/:productId",
            element: <ItemDetailPage />,
          },
          { path: "/m/:slug/:branchSlug/cart", element: <CartPage /> },
          { path: "/m/:slug/:branchSlug/checkout", element: <CheckoutPage /> },
          { path: "/order/:orderId", element: <OrderTrackingPage /> },
          { path: "/payment/callback", element: <PaymentCallbackPage /> },
          {
            path: "/m/:slug/:branchSlug/table-picker",
            element: <TableOrderPickerPage />,
          },
        ],
      },
    ],
  },
  {
    path: "/dashboard/events/:eventId/map",
    element: (
      <ProtectedRoute requireStaffAccess>
        <EventMapEditorPage />
      </ProtectedRoute>
    ),
  },
  {
    element: (
      <ProtectedRoute requireStaffAccess>
        <DashboardLayout />
      </ProtectedRoute>
    ),
    children: [
      { path: "/dashboard", element: <DashboardIndex /> },
      { path: "/dashboard/orders", element: <OrderBoardPage /> },
      { path: "/dashboard/kds", element: <KdsPage /> },
      { path: "/dashboard/menu", element: <MenuBuilderPage /> },
      { path: "/dashboard/stock", element: <StockPage /> },
      { path: "/dashboard/inventory", element: <InventoryPage /> },
      { path: "/dashboard/promotions", element: <PromotionsPage /> },
      { path: "/dashboard/marketing", element: <MarketingPage /> },
      { path: "/dashboard/loyalty", element: <LoyaltyPage /> },
      { path: "/dashboard/reports", element: <ReportsPage /> },
      { path: "/dashboard/settings", element: <SettingsPage /> },
      { path: "/dashboard/branches", element: <BranchesPage /> },
      { path: "/dashboard/users", element: <UsersPage /> },
      { path: "/dashboard/tables", element: <TableManagerPage /> },
      { path: "/dashboard/events", element: <EventsPage /> },
      { path: "/dashboard/proveedores", element: <ProveedoresPage /> },
      { path: "/dashboard/licitaciones", element: <LicitacionesPage /> },
      { path: "/dashboard/oportunidades", element: <ProveedorLicitacionesPage /> },
    ],
  },
]);
