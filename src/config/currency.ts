export interface CurrencyConfig {
  code: 'CLP' | 'USD' | 'PEN' | 'MXN' | 'EUR';
  locale: string;
  symbol: string;
  decimals: number;
  label: string;
}

/**
 * Constante global de moneda configurable.
 * Por defecto CLP con formato local chileno y separador de miles.
 */
export const GLOBAL_CURRENCY_CONFIG: CurrencyConfig = {
  code: 'CLP',
  locale: 'es-CL',
  symbol: '$',
  decimals: 0,
  label: 'Peso Chileno (CLP)',
};

export function formatCurrency(
  amount: number,
  config: CurrencyConfig = GLOBAL_CURRENCY_CONFIG
): string {
  const safeValue = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(config.locale, {
    style: 'currency',
    currency: config.code,
    minimumFractionDigits: config.decimals,
    maximumFractionDigits: config.decimals,
  }).format(safeValue);
}

export function formatNumber(
  value: number,
  decimals = 0,
  locale: string = GLOBAL_CURRENCY_CONFIG.locale
): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safeValue);
}

export function formatPercent(value: number, decimals = 1): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return `${formatNumber(safeValue * 100, decimals)}%`;
}

export function formatDateCL(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('T')[0].split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatMonthYearCL(periodYYYYMM: string): string {
  const [year, month] = periodYYYYMM.split('-');
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
  ];
  const idx = Number(month) - 1;
  if (idx < 0 || idx > 11 || !year) return periodYYYYMM;
  return `${months[idx]} ${year}`;
}
