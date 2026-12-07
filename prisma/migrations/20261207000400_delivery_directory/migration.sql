ALTER TABLE "ShippingLocation" ADD COLUMN "verifiedById" UUID;

ALTER TABLE "ShippingLocation" ADD CONSTRAINT "ShippingLocation_verifiedById_fkey"
    FOREIGN KEY ("verifiedById") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "ShippingLocation_carrier_enabled_cashOnDelivery_verifiedUntil_idx"
    ON "ShippingLocation"("carrier", "enabled", "cashOnDelivery", "verifiedUntil");
