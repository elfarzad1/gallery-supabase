import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type CartLineVariantMeta = {
  variantId?: string;
  variantLabel?: string;
  widthCm?: number;
  heightCm?: number;
};

export type CartLine = {
  productId: string;
  quantity: number;
  variantId?: string;
  variantLabel?: string;
  widthCm?: number;
  heightCm?: number;
};

type CartContextValue = {
  lines: CartLine[];
  add: (id: string, maxQty?: number | null, variant?: CartLineVariantMeta) => void;
  setQuantity: (id: string, quantity: number, maxQty?: number | null, variantId?: string) => void;
  remove: (id: string, variantId?: string) => void;
  clear: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const key = 'npv_cart_v1';

const cartLineMatches = (line: CartLine, productId: string, variantId?: string) =>
  line.productId === productId && (line.variantId || '') === (variantId || '');

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) || '[]');
      if (!Array.isArray(stored)) return [];
      return stored
        .filter(
          (line): line is CartLine =>
            typeof line?.productId === 'string' &&
            Number.isSafeInteger(line.quantity) &&
            line.quantity > 0 &&
            line.quantity <= 99
        )
        .map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          ...(typeof line.variantId === 'string' && line.variantId.trim() ? { variantId: line.variantId.trim() } : {}),
          ...(typeof line.variantLabel === 'string' && line.variantLabel.trim() ? { variantLabel: line.variantLabel.trim() } : {}),
          ...(typeof line.widthCm === 'number' && Number.isFinite(line.widthCm) ? { widthCm: line.widthCm } : {}),
          ...(typeof line.heightCm === 'number' && Number.isFinite(line.heightCm) ? { heightCm: line.heightCm } : {}),
        }));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(lines));
    } catch {
      /* Browsing can continue without persistence. */
    }
  }, [lines]);

  const resolveCap = (maxQty?: number | null) =>
    maxQty != null && Number.isFinite(maxQty) && maxQty >= 1 ? Math.min(99, Math.floor(maxQty)) : 99;

  const setQuantity = (productId: string, quantity: number, maxQty?: number | null, variantId?: string) => {
    const cap = resolveCap(maxQty);
    setLines((current) =>
      quantity <= 0
        ? current.filter((line) => !cartLineMatches(line, productId, variantId))
        : current.some((line) => cartLineMatches(line, productId, variantId))
        ? current.map((line) =>
            cartLineMatches(line, productId, variantId)
              ? { ...line, quantity: Math.min(cap, Math.floor(quantity)) }
              : line
          )
        : [
            ...current,
            {
              productId,
              quantity: Math.min(cap, Math.floor(quantity)),
              ...(variantId ? { variantId } : {}),
            },
          ]
    );
  };

  const add = (productId: string, maxQty?: number | null, variant?: CartLineVariantMeta) => {
    const cap = resolveCap(maxQty);
    const variantId = variant?.variantId?.trim() || undefined;
    setLines((current) =>
      current.some((line) => cartLineMatches(line, productId, variantId))
        ? current.map((line) =>
            cartLineMatches(line, productId, variantId)
              ? {
                  ...line,
                  quantity: Math.min(cap, line.quantity + 1),
                  ...(variant?.variantLabel ? { variantLabel: variant.variantLabel } : {}),
                  ...(variant?.widthCm ? { widthCm: variant.widthCm } : {}),
                  ...(variant?.heightCm ? { heightCm: variant.heightCm } : {}),
                }
              : line
          )
        : [
            ...current,
            {
              productId,
              quantity: 1,
              ...(variantId ? { variantId } : {}),
              ...(variant?.variantLabel ? { variantLabel: variant.variantLabel } : {}),
              ...(variant?.widthCm ? { widthCm: variant.widthCm } : {}),
              ...(variant?.heightCm ? { heightCm: variant.heightCm } : {}),
            },
          ]
    );
  };

  const remove = (productId: string, variantId?: string) => {
    setLines((current) => current.filter((line) => !cartLineMatches(line, productId, variantId)));
  };

  return (
    <CartContext.Provider
      value={{
        lines,
        add,
        setQuantity,
        remove,
        clear: () => setLines([]),
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const value = useContext(CartContext);
  if (!value) throw new Error('CartProvider is missing');
  return value;
}
