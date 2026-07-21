export type MapShapeType = "zone" | "rect" | "path";

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapShape {
  id: string;
  type: MapShapeType;
  color: string;
  points: MapPoint[];
  rotation?: number;
}

export type DecorationKind =
  | "tree"
  | "water"
  | "stage"
  | "bathroom"
  | "entrance"
  | "exit"
  | "bar"
  | "firstaid"
  | "cashier"
  | "parking";

export interface MapDecoration {
  id: string;
  kind: DecorationKind;
  x: number;
  y: number;
}

export interface MapProveedor {
  vendorId: string;
  name: string;
  slug: string;
  mapX?: number;
  mapY?: number;
}
