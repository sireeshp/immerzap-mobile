/** Money in minor units, written in its own currency ("$18.50"). Play chips and unknown codes fall back to "18.50 CHIPS". */
export function cash(minor: number, currency = 'USD'): string {
  const value = minor / 100;
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency.toUpperCase() }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency.toUpperCase()}`;
  }
}

/** The sign in front of an amount being typed. */
export function symbol(currency = 'USD'): string {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency.toUpperCase() }).formatToParts(0).find(p => p.type === 'currency')?.value ?? '';
  } catch {
    return '';
  }
}

const inIndia = (() => {
  try {
    const o = new Intl.NumberFormat().resolvedOptions();
    return /-IN\b/.test(o.locale) || /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone ?? '');
  } catch { return false; }
})();

/** A big count in a few characters: 1K, 12.5K, 3.2M; in India 1K, 2.5L (lakh), 3Cr (crore). Under 1,000 stays whole. */
export function compact(n: number, india = inIndia): string {
  const v = Math.abs(n);
  const fmt = (x: number) => String(Math.round(x * 10) / 10);
  const steps: [number, string][] = india
    ? [[1e7, 'Cr'], [1e5, 'L'], [1e3, 'K']]
    : [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [size, tag] of steps) if (v >= size) return `${n < 0 ? '-' : ''}${fmt(v / size)}${tag}`;
  return String(n);
}
