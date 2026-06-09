-- Public-facing display name (distinct from the real/full name), unique when set.
ALTER TABLE "User" ADD COLUMN "displayName" TEXT;
CREATE UNIQUE INDEX "User_displayName_key" ON "User"("displayName");
