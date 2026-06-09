-- CreateTable: Group
CREATE TABLE "Group" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Group_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Group_archived_idx" ON "Group"("archived");

-- CreateTable: GroupManager
CREATE TABLE "GroupManager" (
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "GroupManager_pkey" PRIMARY KEY ("groupId","userId")
);

-- AddColumn: Tournament.groupId (nullable first, backfilled below)
ALTER TABLE "Tournament" ADD COLUMN "groupId" TEXT;

-- Backfill: create the "Summer 2026" group owned by the earliest admin, and put
-- every existing tournament in it so the column can become mandatory.
INSERT INTO "Group" ("id","name","archived","createdById","createdAt","updatedAt")
VALUES (
    'grp_summer_2026',
    'Summer 2026',
    false,
    (SELECT "id" FROM "User" WHERE 'ADMIN' = ANY("roles") ORDER BY "createdAt" ASC LIMIT 1),
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
);

INSERT INTO "GroupManager" ("groupId","userId")
SELECT 'grp_summer_2026', "id" FROM "User" WHERE 'ADMIN' = ANY("roles") ORDER BY "createdAt" ASC LIMIT 1;

UPDATE "Tournament" SET "groupId" = 'grp_summer_2026' WHERE "groupId" IS NULL;

-- Now make it required.
ALTER TABLE "Tournament" ALTER COLUMN "groupId" SET NOT NULL;
CREATE INDEX "Tournament_groupId_idx" ON "Tournament"("groupId");

-- Foreign keys
ALTER TABLE "Group" ADD CONSTRAINT "Group_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "GroupManager" ADD CONSTRAINT "GroupManager_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroupManager" ADD CONSTRAINT "GroupManager_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tournament" ADD CONSTRAINT "Tournament_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
