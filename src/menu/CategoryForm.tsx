import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Field, FieldLabel } from "@/shared/ui/field";
import { toast } from "sonner";

type CategoryFormProps = {
  initialName?: string;
  submitLabel?: string;
  onSubmit: (name: string) => Promise<void>;
  onCancel?: () => void;
};

export function CategoryForm({
  initialName = "",
  submitLabel = "Crear",
  onSubmit,
  onCancel,
}: CategoryFormProps) {
  const [name, setName] = useState(initialName);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("El nombre es obligatorio");
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit(name.trim());
      if (!initialName) setName("");
    } catch (err: any) {
      toast.error(err.message ?? "Error al guardar");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Field>
        <FieldLabel htmlFor="cf-name">Nombre *</FieldLabel>
        <Input
          id="cf-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej: Bebidas"
          className="h-11"
          required
          autoFocus
        />
      </Field>

      <div className="flex justify-end gap-3 pt-2">
        {onCancel && (
          <Button type="button" variant="outline" size="touch" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button type="submit" size="touch" disabled={submitting} className="hover:bg-primary/90">
          {submitting ? "Guardando..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
