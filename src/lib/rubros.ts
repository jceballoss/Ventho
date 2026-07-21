import {
  Beef,
  Coffee,
  CupSoda,
  Fish,
  Flame,
  IceCreamCone,
  Pizza,
  Salad,
  Sandwich,
  Utensils,
  type LucideIcon,
} from "lucide-react";

/**
 * Maps a cuisine category `iconKey` (stored in Convex) to a lucide icon.
 * Keep in sync with the `iconKey`s seeded in `convex/cuisineCategories.ts`.
 */
const RUBRO_ICONS: Record<string, LucideIcon> = {
  beef: Beef,
  pizza: Pizza,
  flame: Flame,
  "cup-soda": CupSoda,
  "ice-cream": IceCreamCone,
  fish: Fish,
  coffee: Coffee,
  sandwich: Sandwich,
  salad: Salad,
  utensils: Utensils,
};

export function rubroIcon(key?: string | null): LucideIcon {
  return (key && RUBRO_ICONS[key]) || Utensils;
}
