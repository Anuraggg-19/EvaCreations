import type { Money } from './types';
export function money(value: Money | null | undefined) {
  if (!value) return 'Available to shop soon';
  const whole = Number.isInteger(Number(value.amount));
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: value.currencyCode, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(Number(value.amount));
}
