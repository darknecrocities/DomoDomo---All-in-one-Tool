// Nano (XNO) payment URI, as documented in
// https://docs.nano.org/integration-guides/the-basics/#uri-and-qr-code-standards
//   nano:nano_<address>[?amount=<raw>][&label=<label>][&message=<message>]
// The amount is always written in raw, the smallest unit: 1 XNO = 10^30 raw.

export const NANO_DECIMALS = 30;

// Converts a decimal XNO amount such as "1.5" into raw ("1500000000000000000000000000000").
// Returns null for anything that is not a plain non-negative decimal with at most 30 fraction digits.
export const xnoToRaw = (xno: string): string | null => {
  const match = xno.trim().match(/^(\d*)(?:\.(\d*))?$/);
  if (!match || (match[1] === '' && !match[2])) return null;
  const fraction = match[2] || '';
  if (fraction.length > NANO_DECIMALS) return null;
  const raw = BigInt((match[1] || '0') + fraction.padEnd(NANO_DECIMALS, '0'));
  return raw.toString();
};

// Total in raw for a typed XNO amount plus a whole-number tip percentage, computed
// on the raw integer so no digit is lost (the form's 2-decimal total would turn
// 0.001 XNO into "0.00"). A fraction of a raw in the tip is rounded up, so the
// request is never below amount + tip. Returns null for an invalid amount or tip.
export const nanoTotalRaw = (amountXno: string, tipPercent = 0): string | null => {
  const raw = xnoToRaw(amountXno);
  if (raw === null || !Number.isInteger(tipPercent) || tipPercent < 0) return null;
  const base = BigInt(raw);
  const tip = (base * BigInt(tipPercent) + 99n) / 100n;
  return (base + tip).toString();
};

export const buildNanoPaymentUri = (address: string, amountXno?: string, label?: string, message?: string): string =>
  buildNanoPaymentUriFromRaw(address, amountXno ? xnoToRaw(amountXno) : null, label, message);

// Same URI from an amount already in raw (a string of digits), e.g. from nanoTotalRaw.
export const buildNanoPaymentUriFromRaw = (address: string, raw?: string | null, label?: string, message?: string): string => {
  const params: string[] = [];
  if (raw && /^\d+$/.test(raw) && BigInt(raw) > 0n) params.push(`amount=${raw}`);
  if (label) params.push(`label=${encodeURIComponent(label)}`);
  if (message) params.push(`message=${encodeURIComponent(message)}`);
  return `nano:${address.trim()}${params.length ? `?${params.join('&')}` : ''}`;
};
