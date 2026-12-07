ALTER TYPE "OrderStatus" ADD VALUE 'SHIPPED';

CREATE TABLE "ManualShipment" (
    "orderId" UUID NOT NULL,
    "carrier" "Carrier" NOT NULL,
    "trackingNumber" TEXT NOT NULL,
    "dispatchedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ManualShipment_pkey" PRIMARY KEY ("orderId"),
    CONSTRAINT "ManualShipment_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Shipment_tracking_shape" CHECK ("trackingNumber" ~ '^[A-Z0-9]{8,32}$')
);

CREATE UNIQUE INDEX "ManualShipment_carrier_trackingNumber_key" ON "ManualShipment"("carrier", "trackingNumber");
