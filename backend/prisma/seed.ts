import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || 'bhagojishashank@gmail.com';
  const rawPassword = process.env.ADMIN_INITIAL_PASSWORD;
  if (!rawPassword) {
    throw new Error('[Seed Fatal] ADMIN_INITIAL_PASSWORD environment variable is required');
  }
  
  // Hash password using 10 salt rounds with bcrypt
  const salt = await bcrypt.genSalt(10);
  const passwordHash = await bcrypt.hash(rawPassword, salt);

  console.log('[Seed] Hashing password with bcrypt...');

  // Upsert primary Admin with explicit APPROVED status
  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash,
      role: 'ADMIN',
      status: 'APPROVED',
    },
    create: {
      email: adminEmail,
      fullName: 'Shashank Bhagoji',
      passwordHash, // Stored strictly as a bcrypt hash
      role: 'ADMIN',
      status: 'APPROVED',
    },
  });

  console.log(`[Seed] Admin user verified: ${admin.email} (Role: ${admin.role})`);

  // Upsert Primary Workspace
  let team = await prisma.team.findFirst({
    where: { ownerId: admin.id },
  });

  if (!team) {
    team = await prisma.team.create({
      data: {
        name: "Shashank's Workspace",
        description: 'Primary Team Workspace',
        ownerId: admin.id,
      },
    });

    await prisma.teamMember.create({
      data: {
        teamId: team.id,
        userId: admin.id,
        role: 'ADMIN',
      },
    });
    console.log(`[Seed] Created Workspace: ${team.name}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
