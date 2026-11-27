import type { ChangeEvent } from 'react';

const currencyFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export const parseCurrencyDigits = (value: string): number => {
  const digits = value.replace(/\D/g, '');
  return digits ? Number(digits) / 100 : 0;
};

export const parseCurrencyInput = (event: ChangeEvent<HTMLInputElement>): number => {
  const input = event.currentTarget;
  const amount = parseCurrencyDigits(input.value);
  requestAnimationFrame(() => {
    const cursor = input.value.length;
    input.setSelectionRange(cursor, cursor);
  });
  return amount;
};

export const formatCurrencyInput = (value: number | string | null | undefined): string => {
  const normalized = typeof value === 'string' && value.includes(',')
    ? value.replace(/\./g, '').replace(',', '.')
    : value;
  const amount = Number(normalized);
  return currencyFormatter.format(Number.isFinite(amount) ? amount : 0);
};
