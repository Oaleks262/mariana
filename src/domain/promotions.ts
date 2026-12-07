export function promoCode(value: string) {
  const normalized = value.trim().toUpperCase();
  return /^[A-Z0-9-]{3,24}$/.test(normalized) ? normalized : null;
}

export function promotionDiscount(
  promo: { active: boolean; endsAt: Date; minimum: number; usageLimit: number; used: number; fixedKopecks: number | null; basisPoints: number | null },
  subtotal: number,
  now = new Date(),
) {
  if (!promo.active || promo.endsAt <= now || promo.used >= promo.usageLimit ||
      subtotal < promo.minimum || !Number.isSafeInteger(subtotal) || subtotal < 2) return null;
  const amount = promo.fixedKopecks ?? Number(BigInt(subtotal) * BigInt(promo.basisPoints ?? 0) / 10000n);
  return amount > 0 ? Math.min(amount, subtotal - 1) : null;
}
