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

export const buildNanoPaymentUri = (address: string, amountXno?: string, label?: string, message?: string): string => {
  const params: string[] = [];
  const raw = amountXno ? xnoToRaw(amountXno) : null;
  if (raw && raw !== '0') params.push(`amount=${raw}`);
  if (label) params.push(`label=${encodeURIComponent(label)}`);
  if (message) params.push(`message=${encodeURIComponent(message)}`);
  return `nano:${address.trim()}${params.length ? `?${params.join('&')}` : ''}`;
};
