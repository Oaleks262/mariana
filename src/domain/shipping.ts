export type CarrierCode = "NOVA_POSHTA" | "UKRPOSHTA";
export type DeliveryMethod = "branch" | "locker" | "courier";

export type Parcel = {
  weightGrams: number;
  dimensionsMm: readonly [number, number, number];
};

export type Destination = {
  carrier: CarrierCode;
  reference: string;
  method: DeliveryMethod;
  address: string;
  enabled: boolean;
  cashOnDelivery: "verified" | "unsupported" | "unknown";
  verifiedUntil: Date;
  limits?: { maxWeightGrams: number; maxDimensionsMm: Parcel["dimensionsMm"] };
};

export type DeliveryEstimate = {
  carrierDeliveryKopecks: number | null;
  carrierCommissionKopecks: number | null;
  expiresAt: Date;
};

export interface ShippingProvider {
  readonly carrier: CarrierCode;
  searchSettlements(input: { query: string; page: number }): Promise<{ reference: string; name: string; region?: string }[]>;
  findDestinations(input: { settlementReference: string; query: string; page: number }): Promise<Destination[]>;
  quote?(input: { destination: Destination; parcels: Parcel[]; cashOnDeliveryKopecks: number }): Promise<DeliveryEstimate>;
}

export type DeliveryIssue = "unverified" | "cash-on-delivery" | "parcel" | "size";

const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0;

export function deliveryIssue(destination: Destination, parcel: Parcel, now: Date): DeliveryIssue | null {
  if (!destination.enabled || !(destination.verifiedUntil > now)) return "unverified";
  if (destination.cashOnDelivery !== "verified") return "cash-on-delivery";
  if (!positiveInteger(parcel.weightGrams) || !parcel.dimensionsMm.every(positiveInteger)) return "parcel";
  const limits = destination.limits;
  if (!limits) return destination.method === "locker" ? "size" : null;
  if (!positiveInteger(limits.maxWeightGrams) || !limits.maxDimensionsMm.every(positiveInteger)) return "unverified";
  const parcelEdges = [...parcel.dimensionsMm].sort((a, b) => a - b);
  const limitEdges = [...limits.maxDimensionsMm].sort((a, b) => a - b);
  return parcel.weightGrams > limits.maxWeightGrams || parcelEdges.some((edge, i) => edge > limitEdges[i]) ? "size" : null;
}

export const deliveryIssueText: Record<DeliveryIssue, string> = {
  unverified: "Цей спосіб доставки зараз не підтверджено.",
  "cash-on-delivery": "Для цієї адреси перевізник не підтвердив післяплату.",
  parcel: "Потрібно перевірити вагу та розміри упакованого замовлення.",
  size: "Пункт доставки не підтверджений для коробки такої ваги чи розміру.",
};
