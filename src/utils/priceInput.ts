export function priceDigits(value: string): string {
  return value.replace(/[?-?]/g, c => String(c.charCodeAt(0) - 1776)).replace(/[?-?]/g, c => String(c.charCodeAt(0) - 1632)).replace(/[^0-9]/g, '');
}
export function formatPriceInput(value: string): string {
  return value.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
