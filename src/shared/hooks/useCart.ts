import { useState, useEffect, useCallback, useMemo } from "react";
import type { Id } from "../../../convex/_generated/dataModel";

export interface CartLineOption {
  optionId: Id<"options">;
  groupName: string;
  optionName: string;
  priceDelta: number;
}

interface CartItem {
  // Stable identity for a cart line: same product + same option selection
  // collapses into one line; different selections are separate lines.
  lineId: string;
  productId: Id<"products">;
  productName: string;
  unitPrice: number; // base (+promo) + sum of selected option deltas
  quantity: number;
  notes?: string;
  imageUrl?: string;
  options?: CartLineOption[];
}

interface Cart {
  vendorId: Id<"vendors">;
  vendorSlug: string;
  branchId?: Id<"branches">;
  branchSlug?: string;
  items: CartItem[];
}

// A line to add to the cart. The caller (item detail page) resolves the
// composed unitPrice + the selected options.
export interface AddLinePayload {
  productId: Id<"products">;
  productName: string;
  unitPrice: number;
  imageUrl?: string;
  notes?: string;
  options?: CartLineOption[];
}

function getStorageKey(vendorId: string): string {
  return `ventho_cart_${vendorId}`;
}

function saveCart(vendorId: string, cart: Cart): void {
  try {
    localStorage.setItem(getStorageKey(vendorId), JSON.stringify(cart));
  } catch {
    // localStorage may be full or unavailable
  }
}

// Deterministic line identity: productId alone when there are no options (so it
// merges like before), otherwise productId + the sorted option ids.
export function computeLineId(
  productId: string,
  options?: CartLineOption[],
): string {
  if (!options || options.length === 0) return productId;
  const ids = options.map((o) => o.optionId.toString()).sort();
  return `${productId}#${ids.join("-")}`;
}

// Legacy carts (pre-options) stored items keyed by productId with no lineId.
function normalizeItem(item: CartItem): CartItem {
  return {
    ...item,
    lineId: item.lineId ?? computeLineId(item.productId, item.options),
  };
}

export function useCart() {
  const [vendorId, setVendorId] = useState<Id<"vendors"> | null>(null);
  const [vendorSlug, setVendorSlug] = useState<string>("");
  const [branchId, setBranchId] = useState<Id<"branches"> | undefined>(undefined);
  const [branchSlug, setBranchSlug] = useState<string | undefined>(undefined);
  const [items, setItems] = useState<CartItem[]>([]);

  // Recover cart from localStorage on mount
  useEffect(() => {
    const keys = Object.keys(localStorage);
    for (const key of keys) {
      if (key.startsWith("ventho_cart_")) {
        try {
          const raw = localStorage.getItem(key);
          if (raw) {
            const cart = JSON.parse(raw) as Cart;
            if (cart.vendorId && cart.items) {
              setVendorId(cart.vendorId);
              setVendorSlug(cart.vendorSlug);
              setBranchId(cart.branchId);
              setBranchSlug(cart.branchSlug);
              setItems(cart.items.map(normalizeItem));
              return; // Only recover one cart
            }
          }
        } catch {
          // Corrupted data, skip
        }
      }
    }
  }, []);

  // Persist cart to localStorage whenever it changes
  useEffect(() => {
    if (vendorId && items.length > 0) {
      saveCart(vendorId, { vendorId, vendorSlug, branchId, branchSlug, items });
    } else if (vendorId && items.length === 0) {
      // Remove empty cart from storage
      try {
        localStorage.removeItem(getStorageKey(vendorId));
      } catch {
        // Ignore
      }
      setVendorId(null);
      setVendorSlug("");
      setBranchId(undefined);
      setBranchSlug(undefined);
    }
  }, [vendorId, vendorSlug, branchId, branchSlug, items]);

  // Add `quantity` units of a fully-resolved line. Merges into an existing line
  // when the same product + option selection is already present.
  const addLine = useCallback(
    (
      newVendorId: Id<"vendors">,
      newVendorSlug: string,
      line: AddLinePayload,
      quantity = 1,
      newBranchId?: Id<"branches">,
      newBranchSlug?: string,
    ) => {
      if (quantity <= 0) return;
      const lineId = computeLineId(line.productId, line.options);
      const newItem: CartItem = {
        lineId,
        productId: line.productId,
        productName: line.productName,
        unitPrice: line.unitPrice,
        quantity,
        notes: line.notes,
        imageUrl: line.imageUrl,
        options: line.options,
      };

      // Different vendor → clear and switch
      if (vendorId && vendorId !== newVendorId) {
        try {
          localStorage.removeItem(getStorageKey(vendorId));
        } catch {
          // Ignore
        }
        setVendorId(newVendorId);
        setVendorSlug(newVendorSlug);
        setBranchId(newBranchId);
        setBranchSlug(newBranchSlug);
        setItems([newItem]);
        return;
      }

      if (!vendorId) {
        setVendorId(newVendorId);
        setVendorSlug(newVendorSlug);
        setBranchId(newBranchId);
        setBranchSlug(newBranchSlug);
      }

      setItems((prev) => {
        const existing = prev.find((i) => i.lineId === lineId);
        if (existing) {
          return prev.map((i) =>
            i.lineId === lineId
              ? { ...i, quantity: i.quantity + quantity }
              : i,
          );
        }
        return [...prev, newItem];
      });
    },
    [vendorId],
  );

  const removeItem = useCallback((lineId: string) => {
    setItems((prev) => prev.filter((i) => i.lineId !== lineId));
  }, []);

  const updateQuantity = useCallback((lineId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.lineId !== lineId));
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.lineId === lineId ? { ...i, quantity } : i)),
    );
  }, []);

  const clearCart = useCallback(() => {
    if (vendorId) {
      try {
        localStorage.removeItem(getStorageKey(vendorId));
      } catch {
        // Ignore
      }
    }
    setVendorId(null);
    setVendorSlug("");
    setBranchId(undefined);
    setBranchSlug(undefined);
    setItems([]);
  }, [vendorId]);

  const total = useMemo(
    () => items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    [items],
  );

  const itemCount = useMemo(
    () => items.reduce((sum, i) => sum + i.quantity, 0),
    [items],
  );

  return {
    vendorId,
    vendorSlug,
    branchId,
    branchSlug,
    items,
    addLine,
    removeItem,
    updateQuantity,
    clearCart,
    total,
    itemCount,
    isEmpty: items.length === 0,
  };
}
