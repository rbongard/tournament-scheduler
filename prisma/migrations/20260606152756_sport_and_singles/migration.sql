-- CreateEnum
CREATE TYPE "Sport" AS ENUM ('PICKLEBALL', 'TENNIS');

-- AlterEnum
ALTER TYPE "FormatType" ADD VALUE 'SINGLES_ROUND_ROBIN';

-- AlterTable
ALTER TABLE "ClubSettings" ADD COLUMN     "sport" "Sport" NOT NULL DEFAULT 'PICKLEBALL';
