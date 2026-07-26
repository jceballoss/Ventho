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
import { Field, FieldLabel } from "@/shared/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import { Mail } from "lucide-react";
export const ROLE_OPTIONS = [
  { value: "admin", label: "Admin", hint: "Casi todo, sin eliminar el negocio" },
  { value: "manager", label: "Encargado", hint: "Operación diaria completa" },
  { value: "garzon", label: "Garzón", hint: "Sus mesas, pedidos y reservas" },
  { value: "cocina", label: "Cocina", hint: "Tablero KDS: avanza pedidos" },
  { value: "caja", label: "Caja", hint: "Cobros, cierre y reportes" },
] as const;

const LEGACY_ROLE_LABELS: Record<string, string> = {
  owner: "Dueño",
  staff: "Personal",
};

export function roleLabel(role: string): string {
  return (
    ROLE_OPTIONS.find((r) => r.value === role)?.label ??
    LEGACY_ROLE_LABELS[role] ??
    role
  );
}

const ROLE_TRIGGER_LABELS = Object.fromEntries(
  ROLE_OPTIONS.map((opt) => [opt.value, `${opt.label} — ${opt.hint}`]),
);

export function InviteUserDialog({
  vendorId,
  branches = [],
  open,
  onOpenChange,
}: {
  vendorId: Id<"vendors">;
  branches?: { _id: Id<"branches">; name: string }[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const inviteUser = useAction(api.invitations.inviteUser);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<string>("garzon");
  const [submitting, setSubmitting] = useState(false);
  const [selectedBranchIds, setSelectedBranchIds] = useState<Set<Id<"branches">>>(
    () => new Set(branches.map((b) => b._id)),
  );

  const showBranchSelector = role !== "owner" && branches.length > 0;

  const reset = () => {
    setName("");
    setEmail("");
    setRole("garzon");
    setSelectedBranchIds(new Set(branches.map((b) => b._id)));
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      toast.error("Ingresa un correo");
      return;
    }
    setSubmitting(true);
    try {
      const result = await inviteUser({
        vendorId,
        email: trimmedEmail,
        name: name.trim() || undefined,
        role,
        branchIds: showBranchSelector ? Array.from(selectedBranchIds) : undefined,
      });
      toast.success(
        result.status === "added"
          ? "Persona agregada al negocio"
          : `Invitación enviada a ${trimmedEmail}`,
      );
      reset();
      onOpenChange(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo enviar la invitación",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invitar usuario</DialogTitle>
          <DialogDescription>
            Le enviamos un correo para que cree su cuenta y se una al negocio.
            Si ya tiene cuenta, lo sumamos al instante.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Field>
            <FieldLabel htmlFor="invite-email">Correo</FieldLabel>
            <Input
              id="invite-email"
              type="email"
              autoFocus
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nombre@ejemplo.com"
              className="h-11"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="invite-name">Nombre (opcional)</FieldLabel>
            <Input
              id="invite-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cómo se llama"
              className="h-11"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="invite-role">Rol</FieldLabel>
            <Select
              value={role}
              onValueChange={(v) => setRole(v ?? "garzon")}
              items={ROLE_TRIGGER_LABELS}
            >
              <SelectTrigger id="invite-role" className="h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label} — {opt.hint}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          {showBranchSelector && (
            <Field>
              <FieldLabel>Sucursales</FieldLabel>
              <div className="space-y-2">
                {branches.map((b) => (
                  <label key={b._id} className="flex items-center gap-3 cursor-pointer rounded-lg border p-3 hover:bg-secondary/50">
                    <input
                      type="checkbox"
                      className="rounded"
                      checked={selectedBranchIds.has(b._id)}
                      onChange={(e) => {
                        setSelectedBranchIds((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(b._id);
                          else next.delete(b._id);
                          return next;
                        });
                      }}
                    />
                    <span className="text-sm font-medium">{b.name}</span>
                  </label>
                ))}
              </div>
            </Field>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              size="touch"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="touch"
              className="hover:bg-primary/90"
              disabled={submitting}
            >
              <Mail className="size-4" />
              {submitting ? "Enviando..." : "Enviar invitación"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
