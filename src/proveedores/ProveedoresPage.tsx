import { useState } from "react";
import { useQuery } from "@/lib/convex";
import { api } from "../../convex/_generated/api";
import { useActiveVendor } from "@/shared/hooks/useActiveVendor";
import { Button } from "@/shared/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/shared/ui/table";
import { CreateProveedorDialog } from "@/proveedores/CreateProveedorDialog";
import { Store, Plus, Clock, CalendarDays } from "lucide-react";

function StatusBadge({ status }: { status: "active" | "pending" }) {
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-(--status-paid-light) px-2.5 py-0.5 text-xs font-medium text-(--status-paid)">
        <Clock className="size-3" />
        Invitación pendiente
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-(--status-ready-light) px-2.5 py-0.5 text-xs font-medium text-(--status-ready)">
      <span className="size-1.5 rounded-full bg-(--status-ready)" />
      Activo
    </span>
  );
}

export function ProveedoresPage() {
  const { vendor, isLoading } = useActiveVendor();
  const [createOpen, setCreateOpen] = useState(false);

  const proveedores = useQuery(
    api.proveedores.listByProductora,
    vendor && vendor.vendorType === "productora"
      ? { productoraId: vendor._id }
      : "skip",
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
      </div>
    );
  }

  if (!vendor || vendor.vendorType !== "productora") {
    return (
      <div className="py-16 text-center">
        <h2 className="text-xl font-semibold">Solo para productoras</h2>
        <p className="mt-1 text-muted-foreground">
          La gestión de proveedores está disponible para negocios de tipo
          productora.
        </p>
      </div>
    );
  }

  const list = proveedores ?? [];
  const isEmpty = proveedores !== undefined && list.length === 0;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Proveedores</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Comercios que abastecen tus eventos. Pueden operar en más de uno.
          </p>
        </div>
        <Button size="lg" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" />
          Nuevo proveedor
        </Button>
      </div>

      {proveedores === undefined ? (
        <div className="flex items-center justify-center py-16">
          <div className="size-8 animate-spin rounded-full border-2 border-border border-b-primary" />
        </div>
      ) : isEmpty ? (
        <EmptyState onCreate={() => setCreateOpen(true)} />
      ) : (
        <>
          {/* Desktop / tablet table */}
          <div className="hidden overflow-hidden rounded-[14px] border border-border bg-card shadow-(--shadow-rest) sm:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="px-4 py-3">Comercio</TableHead>
                  <TableHead className="px-4 py-3">Estado</TableHead>
                  <TableHead className="px-4 py-3">Eventos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((p) => (
                  <TableRow key={p.vendorId}>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                          <Store className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium">{p.name}</div>
                          {p.ownerEmail && (
                            <div className="truncate text-sm text-muted-foreground">
                              {p.ownerEmail}
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-3">
                      <StatusBadge status={p.status} />
                    </TableCell>
                    <TableCell className="px-4 py-3 text-sm text-muted-foreground">
                      {p.eventCount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile list */}
          <ul className="space-y-2 sm:hidden">
            {list.map((p) => (
              <li
                key={p.vendorId}
                className="flex items-center gap-3 rounded-[14px] border border-border bg-card p-3 shadow-(--shadow-rest)"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                  <Store className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{p.name}</div>
                  {p.ownerEmail && (
                    <div className="truncate text-sm text-muted-foreground">
                      {p.ownerEmail}
                    </div>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <StatusBadge status={p.status} />
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <CalendarDays className="size-3" />
                      {p.eventCount} evento(s)
                    </span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <CreateProveedorDialog
        productoraId={vendor._id}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-card px-6 py-16 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
        <Store className="size-6" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">Sin proveedores todavía</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Crea un proveedor para invitarlo a la plataforma y asignarlo a tus
        eventos.
      </p>
      <Button size="lg" className="mt-5" onClick={onCreate}>
        <Plus className="size-4" />
        Nuevo proveedor
      </Button>
    </div>
  );
}
