import type L from "leaflet";

export const VENUE_W = 1000;
export const VENUE_H = 700;

export const IMAGE_BOUNDS: L.LatLngBoundsExpression = [
  [0, 0],
  [VENUE_H, VENUE_W],
];

export interface VenueTheme {
  key: string;
  label: string;
  emoji: string;
  bg: string;
  bgAlt: string;
  water: string;
  path: string;
  pathEdge: string;
  tree: string;
  treeDark: string;
  border: string;
  ink: string;
}

export const THEMES: VenueTheme[] = [
  {
    key: "pasto",
    label: "Pasto",
    emoji: "🌿",
    bg: "#c7f0d0",
    bgAlt: "#a7e3b5",
    water: "#7dd3fc",
    path: "#e4d5b0",
    pathEdge: "#c9b687",
    tree: "#22c55e",
    treeDark: "#15803d",
    border: "#4ade80",
    ink: "#14532d",
  },
  {
    key: "arena",
    label: "Festival",
    emoji: "🎪",
    bg: "#fef3c7",
    bgAlt: "#fde68a",
    water: "#7dd3fc",
    path: "#e7cfa3",
    pathEdge: "#cdb079",
    tree: "#65a30d",
    treeDark: "#4d7c0f",
    border: "#fbbf24",
    ink: "#78350f",
  },
  {
    key: "noche",
    label: "Noche",
    emoji: "🌙",
    bg: "#1e293b",
    bgAlt: "#273449",
    water: "#1e40af",
    path: "#475569",
    pathEdge: "#334155",
    tree: "#16a34a",
    treeDark: "#14532d",
    border: "#475569",
    ink: "#e2e8f0",
  },
];

/**
 * Lienzo base limpio: solo color del tema + grilla sutil + borde del predio.
 * La productora construye el mapa encima con assets colocables (escenario,
 * baños, zonas, etc.). No hay POIs hardcodeados.
 */
export function buildVenueSvg(t: VenueTheme): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${VENUE_W}" height="${VENUE_H}" viewBox="0 0 ${VENUE_W} ${VENUE_H}">
  <defs>
    <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
      <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#00000010" stroke-width="1"/>
    </pattern>
  </defs>
  <rect x="0" y="0" width="${VENUE_W}" height="${VENUE_H}" fill="${t.bg}"/>
  <rect x="0" y="0" width="${VENUE_W}" height="${VENUE_H}" fill="url(#grid)"/>
  <rect x="8" y="8" width="${VENUE_W - 16}" height="${VENUE_H - 16}" fill="none" stroke="${t.border}" stroke-width="4" rx="14"/>
</svg>`;
}

export function getThemeByKey(key: string): VenueTheme {
  return THEMES.find((t) => t.key === key) ?? THEMES[0];
}

/** Coordenada de imagen (x desde izquierda, y desde arriba) → latlng de Leaflet. */
export function toLatLng(x: number, y: number): [number, number] {
  return [VENUE_H - y, x];
}

/** Leaflet latlng → coordenada de imagen. */
export function fromLatLng(lat: number, lng: number): { x: number; y: number } {
  return { x: Math.round(lng), y: Math.round(VENUE_H - lat) };
}

export function themeSvgUrl(theme: VenueTheme): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildVenueSvg(theme));
}
