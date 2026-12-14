-- Anchor tenant concept is no longer used.
ALTER TABLE "Object" DROP COLUMN IF EXISTS "anchorTenantName";

DROP INDEX IF EXISTS "Tenant_isAnchor_name_idx";
ALTER TABLE "Tenant" DROP COLUMN IF EXISTS "isAnchor";
CREATE INDEX IF NOT EXISTS "Tenant_name_idx" ON "Tenant"("name");
