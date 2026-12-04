const meterFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
  useGrouping: false,
});

export function formatMeterValue(value: number): string {
  return meterFormatter.format(value);
}

export function formatNormValue(value: number, unit: string): string {
  const cleanUnit = unit.trim();
  if (/^[+-]?\d+(?:[.,]\d+)?\s*%/.test(cleanUnit)) return cleanUnit;
  const meters = /^(?:×\s*\d+(?:\.\d+)?\s*)?m(?:$|[\s/])/.test(cleanUnit);
  return ((meters ? formatMeterValue(value) : String(value)) + " " + cleanUnit).trim();
}
