import { useState } from "react";
import { useMutation } from "convex/react";
import { useNavigate } from "react-router";
import { api } from "../../convex/_generated/api";
import { useActiveVendor } from "@/shared/hooks/useActiveVendor";
import { Card } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { toast } from "sonner";
import { Store, UtensilsCrossed, CalendarRange, ArrowRight } from "lucide-react";

type VendorType = "productora" | "local" | "restaurante";

const TYPE_OPTIONS: {
  value: VendorType;
  label: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
    {
      value: "local",
      label: "Local",
      hint: "Vendes comida: pedidos, menú y configuración.",
      icon: Store,
    },
    {
      value: "restaurante",
      label: "Restaurante",
      hint: "Como un local, pero además gestionas mesas.",
      icon: UtensilsCrossed,
    },
    {
      value: "productora",
      label: "Productora",
      hint: "Organizas eventos, sumas proveedores y publicas licitaciones.",
      icon: CalendarRange,
    },
  ];

export function OnboardingPage() {
  const navigate = useNavigate();
  const { vendor, isLoading } = useActiveVendor();
  const createVendor = useMutation(api.vendors.create);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [vendorType, setVendorType] = useState<VendorType>("local");
  const [slugTouched, setSlugTouched] = useState(false);
  const [creating, setCreating] = useState(false);

  // Already onboarded → go straight to the dashboard.
  if (!isLoading && vendor) {
    navigate("/dashboard", { replace: true });
    return null;
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  const normalizeSlug = (value: string) =>
    value.toLowerCase().trim().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-");

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugTouched) setSlug(normalizeSlug(value));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const cleanSlug = normalizeSlug(slug).replace(/(^-|-$)/g, "");
    if (!trimmedName || !cleanSlug) {
      toast.error("Completa el nombre y la URL del negocio");
      return;
    }
    setCreating(true);
    try {
      await createVendor({
        name: trimmedName,
        slug: cleanSlug,
        vendorType,
        description: undefined,
      });
      toast.success("¡Negocio creado!");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear el negocio");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-10">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Crea tu negocio</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Es el primer paso para empezar a usar Ventho. Elige el tipo que mejor
          te describe.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="onb-name">Nombre del negocio</Label>
            <Input
              id="onb-name"
              autoFocus
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Mi productora"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="onb-slug">URL</Label>
            <div className="flex items-center gap-1">
              <span className="text-sm text-muted-foreground">ventho.app/m/</span>
              <Input
                id="onb-slug"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="mi-productora"
                className="h-10"
              />
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Tipo de negocio</legend>
            <div className="grid gap-2">
              {TYPE_OPTIONS.map((opt) => {
                const selected = vendorType === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-[12px] border p-3 transition-colors ${selected
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-secondary"
                      }`}
                  >
                    <input
                      type="radio"
                      name="vendorType"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setVendorType(opt.value)}
                      className="sr-only"
                    />
                    <span
                      className={`flex size-9 shrink-0 items-center justify-center rounded-full ${selected
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-muted-foreground"
                        }`}
                    >
                      <opt.icon className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium">{opt.label}</span>
                      <span className="block text-sm text-muted-foreground">
                        {opt.hint}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Button type="submit" size="lg" className="w-full" disabled={creating}>
            {creating ? "Creando..." : "Crear negocio"}
            {!creating && <ArrowRight className="size-4" />}
          </Button>
        </form>
      </Card>
    </div>
  );
}
