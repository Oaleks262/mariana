export function normalizedUkrainianPhone(value: string) {
  const compact = value.replace(/[ ()-]/g, "");
  const normalized = /^0\d{9}$/.test(compact) ? `+38${compact}` : compact.replace(/^380/, "+380");
  return /^\+380\d{9}$/.test(normalized) ? normalized : null;
}
