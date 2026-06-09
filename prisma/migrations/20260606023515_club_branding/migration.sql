-- AlterTable
ALTER TABLE "ClubSettings" ADD COLUMN     "clubName" TEXT,
ADD COLUMN     "logoContentType" TEXT,
ADD COLUMN     "logoData" BYTEA,
ADD COLUMN     "logoUpdatedAt" TIMESTAMP(3);
