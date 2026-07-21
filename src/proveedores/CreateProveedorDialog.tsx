import { useState } from "react";
import { useAction } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Mail } from "lucide-react";

export function CreateProveedorDialog({
  productoraId,
  open,
  onOpenChange,
}: {
  productoraId: Id<"vendors">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const createProveedor = useAction(api.proveedores.createProveedor);
  const [name, setName] = useState("");
  const [responsibleName, setResponsibleName] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setName("");
    setResponsibleName("");
    setEmail("");
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedResponsible = responsibleName.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      toast.error("Ingresa el nombre del proveedor");
      return;
    }
    if (!trimmedResponsible) {
      toast.error("Ingresa el nombre del responsable");
      return;
    }
    if (!trimmedEmail) {
      toast.error("Ingresa un correo");
      return;
    }
    setSubmitting(true);
    try {
      const result = await createProveedor({
        productoraId,
        name: trimmedName,
        responsibleName: trimmedResponsible,
        email: trimmedEmail,
      });
      toast.success(
        result.status === "added"
          ? `${trimmedName} ya tenía cuenta y se sumó al instante`
          : `Invitación enviada a ${trimmedEmail}`,
      );
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo crear el proveedor",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo proveedor</DialogTitle>
          <DialogDescription>
            Creamos el comercio y le enviamos una invitación por correo para que
            opere en la plataforma. Si ya tiene cuenta, lo sumamos al instante.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="prov-name">Nombre del comercio</Label>
            <Input
              id="prov-name"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Burgers del Sur"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prov-responsible">Nombre del responsable</Label>
            <Input
              id="prov-responsible"
              required
              value={responsibleName}
              onChange={(e) => setResponsibleName(e.target.value)}
              placeholder="Juan Pérez"
              className="h-10"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prov-email">Correo del responsable</Label>
            <Input
              id="prov-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contacto@comercio.com"
              className="h-10"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button type="submit" size="lg" disabled={submitting}>
              <Mail className="size-4" />
              {submitting ? "Creando..." : "Crear e invitar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
