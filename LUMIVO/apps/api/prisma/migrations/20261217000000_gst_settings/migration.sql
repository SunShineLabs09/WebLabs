ALTER TABLE "Product" ALTER COLUMN "taxRateBps" SET DEFAULT 0;
ALTER TABLE "Product" ADD COLUMN "hsnCode" TEXT;

CREATE TABLE "TaxSettings" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "enabled" BOOLEAN NOT NULL DEFAULT false,
  "sellerLegalName" TEXT NOT NULL DEFAULT 'LUMIVO',
  "sellerTradeName" TEXT NOT NULL DEFAULT 'LUMIVO',
  "sellerGstin" TEXT,
  "sellerStateCode" TEXT,
  "sellerStateName" TEXT,
  "sellerAddress" TEXT,
  "sellerEmail" TEXT,
  "sellerPhone" TEXT,
  "logoUrl" TEXT,
  "signatureName" TEXT,
  "signatureImageUrl" TEXT,
  "cgstRateBps" INTEGER NOT NULL DEFAULT 0,
  "sgstRateBps" INTEGER NOT NULL DEFAULT 0,
  "igstRateBps" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "TaxSettings_pkey" PRIMARY KEY ("id")
);
INSERT INTO "TaxSettings" ("id", "updatedAt") VALUES ('default', CURRENT_TIMESTAMP);
