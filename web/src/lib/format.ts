const formatter = new Intl.DateTimeFormat("es", {
  dateStyle: "long",
  timeStyle: "short",
});

const shortDate = new Intl.DateTimeFormat("es", {
  dateStyle: "medium",
});

export function formatDateTime(epochMs: number): string {
  return formatter.format(new Date(epochMs));
}

export function formatDate(epochMs: number): string {
  return shortDate.format(new Date(epochMs));
}

export function siteUrl(path = ""): string {
  const base = import.meta.env.PUBLIC_SITE_URL ?? "https://ventho.com";
  return `${base.replace(/\/$/, "")}${path.startsWith("/") ? path : `/${path}`}`;
}

export function truncate(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1)}…`;
}

export function licitacionTitle(title: string | undefined, eventName: string): string {
  return title?.trim() || `Licitación — ${eventName}`;
}
