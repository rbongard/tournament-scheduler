import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@example.com";

  // Club settings singleton.
  await prisma.clubSettings.upsert({
    where: { id: "club" },
    update: {},
    create: { id: "club", timezone: "America/Toronto" },
  });

  // First Admin — bootstraps the invite-only club.
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { roles: ["MEMBER", "HOST", "ADMIN"], status: "ACTIVE" },
    create: {
      email: adminEmail,
      name: "Club Admin",
      roles: ["MEMBER", "HOST", "ADMIN"],
      status: "ACTIVE",
      skillLevel: 4.0,
    },
  });
  console.log(`✔ Admin user ready: ${admin.email}`);

  // Sample templates demonstrating the rotation engine + cycles.
  const fivePlayer = await prisma.tournamentTemplate.upsert({
    where: { id: "seed-5-player-mixer" },
    update: {},
    create: {
      id: "seed-5-player-mixer",
      name: "5-Player Mixer (short, to 11)",
      formatType: "INDIVIDUAL_ROUND_ROBIN",
      partnerCycles: 1,
      minPlayers: 4,
      maxPlayers: 5,
      courtCount: 1,
      capacity: 5,
      alternateSlots: 1,
      gameTo: 11,
      pointsPerWin: 2,
      reminderCadence: [{ offset: "24h" }, { offset: "6h" }],
      createdById: admin.id,
    },
  });
  console.log(`✔ Template ready: ${fivePlayer.name}`);

  const fourPlayerLong = await prisma.tournamentTemplate.upsert({
    where: { id: "seed-4-player-double" },
    update: {},
    create: {
      id: "seed-4-player-double",
      name: "4-Player Mixer (long, 2 cycles, to 7)",
      formatType: "INDIVIDUAL_ROUND_ROBIN",
      partnerCycles: 2,
      minPlayers: 4,
      maxPlayers: 4,
      courtCount: 1,
      capacity: 4,
      alternateSlots: 2,
      gameTo: 7,
      pointsPerWin: 2,
      reminderCadence: [{ offset: "24h" }, { offset: "6h" }, { offset: "1h" }],
      createdById: admin.id,
    },
  });
  console.log(`✔ Template ready: ${fourPlayerLong.name}`);

  const singles = await prisma.tournamentTemplate.upsert({
    where: { id: "seed-singles-rr" },
    update: {},
    create: {
      id: "seed-singles-rr",
      name: "Singles Round Robin (1v1, to 11)",
      formatType: "SINGLES_ROUND_ROBIN",
      partnerCycles: 1,
      minPlayers: 2,
      maxPlayers: 8,
      courtCount: 2,
      capacity: 8,
      alternateSlots: 1,
      gameTo: 11,
      pointsPerWin: 2,
      reminderCadence: [{ offset: "24h" }, { offset: "6h" }],
      createdById: admin.id,
    },
  });
  console.log(`✔ Template ready: ${singles.name}`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
