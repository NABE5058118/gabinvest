-- AlterTable
ALTER TABLE "Object"
  ADD COLUMN "oldPrice" INTEGER,
  ADD COLUMN "oldPriceLabel" TEXT,
  ADD COLUMN "oldPricePerSqm" INTEGER,
  ADD COLUMN "oldPricePerSqmMin" INTEGER;
