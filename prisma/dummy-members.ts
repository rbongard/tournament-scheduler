import { PrismaClient, type Role } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Seed dummy members for local testing. Idempotent (stable ids). Emails use
 * @example.com so no real mail is ever sent to them. In dev you can "log in" as
 * any of them — the magic link is shown on screen at /signin/verify.
 *
 * Run: pnpm db:seed:dummy
 */
const MEMBERS: {
  id: string;
  name: string;
  email: string;
  skillLevel: number;
  duprRating?: number;
  roles?: Role[];
}[] = [
  { id: "dummy-alex", name: "Alex Carter", email: "alex@example.com", skillLevel: 3.5, duprRating: 3.41 },
  { id: "dummy-bri", name: "Bri Singh", email: "bri@example.com", skillLevel: 4.0, roles: ["MEMBER", "HOST"] },
  { id: "dummy-chen", name: "Chen Wu", email: "chen@example.com", skillLevel: 3.0 },
  { id: "dummy-dana", name: "Dana Lopez", email: "dana@example.com", skillLevel: 4.5, duprRating: 4.62 },
  { id: "dummy-evan", name: "Evan Brooks", email: "evan@example.com", skillLevel: 2.5 },
  { id: "dummy-fiona", name: "Fiona Reilly", email: "fiona@example.com", skillLevel: 3.5 },
  { id: "dummy-grace", name: "Grace Kim", email: "grace@example.com", skillLevel: 4.0, duprRating: 3.98 },
  { id: "dummy-henry", name: "Henry Patel", email: "henry@example.com", skillLevel: 3.0 },
  { id: "dummy-iris", name: "Iris Nolan", email: "iris@example.com", skillLevel: 5.0, duprRating: 5.12 },
  { id: "dummy-jack", name: "Jack Doyle", email: "jack@example.com", skillLevel: 2.0 },
];

async function main() {
  for (const m of MEMBERS) {
    await prisma.user.upsert({
      where: { id: m.id },
      update: {
        name: m.name,
        skillLevel: m.skillLevel,
        duprRating: m.duprRating ?? null,
        roles: m.roles ?? ["MEMBER"],
        status: "ACTIVE",
      },
      create: {
        id: m.id,
        email: m.email,
        name: m.name,
        skillLevel: m.skillLevel,
        duprRating: m.duprRating ?? null,
        roles: m.roles ?? ["MEMBER"],
        status: "ACTIVE",
      },
    });
    console.log(`✔ ${m.name} <${m.email}> (${m.skillLevel.toFixed(1)})`);
  }
  console.log(`\n${MEMBERS.length} dummy members ready.`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
