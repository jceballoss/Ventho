import { useQuery, useMutation } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Field, FieldLabel } from "@/shared/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Switch } from "@/shared/ui/switch";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { useState, useEffect, useRef } from "react";
import { Upload, X, Download, Copy, Image as ImageIcon } from "lucide-react";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { OrderStagesEditor } from "@/orders/OrderStagesEditor";

const PAYMENT_MODE_LABELS: Record<"pay_first" | "pay_after", string> = {
  pay_after: "Pago después — el pedido se crea inmediatamente",
  pay_first: "Pago primero — el pedido se crea al confirmar el pago",
};

// ---------------------------------------------------------------------------
// Section layout: meta column (title + description) + card with the fields
// ---------------------------------------------------------------------------
function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 xl:grid-cols-[280px_minmax(0,620px)] xl:gap-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-[34ch]">
          {description}
        </p>
      </div>
      <div className="rounded-xl border bg-card shadow-rest p-5 sm:p-6 space-y-4">
        {children}
      </div>
    </section>
  );
}

export function SettingsPage() {
  const { vendor, branch, isLoading } = useActiveBranch();
  const updateVendor = useMutation(api.vendors.update);
  const updateBranch = useMutation(api.branches.update);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [rubroId, setRubroId] = useState<string>("");
  const [slug, setSlug] = useState("");

  const rubros = useQuery(api.cuisineCategories.listActive, {});
  const [autoAccept, setAutoAccept] = useState(false);
  const [prepTime, setPrepTime] = useState("15");
  const [tipEnabled, setTipEnabled] = useState(false);
  const [tipPercents, setTipPercents] = useState("10, 15, 20");
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(false);
  const [loyaltyPointsPer100, setLoyaltyPointsPer100] = useState("1");
  const [loyaltyRedeemValue, setLoyaltyRedeemValue] = useState("1");
  const [initialized, setInitialized] = useState(false);
  const [saving, setSaving] = useState(false);

  // Mercado Pago state
  const mpStatus = useQuery(
    api.vendors.getMercadoPagoStatus,
    vendor ? { vendorId: vendor._id } : "skip",
  );
  const disconnectMP = useMutation(api.vendors.disconnectMercadoPago);
  const generateMPAuthUrl = useMutation(api.mercadopago.generateAuthUrl);
  const [paymentMode, setPaymentMode] = useState<"pay_first" | "pay_after">("pay_after");
  const [mpDisconnecting, setMpDisconnecting] = useState(false);
  const [mpConnecting, setMpConnecting] = useState(false);

  // QR state
  const tables = useQuery(
    api.tables.listByVendor,
    vendor
      ? { vendorId: vendor._id, branchId: branch?._id }
      : "skip",
  );
  const [qrMode, setQrMode] = useState<"vendor" | "table">("vendor");
  const [qrTableId, setQrTableId] = useState<string>("");

  // Logo state
  const generateUploadUrl = useMutation(api.vendors.generateUploadUrl);
  const currentLogoUrl = useQuery(
    api.vendors.getLogoUrl,
    vendor ? { vendorId: vendor._id } : "skip",
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [removingLogo, setRemovingLogo] = useState(false);

  // Cover (hero) image state
  const currentCoverUrl = useQuery(
    api.vendors.getCoverUrl,
    vendor ? { vendorId: vendor._id } : "skip",
  );
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [removingCover, setRemovingCover] = useState(false);

  const updateSlug = useMutation(api.vendors.updateSlug);
  const [savingSlug, setSavingSlug] = useState(false);

  // Sync form from vendor (and branch) data once loaded
  if (vendor && !initialized) {
    const activeConfig = branch?.config ?? vendor.config;
    setName(vendor.name);
    setDescription(vendor.description ?? "");
    setRubroId(vendor.rubroId ?? "");
    setSlug(vendor.slug);
    setAutoAccept(activeConfig.autoAcceptOrders);
    setPrepTime(activeConfig.preparationTimeDefault.toString());
    setPaymentMode(activeConfig.paymentMode ?? "pay_after");
    setTipEnabled(activeConfig.tipEnabled ?? false);
    setTipPercents((activeConfig.tipSuggestedPercents ?? [10, 15, 20]).join(", "));
    setLoyaltyEnabled(activeConfig.loyaltyEnabled ?? false);
    setLoyaltyPointsPer100(
      String(Math.round((activeConfig.loyaltyPointsPerCurrency ?? 0.01) * 100)),
    );
    setLoyaltyRedeemValue(String(activeConfig.loyaltyRedeemValue ?? 1));
    setInitialized(true);
  }

  const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("El archivo debe ser una imagen");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("La imagen no puede superar 5MB");
      return;
    }
    setLogoFile(file);
    setLogoPreview(URL.createObjectURL(file));
    setRemovingLogo(false);
  };

  const handleRemoveLogo = () => {
    setLogoFile(null);
    setLogoPreview(null);
    setRemovingLogo(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleCoverSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("El archivo debe ser una imagen");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("La imagen no puede superar 8MB");
      return;
    }
    setCoverFile(file);
    setCoverPreview(URL.createObjectURL(file));
    setRemovingCover(false);
  };

  const handleRemoveCover = () => {
    setCoverFile(null);
    setCoverPreview(null);
    setRemovingCover(true);
    if (coverInputRef.current) coverInputRef.current.value = "";
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendor) return;
    const parsedTipPercents = tipPercents
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    const parsedPointsPerCurrency = (Number(loyaltyPointsPer100) || 0) / 100;
    const parsedRedeemValue = Number(loyaltyRedeemValue) || 1;
    setSaving(true);
    try {
      let logoStorageId = removingLogo ? undefined : vendor.logoStorageId;

      if (logoFile) {
        setUploadingLogo(true);
        try {
          const uploadUrl = await generateUploadUrl();
          const result = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": logoFile.type },
            body: logoFile,
          });
          const json = await result.json();
          logoStorageId = json.storageId;
        } catch (err: any) {
          toast.error(err.message ?? "Error al subir el logo");
          setSaving(false);
          setUploadingLogo(false);
          return;
        } finally {
          setUploadingLogo(false);
        }
      }

      let coverStorageId = removingCover ? undefined : vendor.coverStorageId;

      if (coverFile) {
        setUploadingCover(true);
        try {
          const uploadUrl = await generateUploadUrl();
          const result = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": coverFile.type },
            body: coverFile,
          });
          const json = await result.json();
          coverStorageId = json.storageId;
        } catch (err: any) {
          toast.error(err.message ?? "Error al subir la portada");
          setSaving(false);
          setUploadingCover(false);
          return;
        } finally {
          setUploadingCover(false);
        }
      }

      await updateVendor({
        vendorId: vendor._id,
        name: name || undefined,
        description: description || undefined,
        rubroId: rubroId ? (rubroId as Id<"cuisineCategories">) : undefined,
        removeRubro: rubroId ? undefined : true,
        logoStorageId,
        coverStorageId,
        removeCover: removingCover ? true : undefined,
        config: {
          autoAcceptOrders: branch ? vendor.config.autoAcceptOrders : autoAccept,
          preparationTimeDefault: branch ? vendor.config.preparationTimeDefault : (parseInt(prepTime) || 15),
          paymentMethods: vendor.config.paymentMethods,
          whatsappNotifications: vendor.config.whatsappNotifications,
          paymentMode: branch ? vendor.config.paymentMode : paymentMode,
          mercadoPago: vendor.config.mercadoPago,
          tipEnabled: branch ? vendor.config.tipEnabled : tipEnabled,
          tipSuggestedPercents: branch
            ? vendor.config.tipSuggestedPercents
            : parsedTipPercents,
          loyaltyEnabled: branch ? vendor.config.loyaltyEnabled : loyaltyEnabled,
          loyaltyPointsPerCurrency: branch
            ? vendor.config.loyaltyPointsPerCurrency
            : parsedPointsPerCurrency,
          loyaltyRedeemValue: branch
            ? vendor.config.loyaltyRedeemValue
            : parsedRedeemValue,
        },
      });

      // Save operational config to branch when active
      if (branch) {
        await updateBranch({
          branchId: branch._id,
          config: {
            autoAcceptOrders: autoAccept,
            preparationTimeDefault: parseInt(prepTime) || 15,
            paymentMethods: branch.config.paymentMethods,
            whatsappNotifications: branch.config.whatsappNotifications,
            paymentMode,
            mercadoPago: branch.config.mercadoPago,
            tipEnabled,
            tipSuggestedPercents: parsedTipPercents,
            loyaltyEnabled,
            loyaltyPointsPerCurrency: parsedPointsPerCurrency,
            loyaltyRedeemValue: parsedRedeemValue,
          },
        });
      }

      setLogoFile(null);
      setLogoPreview(null);
      setRemovingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setCoverFile(null);
      setCoverPreview(null);
      setRemovingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = "";

      toast.success("Ajustes guardados");
    } catch (err: any) {
      toast.error(err.message ?? "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSlug = async () => {
    if (!vendor || !slug.trim()) return;
    if (slug.trim() === vendor.slug) {
      toast.info("El slug no cambió");
      return;
    }
    setSavingSlug(true);
    try {
      await updateSlug({
        vendorId: vendor._id,
        slug: slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-"),
      });
      toast.success("Slug actualizado");
    } catch (err: any) {
      toast.error(err.message ?? "Error al actualizar slug");
    } finally {
      setSavingSlug(false);
    }
  };

  // Handle Mercado Pago OAuth callback URL params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mp_connected") === "true") {
      toast.success("Mercado Pago conectado exitosamente");
      const url = new URL(window.location.href);
      url.searchParams.delete("mp_connected");
      window.history.replaceState({}, "", url.toString());
    }
    const mpError = params.get("mp_error");
    if (mpError) {
      toast.error(
        mpError === "missing_params"
          ? "Faltan parámetros en la respuesta de Mercado Pago"
          : mpError === "token_exchange_failed"
            ? "Error al intercambiar el código de autorización"
            : mpError === "internal"
              ? "Error interno al conectar Mercado Pago"
              : `Error de Mercado Pago: ${mpError}`,
      );
      const url = new URL(window.location.href);
      url.searchParams.delete("mp_error");
      window.history.replaceState({}, "", url.toString());
    }
  }, []);

  const handleConnectMP = async () => {
    if (!vendor) return;
    setMpConnecting(true);
    try {
      const { url } = await generateMPAuthUrl({ vendorId: vendor._id });
      window.location.href = url;
    } catch (err: any) {
      toast.error(err.message ?? "Error al iniciar conexión con Mercado Pago");
      setMpConnecting(false);
    }
  };

  const handleDisconnectMP = async () => {
    if (!vendor) return;
    setMpDisconnecting(true);
    try {
      await disconnectMP({ vendorId: vendor._id });
      toast.success("Mercado Pago desconectado");
    } catch (err: any) {
      toast.error(err.message ?? "Error al desconectar Mercado Pago");
    } finally {
      setMpDisconnecting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">No tienes un negocio</h2>
        <p className="text-muted-foreground mb-4">
          Crea tu negocio para empezar a usar Ventho.
        </p>
        <CreateVendorForm />
      </div>
    );
  }

  const isProductora = vendor.vendorType === "productora";
  const isRestaurant = vendor.vendorType === "restaurante";
  const hasTables = isRestaurant && (tables?.length ?? 0) > 0;

  const rubroItems: Record<string, string> = {
    none: "Sin rubro",
    ...Object.fromEntries((rubros ?? []).map((r) => [r._id, r.name])),
  };

  // QR target URL — includes branch slug
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://ventho.app";
  const branchSlugForQr = branch?.slug ?? "principal";
  const isTableQr = qrMode === "table" && qrTableId !== "";
  const qrUrl = isTableQr
    ? `${origin}/m/${vendor.slug}/${branchSlugForQr}?table=${qrTableId}`
    : `${origin}/m/${vendor.slug}/${branchSlugForQr}`;
  const qrDisplayUrl = qrUrl.replace(/^https?:\/\//, "");

  const handleDownloadQR = () => {
    const svg = document.querySelector("#qr-code svg");
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      ctx!.drawImage(img, 0, 0);
      const pngUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      const suffix = isTableQr ? `mesa-${qrTableId}` : "negocio";
      link.download = `ventho-${vendor.slug}-${suffix}-qr.png`;
      link.href = pngUrl;
      link.click();
    };
    img.src =
      "data:image/svg+xml;base64," +
      btoa(unescape(encodeURIComponent(svgData)));
  };

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(qrUrl);
    toast.success("URL copiada");
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Ajustes</h1>
        <p className="mt-1.5 text-sm text-muted-foreground max-w-prose">
          Configura tu negocio, los pedidos y los pagos.
        </p>
      </div>

      <form onSubmit={handleSave} className="max-w-[960px] space-y-8 sm:space-y-10">
        {/* Negocio */}
        <SettingsSection
          title="Negocio"
          description="Datos públicos de tu comercio: nombre, logo, la URL de tu menú y su código QR."
        >
          <Field>
            <FieldLabel>Logo del negocio</FieldLabel>
            <div className="flex items-center gap-3">
              {(logoPreview || currentLogoUrl) && !removingLogo ? (
                <div className="relative size-16 overflow-hidden rounded-lg border">
                  <img
                    src={logoPreview ?? currentLogoUrl!}
                    alt="Logo"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveLogo}
                    aria-label="Quitar logo"
                    className="absolute -top-1 -right-1 rounded-full bg-destructive p-0.5 text-destructive-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingLogo}
              >
                <Upload className="size-4" />
                {logoPreview || currentLogoUrl ? "Cambiar logo" : "Subir logo"}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoSelect}
                className="hidden"
              />
            </div>
          </Field>

          <Field>
            <FieldLabel>Foto de portada del menú</FieldLabel>
            <p className="-mt-1 text-xs text-muted-foreground">
              Se muestra como banner arriba de tu menú. Ideal apaisada (16:9),
              mínimo 1200px de ancho.
            </p>
            <div className="mt-1 space-y-3">
              {(coverPreview || currentCoverUrl) && !removingCover ? (
                <div className="relative w-full max-w-[420px] overflow-hidden rounded-xl border">
                  <img
                    src={coverPreview ?? currentCoverUrl!}
                    alt="Portada"
                    className="aspect-video w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveCover}
                    aria-label="Quitar portada"
                    className="absolute right-2 top-2 rounded-full bg-destructive p-1 text-destructive-foreground shadow-lift"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="grid aspect-video w-full max-w-[420px] place-items-center rounded-xl border border-dashed bg-secondary/40 text-muted-foreground transition-colors hover:bg-secondary"
                >
                  <span className="flex flex-col items-center gap-1.5">
                    <ImageIcon className="size-6" />
                    <span className="text-sm font-medium">Subir foto de portada</span>
                  </span>
                </button>
              )}
              {(coverPreview || currentCoverUrl) && !removingCover && (
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  onClick={() => coverInputRef.current?.click()}
                  disabled={uploadingCover}
                >
                  <Upload className="size-4" />
                  Cambiar portada
                </Button>
              )}
              <input
                ref={coverInputRef}
                type="file"
                accept="image/*"
                onChange={handleCoverSelect}
                className="hidden"
              />
            </div>
          </Field>

          <Field>
            <FieldLabel htmlFor="name">Nombre</FieldLabel>
            <Input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="description">Descripción</FieldLabel>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="Contá en pocas palabras tu negocio"
              className="w-full min-w-0 resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </Field>

          {!isProductora && (
            <Field>
              <FieldLabel htmlFor="rubro">Rubro</FieldLabel>
              <Select
                value={rubroId === "" ? "none" : rubroId}
                onValueChange={(v) => setRubroId(v === "none" ? "" : (v ?? ""))}
                items={rubroItems}
              >
                <SelectTrigger id="rubro" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin rubro</SelectItem>
                  {(rubros ?? []).map((r) => (
                    <SelectItem key={r._id} value={r._id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Se usa para clasificar tu comercio en la búsqueda por categorías
                de los eventos.
              </p>
            </Field>
          )}

          <Field>
            <FieldLabel htmlFor="slug">Slug (URL del menú)</FieldLabel>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-11 shrink-0 items-center rounded-lg border bg-secondary px-3 text-sm font-medium text-muted-foreground">
                ventho.app/m/
              </span>
              <Input
                id="slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="h-11"
              />
              <Button
                type="button"
                variant="outline"
                size="touch"
                onClick={handleUpdateSlug}
                disabled={savingSlug}
              >
                {savingSlug ? "..." : "Guardar"}
              </Button>
            </div>
          </Field>

          {/* Código QR del menú */}
          {!isProductora && (
            <div className="space-y-3 border-t pt-4">
              <FieldLabel>Código QR del menú</FieldLabel>

              {hasTables && (
                <div className="space-y-3">
                  <div className="flex max-w-[360px] rounded-lg border bg-muted/50 p-1">
                    <button
                      type="button"
                      onClick={() => setQrMode("vendor")}
                      className={cn(
                        "flex-1 rounded-md py-2 text-sm font-medium transition-colors",
                        qrMode === "vendor"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      Del negocio
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrMode("table")}
                      className={cn(
                        "flex-1 rounded-md py-2 text-sm font-medium transition-colors",
                        qrMode === "table"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      De mesa
                    </button>
                  </div>
                  {qrMode === "table" && (
                    <Select value={qrTableId} onValueChange={(v) => setQrTableId(v ?? "")}>
                      <SelectTrigger className="h-11 w-full max-w-[360px]">
                        <SelectValue placeholder="Seleccionar mesa..." />
                      </SelectTrigger>
                      <SelectContent>
                        {tables!.map((t) => (
                          <SelectItem key={t._id} value={t._id}>
                            {t.name}
                            {t.number ? ` (#${t.number})` : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
              )}

              {qrMode === "table" && !qrTableId ? (
                <p className="text-sm text-muted-foreground">
                  Selecciona una mesa para generar su código QR.
                </p>
              ) : (
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                  <div id="qr-code" className="shrink-0 rounded-xl border bg-white p-3">
                    <QRCodeSVG value={qrUrl} size={156} level="M" includeMargin />
                  </div>
                  <div className="space-y-3">
                    <p className="text-xs break-all text-muted-foreground tabular-nums">
                      {qrDisplayUrl}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="touch"
                        onClick={handleDownloadQR}
                      >
                        <Download className="size-4" /> Descargar PNG
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="touch"
                        onClick={handleCopyUrl}
                      >
                        <Copy className="size-4" /> Copiar URL
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </SettingsSection>

        {/* Configuración de pedidos */}
        {!isProductora && (
          <SettingsSection
            title="Configuración de pedidos"
            description="Cómo entran y se preparan los pedidos."
          >
            <div className="flex items-center justify-between gap-4 rounded-lg border bg-secondary/40 p-3">
              <div>
                <p className="text-sm font-semibold">
                  Aceptar pedidos automáticamente
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Los pedidos entran directo a preparación sin confirmación manual.
                </p>
              </div>
              <Switch
                checked={autoAccept}
                onCheckedChange={setAutoAccept}
                aria-label="Aceptar pedidos automáticamente"
              />
            </div>

            <Field>
              <FieldLabel htmlFor="prepTime">
                Tiempo de preparación por defecto (minutos)
              </FieldLabel>
              <Input
                id="prepTime"
                type="number"
                min="1"
                value={prepTime}
                onChange={(e) => setPrepTime(e.target.value)}
                className="h-11"
              />
            </Field>
          </SettingsSection>
        )}

        {/* Ciclo de vida de la orden (EtapaCicloOrden) */}
        {!isProductora && vendor && (
          <SettingsSection
            title="Ciclo de vida de la orden"
            description="Definí las etapas por las que pasa cada pedido: nombre, orden, responsable, tiempo objetivo y si son obligatorias o saltables."
          >
            <OrderStagesEditor vendorId={vendor._id} branchId={branch?._id} />
          </SettingsSection>
        )}

        {/* Propinas */}
        {!isProductora && (
          <SettingsSection
            title="Propinas"
            description="Ofrecé propina sugerida al cerrar la cuenta y asignala al garzón que atendió."
          >
            <div className="flex items-center justify-between gap-4 rounded-lg border bg-secondary/40 p-3">
              <div>
                <p className="text-sm font-semibold">Habilitar propinas</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Muestra sugerencias de propina en el cobro de mesa y caja.
                </p>
              </div>
              <Switch
                checked={tipEnabled}
                onCheckedChange={setTipEnabled}
                aria-label="Habilitar propinas"
              />
            </div>

            {tipEnabled && (
              <Field>
                <FieldLabel htmlFor="tipPercents">
                  Porcentajes sugeridos (separados por coma)
                </FieldLabel>
                <Input
                  id="tipPercents"
                  value={tipPercents}
                  onChange={(e) => setTipPercents(e.target.value)}
                  placeholder="10, 15, 20"
                  className="h-11"
                />
              </Field>
            )}
          </SettingsSection>
        )}

        {/* Fidelización */}
        {!isProductora && (
          <SettingsSection
            title="Fidelización"
            description="Sumá puntos por cada compra y permití canjearlos por descuentos."
          >
            <div className="flex items-center justify-between gap-4 rounded-lg border bg-secondary/40 p-3">
              <div>
                <p className="text-sm font-semibold">Programa de puntos</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Acumula puntos automáticamente al cerrar cada pedido.
                </p>
              </div>
              <Switch
                checked={loyaltyEnabled}
                onCheckedChange={setLoyaltyEnabled}
                aria-label="Programa de puntos"
              />
            </div>

            {loyaltyEnabled && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="loyaltyPoints">
                    Puntos por cada $100 gastados
                  </FieldLabel>
                  <Input
                    id="loyaltyPoints"
                    type="number"
                    min="0"
                    step="0.1"
                    value={loyaltyPointsPer100}
                    onChange={(e) => setLoyaltyPointsPer100(e.target.value)}
                    className="h-11"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="loyaltyRedeem">
                    Valor de cada punto al canjear ($)
                  </FieldLabel>
                  <Input
                    id="loyaltyRedeem"
                    type="number"
                    min="0"
                    step="0.1"
                    value={loyaltyRedeemValue}
                    onChange={(e) => setLoyaltyRedeemValue(e.target.value)}
                    className="h-11"
                  />
                </Field>
              </div>
            )}
          </SettingsSection>
        )}

        {/* Pagos */}
        {!isProductora && (
          <SettingsSection
            title="Pagos"
            description="Cobra en línea con Mercado Pago y elige cuándo se cobra."
          >
            <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={cn(
                    "size-2.5 shrink-0 rounded-full",
                    mpStatus?.connected
                      ? "bg-status-ready"
                      : "bg-muted-foreground/40",
                  )}
                />
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-sm font-medium",
                      mpStatus?.connected && "text-status-ready",
                    )}
                  >
                    {mpStatus?.connected
                      ? "Mercado Pago conectado"
                      : "Mercado Pago no está conectado"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {mpStatus?.connected
                      ? mpStatus.mpUserId
                        ? `ID: ${mpStatus.mpUserId}`
                        : "Cuenta vinculada"
                      : "Conecta tu cuenta para aceptar pagos en línea"}
                  </p>
                  {mpStatus?.connected &&
                    mpStatus.refreshStatus === "failed" && (
                      <p className="mt-1 text-xs text-status-paid">
                        Error al refrescar tokens — reconecta Mercado Pago
                      </p>
                    )}
                </div>
              </div>
              {mpStatus?.connected ? (
                <Button
                  type="button"
                  variant="outline"
                  size="touch"
                  onClick={handleDisconnectMP}
                  disabled={mpDisconnecting}
                >
                  {mpDisconnecting ? "Desconectando..." : "Desconectar"}
                </Button>
              ) : (
                <Button
                  type="button"
                  size="touch"
                  className="hover:bg-primary/90"
                  onClick={handleConnectMP}
                  disabled={mpConnecting}
                >
                  {mpConnecting ? "Conectando..." : "Conectar Mercado Pago"}
                </Button>
              )}
            </div>

            <Field>
              <FieldLabel htmlFor="paymentMode">Modo de pago</FieldLabel>
              <Select
                value={paymentMode}
                onValueChange={(v) =>
                  setPaymentMode((v ?? "pay_after") as "pay_first" | "pay_after")
                }
                items={PAYMENT_MODE_LABELS}
              >
                <SelectTrigger id="paymentMode" className="h-11 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pay_after">
                    {PAYMENT_MODE_LABELS.pay_after}
                  </SelectItem>
                  <SelectItem value="pay_first">
                    {PAYMENT_MODE_LABELS.pay_first}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </SettingsSection>
        )}

        <div className="flex justify-end border-t pt-6">
          <Button
            type="submit"
            size="touch"
            className="hover:bg-primary/90"
            disabled={saving}
          >
            {saving ? "Guardando..." : "Guardar ajustes"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function CreateVendorForm() {
  const createVendor = useMutation(api.vendors.create);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [vendorType, setVendorType] = useState<"productora" | "local" | "restaurante">("local");
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) return;
    setCreating(true);
    try {
      await createVendor({
        name: name.trim(),
        slug: slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-"),
        vendorType,
        description: undefined,
      });
      toast.success("Negocio creado");
      window.location.reload();
    } catch (err: any) {
      toast.error(err.message ?? "Error al crear negocio");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-xl border bg-card p-6 shadow-rest">
      <h2 className="mb-4 text-lg font-semibold">Crear negocio</h2>
      <form onSubmit={handleCreate} className="space-y-4 text-left">
        <Field>
          <FieldLabel htmlFor="vname">Nombre del negocio</FieldLabel>
          <Input
            id="vname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11"
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="vslug">Slug (URL)</FieldLabel>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-11 shrink-0 items-center rounded-lg border bg-secondary px-3 text-sm font-medium text-muted-foreground">
              ventho.app/m/
            </span>
            <Input
              id="vslug"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="h-11"
              required
            />
          </div>
        </Field>
        <Field>
          <FieldLabel>Tipo de negocio</FieldLabel>
          <Select
            value={vendorType}
            onValueChange={(v) =>
              setVendorType((v ?? "local") as "productora" | "local" | "restaurante")
            }
            items={{ local: "Local", restaurante: "Restaurante", productora: "Productora" }}
          >
            <SelectTrigger className="h-11 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="local">Local</SelectItem>
              <SelectItem value="restaurante">Restaurante</SelectItem>
              <SelectItem value="productora">Productora</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Button
          type="submit"
          size="touch"
          className="w-full hover:bg-primary/90"
          disabled={creating}
        >
          {creating ? "Creando..." : "Crear negocio"}
        </Button>
      </form>
    </div>
  );
}
