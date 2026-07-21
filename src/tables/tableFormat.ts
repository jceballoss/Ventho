// Shared formatting + labels for the tables surface.

export function formatPrice(price: number): string {
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(price);
}

export function formatDuration(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function elapsedMinutes(from: number, now: number): number {
  return Math.max(0, Math.floor((now - from) / 60000));
}

export type TableStatus = "available" | "occupied" | "reserved" | "blocked";

export const TABLE_STATUS_LABELS: Record<TableStatus, string> = {
  available: "Disponible",
  occupied: "Ocupada",
  reserved: "Reservada",
  blocked: "Bloqueada",
};

export const SHAPE_LABELS: Record<string, string> = {
  round: "Redonda",
  square: "Cuadrada",
  rectangle: "Rectangular",
};
