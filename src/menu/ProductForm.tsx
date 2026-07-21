import { useState, useRef, useEffect } from "react";
import { useMutation } from "convex/react";
import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id, Doc } from "../../convex/_generated/dataModel";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import {
  ProductOptionsEditor,
  newDraftKey,
  type OptionGroupDraft,
} from "@/menu/ProductOptionsEditor";
import { toast } from "sonner";
import { Upload, X } from "lucide-react";

export type ProductOptionGroupData = {
  name: string;
  selectionType: "single" | "multi";
  required: boolean;
  minSelect?: number;
  maxSelect?: number;
  options: { name: string; priceDelta: number; available: boolean }[];
};

export type ProductFormData = {
  name: string;
  categoryId: Id<"categories">;
  price: number;
  description?: string;
  available: boolean;
  stockEnabled: boolean;
  currentStock?: number;
  preparationTimeMinutes?: number;
  imageStorageId?: Id<"_storage">;
  optionGroups: ProductOptionGroupData[];
};

type ProductFormProps = {
  vendorId: Id<"vendors">;
  categories: Doc<"categories">[];
  initialProduct?: Doc<"products"> | null;
  onSubmit: (data: ProductFormData) => Promise<void>;
  onCancel?: () => void;
  submitLabel?: string;
};

export function ProductForm({
  vendorId: _vendorId,
  categories,
  initialProduct,
  onSubmit,
  onCancel,
  submitLabel = "Guardar",
}: ProductFormProps) {
  const generateUploadUrl = useMutation(api.products.generateUploadUrl);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<"detalle" | "opciones">("detalle");
  const [name, setName] = useState(initialProduct?.name ?? "");
  const [categoryId, setCategoryId] = useState(initialProduct?.categoryId ?? "");
  const [price, setPrice] = useState(initialProduct?.price?.toString() ?? "");
  const [description, setDescription] = useState(initialProduct?.description ?? "");
  const [available, setAvailable] = useState(initialProduct?.available ?? true);
  const [stockEnabled, setStockEnabled] = useState(initialProduct?.stockEnabled ?? false);
  const [currentStock, setCurrentStock] = useState(initialProduct?.currentStock?.toString() ?? "");
  const [preparationTime, setPreparationTime] = useState(
    initialProduct?.preparationTimeMinutes?.toString() ?? "",
  );

  // Option groups (local draft state). Hydrated from the server when editing.
  const [optionGroups, setOptionGroups] = useState<OptionGroupDraft[]>([]);
  const existingOptions = useQuery(
    api.productOptions.getForProduct,
    initialProduct ? { productId: initialProduct._id } : "skip",
  );
  const hydratedRef = useRef(false);
  useEffect(() => {
    if (hydratedRef.current || !initialProduct || existingOptions === undefined) {
      return;
    }
    hydratedRef.current = true;
    setOptionGroups(
      existingOptions.map((group) => ({
        key: newDraftKey(),
        name: group.name,
        selectionType: group.selectionType,
        required: group.required,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        options: group.options.map((option) => ({
          key: newDraftKey(),
          name: option.name,
          priceDelta: option.priceDelta,
          available: option.available,
        })),
      })),
    );
  }, [existingOptions, initialProduct]);

  // Image state
  const existingImageUrl = (initialProduct as any)?.imageUrl as string | undefined;
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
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

    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleRemoveImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Strip local keys + drop empty groups/options before submitting.
  const cleanOptionGroups = (): ProductOptionGroupData[] =>
    optionGroups
      .map((group) => {
        const isMulti = group.selectionType === "multi";
        return {
          name: group.name.trim(),
          selectionType: group.selectionType,
          required: group.required,
          minSelect: isMulti ? group.minSelect : undefined,
          maxSelect: isMulti ? group.maxSelect : undefined,
          options: group.options
            .filter((o) => o.name.trim().length > 0)
            .map((o) => ({
              name: o.name.trim(),
              priceDelta: Number.isFinite(o.priceDelta) ? o.priceDelta : 0,
              available: o.available,
            })),
        };
      })
      .filter((group) => group.name.length > 0 && group.options.length > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!categoryId) {
      toast.error("Selecciona una categoría");
      setTab("detalle");
      return;
    }

    setSubmitting(true);
    try {
      let imageStorageId = (initialProduct as any)?.imageStorageId as Id<"_storage"> | undefined;

      // Upload new image if selected
      if (imageFile) {
        setUploading(true);
        try {
          const uploadUrl = await generateUploadUrl();
          const result = await fetch(uploadUrl, {
            method: "POST",
            headers: { "Content-Type": imageFile.type },
            body: imageFile,
          });
          const json = await result.json();
          imageStorageId = json.storageId as Id<"_storage">;
        } catch (err: any) {
          toast.error(err.message ?? "Error al subir la imagen");
          return;
        } finally {
          setUploading(false);
        }
      }

      await onSubmit({
        name,
        categoryId: categoryId as Id<"categories">,
        price: parseFloat(price),
        description: description || undefined,
        available,
        stockEnabled,
        currentStock: stockEnabled && currentStock ? parseInt(currentStock) : undefined,
        preparationTimeMinutes: preparationTime ? parseInt(preparationTime) : undefined,
        imageStorageId,
        optionGroups: cleanOptionGroups(),
      });
    } catch (err: any) {
      toast.error(err.message ?? "Error al guardar");
    } finally {
      setSubmitting(false);
    }
  };

  const groupCount = optionGroups.length;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Tabs value={tab} onValueChange={(v) => setTab(v as "detalle" | "opciones")}>
        <TabsList className="h-11! w-full gap-1 p-1">
          <TabsTrigger value="detalle" className="flex-1 text-sm font-semibold">
            Detalle
          </TabsTrigger>
          <TabsTrigger value="opciones" className="flex-1 text-sm font-semibold">
            Opciones{groupCount > 0 ? ` · ${groupCount}` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="detalle" className="mt-4 space-y-4">
          <Field>
            <FieldLabel htmlFor="pf-name">Nombre *</FieldLabel>
            <Input
              id="pf-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej: Milanesa napolitana"
              className="h-11"
              required
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="pf-category">Categoría *</FieldLabel>
            <Select
              value={categoryId}
              onValueChange={(v) => setCategoryId(v ?? "")}
              items={Object.fromEntries(categories.map((c) => [c._id, c.name]))}
            >
              <SelectTrigger id="pf-category" className="h-11 w-full">
                <SelectValue placeholder="Seleccionar categoría" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((cat) => (
                  <SelectItem key={cat._id} value={cat._id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field>
            <FieldLabel htmlFor="pf-price">Precio *</FieldLabel>
            <div className="flex h-11 items-center gap-2 rounded-lg border border-input bg-transparent px-3 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
              <span className="text-sm font-semibold text-foreground tabular-nums">$</span>
              <input
                id="pf-price"
                type="number"
                min="0"
                step="1"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                required
                className="w-full bg-transparent text-sm tabular-nums outline-none placeholder:text-muted-foreground"
              />
            </div>
          </Field>

          <Field>
            <FieldLabel htmlFor="pf-description">Descripción</FieldLabel>
            <textarea
              id="pf-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Agrega una descripción breve para cocina o mostrador."
              rows={3}
              className="w-full min-w-0 resize-none rounded-lg border border-input bg-transparent px-3 py-2 text-sm transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </Field>

          {/* Image upload */}
          <Field>
            <FieldLabel>Imagen</FieldLabel>
            <div className="flex items-center gap-3">
              {(imagePreview || existingImageUrl) ? (
                <div className="relative size-16 overflow-hidden rounded-lg border">
                  <img
                    src={imagePreview ?? existingImageUrl}
                    alt="Vista previa"
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemoveImage}
                    aria-label="Quitar imagen"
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
              >
                <Upload className="size-4" />
                {existingImageUrl || imagePreview ? "Cambiar" : "Subir imagen"}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageSelect}
                className="hidden"
              />
            </div>
          </Field>

          {/* Toggles */}
          <div className="divide-y rounded-lg border">
            <div className="flex items-center justify-between gap-3 px-3 py-3">
              <div>
                <p className="text-sm font-semibold">Disponible</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Visible para sumarlo al menú.
                </p>
              </div>
              <Switch
                checked={available}
                onCheckedChange={setAvailable}
                aria-label="Disponible"
              />
            </div>
            <div className="flex items-center justify-between gap-3 px-3 py-3">
              <div>
                <p className="text-sm font-semibold">Controlar stock</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Activa alertas cuando queden pocas unidades.
                </p>
              </div>
              <Switch
                checked={stockEnabled}
                onCheckedChange={setStockEnabled}
                aria-label="Controlar stock"
              />
            </div>
          </div>

          {stockEnabled && (
            <Field>
              <FieldLabel htmlFor="pf-stock">Stock actual</FieldLabel>
              <Input
                id="pf-stock"
                type="number"
                min="0"
                value={currentStock}
                onChange={(e) => setCurrentStock(e.target.value)}
                placeholder="Ej: 50"
                className="h-11"
              />
            </Field>
          )}

          <Field>
            <FieldLabel htmlFor="pf-prep">Tiempo de preparación (minutos)</FieldLabel>
            <Input
              id="pf-prep"
              type="number"
              min="0"
              value={preparationTime}
              onChange={(e) => setPreparationTime(e.target.value)}
              placeholder="Ej: 15"
              className="h-11"
            />
          </Field>
        </TabsContent>

        <TabsContent value="opciones" className="mt-4">
          {initialProduct && existingOptions === undefined ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Cargando opciones...
            </div>
          ) : (
            <ProductOptionsEditor value={optionGroups} onChange={setOptionGroups} />
          )}
        </TabsContent>
      </Tabs>

      <div className="flex justify-end gap-3 border-t pt-4">
        {onCancel && (
          <Button type="button" variant="outline" size="touch" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          size="touch"
          disabled={submitting}
          className="hover:bg-primary/90"
        >
          {uploading ? "Subiendo imagen..." : submitting ? "Guardando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
