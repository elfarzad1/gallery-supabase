import { ProductItem, ProductStockStatus } from '../types/database';

export const RENEWAL_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export function getEffectiveStockStatus(
  product?: Partial<ProductItem> | null
): ProductStockStatus {
  const status = product?.stockStatus;
  if (
    status === 'out_of_stock_renewable' ||
    status === 'out_of_stock_permanent' ||
    status === 'in_stock'
  ) {
    return status;
  }
  return 'in_stock';
}

export function isRenewableExpired(
  product?: Partial<ProductItem> | null,
  now = Date.now()
): boolean {
  if (getEffectiveStockStatus(product) !== 'out_of_stock_renewable') {
    return false;
  }
  if (product?.renewalDeadlineAt != null && Number.isFinite(Number(product.renewalDeadlineAt))) {
    return Number(product.renewalDeadlineAt) <= now;
  }
  if (product?.outOfStockAt != null && Number.isFinite(Number(product.outOfStockAt))) {
    return Number(product.outOfStockAt) + RENEWAL_WINDOW_MS <= now;
  }
  return false;
}

export function getRenewalRemainingDays(
  product?: Partial<ProductItem> | null,
  now = Date.now()
): number | null {
  if (getEffectiveStockStatus(product) !== 'out_of_stock_renewable') {
    return null;
  }
  const deadline =
    product?.renewalDeadlineAt != null && Number.isFinite(Number(product.renewalDeadlineAt))
      ? Number(product.renewalDeadlineAt)
      : product?.outOfStockAt != null && Number.isFinite(Number(product.outOfStockAt))
      ? Number(product.outOfStockAt) + RENEWAL_WINDOW_MS
      : null;

  if (deadline === null) return null;
  const remainingMs = deadline - now;
  if (remainingMs <= 0) return 0;
  return Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
}

export function isProductPubliclyVisible(
  product?: Partial<ProductItem> | null,
  suspendedSellerIds?: Set<string>,
  now = Date.now()
): boolean {
  if (!product) return false;
  if (product.approved === false) return false;
  if (suspendedSellerIds && product.sellerId && suspendedSellerIds.has(product.sellerId)) {
    return false;
  }

  const stockStatus = getEffectiveStockStatus(product);
  if (stockStatus === 'out_of_stock_permanent') {
    return false;
  }
  if (stockStatus === 'out_of_stock_renewable' && isRenewableExpired(product, now)) {
    return false;
  }
  return true;
}
