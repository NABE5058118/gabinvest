-- CreateEnum
CREATE TYPE "DealType" AS ENUM ('sale', 'rent');

-- AlterTable
ALTER TABLE "Object" 
  DROP COLUMN "leaseStartDate",
  DROP COLUMN "leaseEndDate",
  DROP COLUMN "yieldPercent",
  ADD COLUMN "dealType" "DealType" NOT NULL DEFAULT 'sale',
  ADD COLUMN "priceLabel" TEXT,
  ADD COLUMN "pricePerSqm" INTEGER,
  ADD COLUMN "pricePerSqmMin" INTEGER,
  ADD COLUMN "landArea" DOUBLE PRECISION,
  ADD COLUMN "cadastreNumber" TEXT,
  ADD COLUMN "paybackYears" INTEGER,
  ADD COLUMN "leaseEndYear" INTEGER,
  ALTER COLUMN "price" DROP NOT NULL,
  ALTER COLUMN "area" TYPE DOUBLE PRECISION,
  ALTER COLUMN "area" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "Object_leaseEndYear_idx" ON "Object"("leaseEndYear");