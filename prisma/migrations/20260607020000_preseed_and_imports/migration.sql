-- Pre-seeded (provisional) members + imported historical tournaments.
ALTER TYPE "UserStatus" ADD VALUE IF NOT EXISTS 'PROVISIONAL' BEFORE 'INVITED';
ALTER TABLE "Tournament" ADD COLUMN "imported" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "TournamentTemplate" ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false;
