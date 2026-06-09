-- AlterTable
ALTER TABLE "Tournament" ADD COLUMN     "seriesId" TEXT;

-- CreateIndex
CREATE INDEX "Tournament_seriesId_idx" ON "Tournament"("seriesId");
