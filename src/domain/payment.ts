export const PAYMENT_METHOD = "cash_on_delivery" as const;
export const PAYMENT_LABEL_UK = "Оплата при отриманні (післяплата)";

export function isEligibleDelivery(service: { enabled: boolean; cashOnDeliverySupported: boolean }) {
  return service.enabled && service.cashOnDeliverySupported;
}
