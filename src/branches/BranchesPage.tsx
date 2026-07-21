import { useState } from "react";
import { useMutation, useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Field, FieldLabel } from "@/shared/ui/field";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { Building2, MapPin, Plus, Pencil } from "lucide-react";

type BranchFormState = {
  name: string;
  address: string;
  slug: string;
};

const EMPTY_FORM: BranchFormState = { name: "", address: "", slug: "" };

function slugifyPreview(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function BranchesPage() {
  const { vendor, isLoading } = useActiveBranch();
  const branches = useQuery(
    api.branches.listForVendor,
    vendor
      ? { vendorId: vendor._id, includeInactive: true }
      : "skip",
  );

  const createBranch = useMutation(api.branches.create);
  const updateBranch = useMutation(api.branches.update);
  const deactivateBranch = useMutation(api.branches.deactivate);
  const activateBranch = useMutation(api.branches.activate);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Doc<"branches"> | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  if (isLoading || branches === undefined) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (!vendor) {
    return (
      <div className="py-16 text-center">
        <h2 className="text-xl font-semibold">No tienes un negocio</h2>
      </div>
    );
  }

  if (vendor.vendorType === "productora") {
    return (
      <div className="py-16 text-center">
        <h2 className="text-xl font-semibold">Sucursales no disponibles</h2>
        <p className="mt-1 text-muted-foreground">
          Las productoras no gestionan sucursales físicas.
        </p>
      </div>
    );
  }

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (branch: Doc<"branches">) => {
    setEditing(branch);
    setForm({
      name: branch.name,
      address: branch.address,
      slug: branch.slug,
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("Ingresa un nombre");
      return;
    }
    setSubmitting(true);
    try {
      if (editing) {
        await updateBranch({
          branchId: editing._id,
          name: form.name.trim(),
          address: form.address.trim(),
          slug: form.slug.trim() || undefined,
        });
        toast.success("Sucursal actualizada");
      } else {
        await createBranch({
          vendorId: vendor._id,
          name: form.name.trim(),
          address: form.address.trim(),
          slug: form.slug.trim() || undefined,
        });
        toast.success("Sucursal creada");
      }
      setDialogOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo guardar la sucursal",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (branch: Doc<"branches">) => {
    try {
      if (branch.active) {
        await deactivateBranch({ branchId: branch._id });
        toast.success("Sucursal desactivada");
      } else {
        await activateBranch({ branchId: branch._id });
        toast.success("Sucursal activada");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo cambiar el estado",
      );
    }
  };

  const activeCount = branches.filter((b) => b.active).length;
  const slugPreview = form.slug.trim()
    ? slugifyPreview(form.slug)
    : slugifyPreview(form.name) || "sucursal";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Sucursales</h1>
          <p className="mt-1.5 text-sm text-muted-foreground max-w-prose">
            Gestiona los locales de {vendor.name}. Cada sucursal tiene su propio
            menú, pedidos y mesas.
          </p>
        </div>
        <Button
          size="sm"
          className="h-11 px-4 hover:bg-primary/90"
          onClick={openCreate}
        >
          <Plus className="size-4 mr-1" />
          Nueva sucursal
        </Button>
      </div>

      {branches.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-16 text-center">
          <Building2 className="size-10 text-muted-foreground mb-3" />
          <h2 className="text-lg font-semibold">Sin sucursales</h2>
          <p className="mt-1 text-sm text-muted-foreground max-w-sm">
            Crea tu primera sucursal para empezar a operar.
          </p>
          <Button className="mt-4" onClick={openCreate}>
            Crear sucursal
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border shadow-rest">
          <Table>
            <TableHeader>
              <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                <TableHead className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Sucursal
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Dirección
                </TableHead>
                <TableHead className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Estado
                </TableHead>
                <TableHead className="px-4 py-3 text-right">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {branches.map((b) => (
                <TableRow
                  key={b._id}
                  className="h-16 transition-shadow duration-150 hover:shadow-lift"
                >
                  <TableCell className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                        <MapPin className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium truncate">{b.name}</div>
                        <div className="text-xs text-muted-foreground truncate">
                          /{b.slug}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-3 text-sm text-muted-foreground">
                    {b.address || "—"}
                  </TableCell>
                  <TableCell className="px-4 py-3">
                    {b.active ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-status-ready-light px-2.5 py-0.5 text-xs font-medium text-status-ready">
                        <span className="size-1.5 rounded-full bg-status-ready" />
                        Activa
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                        Inactiva
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar ${b.name}`}
                        onClick={() => openEdit(b)}
                        className="size-11 text-muted-foreground"
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={b.active && activeCount <= 1}
                        onClick={() => handleToggleActive(b)}
                        className="h-11 px-3 text-muted-foreground"
                      >
                        {b.active ? "Desactivar" : "Activar"}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Editar sucursal" : "Nueva sucursal"}
            </DialogTitle>
            <DialogDescription>
              {editing
                ? "Actualiza el nombre o la dirección de esta sucursal."
                : "Crea un nuevo local con su propio menú y operación."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Field>
              <FieldLabel htmlFor="branch-name">Nombre</FieldLabel>
              <Input
                id="branch-name"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
                placeholder="Ej. Sucursal Centro"
                className="h-11"
                autoFocus
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="branch-address">Dirección</FieldLabel>
              <Input
                id="branch-address"
                value={form.address}
                onChange={(e) =>
                  setForm((f) => ({ ...f, address: e.target.value }))
                }
                placeholder="Calle, número, comuna"
                className="h-11"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="branch-slug">
                Slug (URL del menú)
              </FieldLabel>
              <Input
                id="branch-slug"
                value={form.slug}
                onChange={(e) =>
                  setForm((f) => ({ ...f, slug: e.target.value }))
                }
                placeholder={slugPreview}
                className="h-11"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                ventho.app/m/{vendor.slug}/{slugPreview}
              </p>
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting
                  ? "Guardando…"
                  : editing
                    ? "Guardar"
                    : "Crear"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
