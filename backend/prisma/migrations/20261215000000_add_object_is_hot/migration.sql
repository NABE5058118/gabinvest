-- AlterTable
ALTER TABLE "Object" ADD COLUMN "isHot" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Object_isHot_idx" ON "Object"("isHot");
