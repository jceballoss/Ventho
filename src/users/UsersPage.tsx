import { useState } from "react";
import { useQuery, useMutation, useAction } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { InviteUserDialog, roleLabel } from "@/users/InviteUserDialog";
import { UserPlus, Trash2, Clock, Mail, Users, Pencil } from "lucide-react";
import { useActiveBranch } from "@/shared/hooks/useActiveBranch";

// ---------------------------------------------------------------------------
// Presentational helpers
// ---------------------------------------------------------------------------
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function Avatar({ name, imageUrl }: { name: string; imageUrl?: string }) {
  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt=""
        className="size-9 shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-muted-foreground">
      {initials(name)}
    </span>
  );
}

function RoleBadge({ role }: { role: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-foreground">
      {roleLabel(role)}
    </span>
  );
}

function StatusBadge({ status }: { status: "active" | "pending" }) {
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-status-paid-light px-2.5 py-0.5 text-xs font-medium text-status-paid">
        <Clock className="size-3" />
        Pendiente
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-status-ready-light px-2.5 py-0.5 text-xs font-medium text-status-ready">
      <span className="size-1.5 rounded-full bg-status-ready" />
      Activo
    </span>
  );
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
type RemovalTarget =
  | { kind: "member"; id: Id<"staff">; name: string }
  | { kind: "invitation"; id: Id<"invitations">; name: string };

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export function UsersPage() {
  const { vendor, branches, isLoading } = useActiveBranch();
  const currentUser = useQuery(api.users.getCurrentUser);

  const data = useQuery(
    api.invitations.listVendorMembers,
    vendor ? { vendorId: vendor._id } : "skip",
  );

  const removeStaffMember = useMutation(api.staff.removeStaffMember);
  const revokeInvitation = useAction(api.invitations.revokeInvitation);
  const setStaffBranches = useMutation(api.branches.setStaffBranches);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [removalTarget, setRemovalTarget] = useState<RemovalTarget | null>(null);
  const [removing, setRemoving] = useState(false);
  const [editingBranchesFor, setEditingBranchesFor] = useState<{
    staffId: Id<"staff">;
    name: string;
    currentBranchIds: Id<"branches">[];
  } | null>(null);
  const [branchEditSelected, setBranchEditSelected] = useState<Set<Id<"branches">>>(new Set());

  if (isLoading) {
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
        <p className="mt-1 text-muted-foreground">
          Crea tu negocio en Ajustes para invitar a tu equipo.
        </p>
      </div>
    );
  }

  const hasBranches = (branches?.length ?? 0) > 1;

  const handleConfirmRemoval = async () => {
    if (!removalTarget) return;
    setRemoving(true);
    try {
      if (removalTarget.kind === "member") {
        await removeStaffMember({ staffId: removalTarget.id });
        toast.success("Usuario eliminado del negocio");
      } else {
        await revokeInvitation({ invitationId: removalTarget.id });
        toast.success("Invitación cancelada");
      }
      setRemovalTarget(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo completar la acción",
      );
    } finally {
      setRemoving(false);
    }
  };

  const members = data?.members ?? [];
  const invitations = data?.invitations ?? [];
  const total = members.length + invitations.length;
  const isEmpty = data !== undefined && total === 0;

  return (
    <div>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Usuarios</h1>
          <p className="mt-1.5 text-sm text-muted-foreground max-w-prose">
            Gestiona quién tiene acceso a {vendor.name}.
          </p>
        </div>
        <Button
          size="sm"
          className="h-11 px-4 hover:bg-primary/90"
          onClick={() => setInviteOpen(true)}
        >
          <UserPlus className="size-4 mr-1" />
          Invitar usuario
        </Button>
      </div>

      {data === undefined ? (
        <div className="flex items-center justify-center py-16">
          <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
        </div>
      ) : isEmpty ? (
        <EmptyState onInvite={() => setInviteOpen(true)} />
      ) : (
        <>
          {/* Desktop / tablet table */}
          <div className="hidden overflow-hidden rounded-xl border shadow-rest sm:block">
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/50 hover:bg-secondary/50">
                  <TableHead className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Persona</TableHead>
                  <TableHead className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Rol</TableHead>
                  {hasBranches && (
                    <TableHead className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Sucursales</TableHead>
                  )}
                  <TableHead className="px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Estado</TableHead>
                  <TableHead className="px-4 py-3 text-right">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => {
                  const isSelf = currentUser?._id === m.userId;
                  const isOwner = m.role === "owner";
                  const assignedBranchNames = isOwner
                    ? null
                    : (branches ?? [])
                        .filter((b) => m.branchIds.includes(b._id))
                        .map((b) => b.name);
                  return (
                    <TableRow key={m.staffId} className="h-16 transition-shadow duration-150 hover:shadow-lift">
                      <TableCell className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={m.name} imageUrl={m.imageUrl} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-medium">
                              <span className="truncate">{m.name}</span>
                              {isSelf && (
                                <span className="text-xs font-normal text-muted-foreground">
                                  (tú)
                                </span>
                              )}
                            </div>
                            <div className="truncate text-sm text-muted-foreground">
                              {m.email}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-3">
                        <RoleBadge role={m.role} />
                      </TableCell>
                      {hasBranches && (
                        <TableCell className="px-4 py-3">
                          {isOwner ? (
                            <span className="text-xs text-muted-foreground italic">Todas</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingBranchesFor({ staffId: m.staffId, name: m.name, currentBranchIds: m.branchIds });
                                setBranchEditSelected(new Set(m.branchIds));
                              }}
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Pencil className="size-3" />
                              {assignedBranchNames && assignedBranchNames.length > 0
                                ? assignedBranchNames.join(", ")
                                : "Sin asignar"}
                            </button>
                          )}
                        </TableCell>
                      )}
                      <TableCell className="px-4 py-3">
                        <StatusBadge status="active" />
                      </TableCell>
                      <TableCell className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Eliminar a ${m.name}`}
                          onClick={() =>
                            setRemovalTarget({
                              kind: "member",
                              id: m.staffId,
                              name: m.name,
                            })
                          }
                          className="size-11 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}

                {invitations.map((inv) => (
                  <TableRow key={inv.invitationId} className="h-16 transition-shadow duration-150 hover:shadow-lift">
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-status-paid-light text-status-paid">
                          <Mail className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {inv.name ?? inv.email}
                          </div>
                          {inv.name && (
                            <div className="truncate text-sm text-muted-foreground">
                              {inv.email}
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <RoleBadge role={inv.role} />
                    </TableCell>
                    {hasBranches && (
                      <TableCell className="px-4 py-3">
                        {inv.role === "owner" ? (
                          <span className="text-xs text-muted-foreground italic">Todas</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {inv.branchIds.length > 0
                              ? (branches ?? []).filter((b) => inv.branchIds.includes(b._id)).map((b) => b.name).join(", ")
                              : "Sin asignar"}
                          </span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="px-4 py-3">
                      <StatusBadge status="pending" />
                    </TableCell>
                    <TableCell className="px-4 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setRemovalTarget({
                            kind: "invitation",
                            id: inv.invitationId,
                            name: inv.name ?? inv.email,
                          })
                        }
                        className="h-11 px-3 text-muted-foreground hover:text-destructive"
                      >
                        Cancelar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile list */}
          <ul className="space-y-2 sm:hidden">
            {members.map((m) => {
              const isSelf = currentUser?._id === m.userId;
              return (
                <li
                  key={m.staffId}
                  className="flex items-center gap-3 rounded-[14px] border border-border bg-card p-3 shadow-rest"
                >
                  <Avatar name={m.name} imageUrl={m.imageUrl} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="truncate">{m.name}</span>
                      {isSelf && (
                        <span className="text-xs font-normal text-muted-foreground">
                          (tú)
                        </span>
                      )}
                    </div>
                    <div className="truncate text-sm text-muted-foreground">
                      {m.email}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <RoleBadge role={m.role} />
                      <StatusBadge status="active" />
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Eliminar a ${m.name}`}
                    onClick={() =>
                      setRemovalTarget({
                        kind: "member",
                        id: m.staffId,
                        name: m.name,
                      })
                    }
                    className="shrink-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              );
            })}

            {invitations.map((inv) => (
              <li
                key={inv.invitationId}
                className="flex items-center gap-3 rounded-[14px] border border-border bg-card p-3 shadow-rest"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-status-paid-light text-status-paid">
                  <Mail className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">
                    {inv.name ?? inv.email}
                  </div>
                  {inv.name && (
                    <div className="truncate text-sm text-muted-foreground">
                      {inv.email}
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <RoleBadge role={inv.role} />
                    <StatusBadge status="pending" />
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setRemovalTarget({
                      kind: "invitation",
                      id: inv.invitationId,
                      name: inv.name ?? inv.email,
                    })
                  }
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                >
                  Cancelar
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      <InviteUserDialog
        vendorId={vendor._id}
        branches={branches ?? []}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
      />

      {/* Branch assignment dialog */}
      <Dialog
        open={editingBranchesFor !== null}
        onOpenChange={(open) => {
          if (!open) setEditingBranchesFor(null);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Sucursales de {editingBranchesFor?.name}</DialogTitle>
            <DialogDescription>
              Selecciona a qué sucursales tiene acceso este miembro.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {(branches ?? []).map((b) => (
              <label key={b._id} className="flex items-center gap-3 cursor-pointer rounded-lg border p-3 hover:bg-secondary/50">
                <input
                  type="checkbox"
                  className="rounded"
                  checked={branchEditSelected.has(b._id)}
                  onChange={(e) => {
                    setBranchEditSelected((prev) => {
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
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="touch" onClick={() => setEditingBranchesFor(null)}>
              Cancelar
            </Button>
            <Button
              size="touch"
              className="hover:bg-primary/90"
              onClick={async () => {
                if (!editingBranchesFor) return;
                try {
                  await setStaffBranches({
                    staffId: editingBranchesFor.staffId,
                    branchIds: Array.from(branchEditSelected),
                  });
                  toast.success("Sucursales actualizadas");
                  setEditingBranchesFor(null);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Error al actualizar");
                }
              }}
            >
              Guardar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={removalTarget !== null}
        onOpenChange={(open) => {
          if (!open && !removing) setRemovalTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {removalTarget?.kind === "invitation"
                ? "Cancelar invitación"
                : "Eliminar usuario"}
            </DialogTitle>
            <DialogDescription>
              {removalTarget?.kind === "invitation" ? (
                <>
                  Se cancelará la invitación de{" "}
                  <span className="font-medium text-foreground">
                    {removalTarget?.name}
                  </span>
                  . El enlace que recibió dejará de funcionar.
                </>
              ) : (
                <>
                  <span className="font-medium text-foreground">
                    {removalTarget?.name}
                  </span>{" "}
                  perderá el acceso a {vendor.name}. Su cuenta no se elimina.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="lg"
              onClick={() => setRemovalTarget(null)}
              disabled={removing}
            >
              Volver
            </Button>
            <Button
              variant="destructive"
              size="lg"
              onClick={handleConfirmRemoval}
              disabled={removing}
            >
              {removing
                ? "Procesando..."
                : removalTarget?.kind === "invitation"
                  ? "Cancelar invitación"
                  : "Eliminar"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Empty state
// ---------------------------------------------------------------------------
function EmptyState({ onInvite }: { onInvite: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed bg-card px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Users className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">Todavía estás solo</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Invita a tu equipo por correo para que te ayude a manejar los pedidos.
      </p>
      <Button size="touch" className="mt-5 hover:bg-primary/90" onClick={onInvite}>
        <UserPlus className="size-4" />
        Invitar usuario
      </Button>
    </div>
  );
}
