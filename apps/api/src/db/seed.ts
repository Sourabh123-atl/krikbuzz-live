import bcrypt from 'bcryptjs';
import { prisma } from './prisma.js';
import { env } from '../config/env.js';

interface SeedTeamDef {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  players: Array<{
    name: string;
    shortName: string;
    role: 'BATTER' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKET_KEEPER';
    battingOrder: number;
    bowlingOrder: number | null;
  }>;
}

export const DEMO_TEAMS: SeedTeamDef[] = [
  {
    id: 'team_mum',
    name: 'Mumbai Mariners',
    shortName: 'MUM',
    primaryColor: '#2563EB',
    secondaryColor: '#0EA5E9',
    players: [
      { name: 'Rohan Sharma', shortName: 'R. Sharma', role: 'BATTER', battingOrder: 1, bowlingOrder: null },
      { name: 'Ishan Kulkarni', shortName: 'I. Kulkarni', role: 'WICKET_KEEPER', battingOrder: 2, bowlingOrder: null },
      { name: 'Aarav Verma', shortName: 'A. Verma', role: 'BATTER', battingOrder: 3, bowlingOrder: null },
      { name: 'Surya Deshmukh', shortName: 'S. Deshmukh', role: 'BATTER', battingOrder: 4, bowlingOrder: null },
      { name: 'Kabir Pandya', shortName: 'K. Pandya', role: 'ALL_ROUNDER', battingOrder: 5, bowlingOrder: 4 },
      { name: 'Devansh Nair', shortName: 'D. Nair', role: 'ALL_ROUNDER', battingOrder: 6, bowlingOrder: 5 },
      { name: 'Rishi Thakur', shortName: 'R. Thakur', role: 'ALL_ROUNDER', battingOrder: 7, bowlingOrder: 3 },
      { name: 'Yash Chawla', shortName: 'Y. Chawla', role: 'BOWLER', battingOrder: 8, bowlingOrder: 2 },
      { name: 'Jasprit Rawat', shortName: 'J. Rawat', role: 'BOWLER', battingOrder: 9, bowlingOrder: 1 },
      { name: 'Tushar Patel', shortName: 'T. Patel', role: 'BOWLER', battingOrder: 10, bowlingOrder: 6 },
      { name: 'Pranav Rao', shortName: 'P. Rao', role: 'BOWLER', battingOrder: 11, bowlingOrder: null },
    ],
  },
  {
    id: 'team_blr',
    name: 'Bengaluru Apex',
    shortName: 'BLR',
    primaryColor: '#7C3AED',
    secondaryColor: '#A855F7',
    players: [
      { name: 'Viraj Menon', shortName: 'V. Menon', role: 'BATTER', battingOrder: 1, bowlingOrder: null },
      { name: 'Fafan Reddy', shortName: 'F. Reddy', role: 'BATTER', battingOrder: 2, bowlingOrder: null },
      { name: 'Rajat Gowda', shortName: 'R. Gowda', role: 'BATTER', battingOrder: 3, bowlingOrder: null },
      { name: 'Dinesh Hegde', shortName: 'D. Hegde', role: 'WICKET_KEEPER', battingOrder: 4, bowlingOrder: null },
      { name: 'Glenn Joshi', shortName: 'G. Joshi', role: 'ALL_ROUNDER', battingOrder: 5, bowlingOrder: 4 },
      { name: 'Anuj Bhat', shortName: 'A. Bhat', role: 'ALL_ROUNDER', battingOrder: 6, bowlingOrder: 5 },
      { name: 'Suyash Kapoor', shortName: 'S. Kapoor', role: 'ALL_ROUNDER', battingOrder: 7, bowlingOrder: 3 },
      { name: 'Mohit Siraj', shortName: 'M. Siraj', role: 'BOWLER', battingOrder: 8, bowlingOrder: 1 },
      { name: 'Harshal Shetty', shortName: 'H. Shetty', role: 'BOWLER', battingOrder: 9, bowlingOrder: 2 },
      { name: 'Varun Iyer', shortName: 'V. Iyer', role: 'BOWLER', battingOrder: 10, bowlingOrder: 6 },
      { name: 'Akash Deepan', shortName: 'A. Deepan', role: 'BOWLER', battingOrder: 11, bowlingOrder: null },
    ],
  },
  {
    id: 'team_che',
    name: 'Chennai Royals',
    shortName: 'CHE',
    primaryColor: '#EAB308',
    secondaryColor: '#1D4ED8',
    players: [
      { name: 'Ruturaj Subramanian', shortName: 'R. Subramanian', role: 'BATTER', battingOrder: 1, bowlingOrder: null },
      { name: 'Devon Krishnan', shortName: 'D. Krishnan', role: 'BATTER', battingOrder: 2, bowlingOrder: null },
      { name: 'Ajinkya Natarajan', shortName: 'A. Natarajan', role: 'BATTER', battingOrder: 3, bowlingOrder: null },
      { name: 'Shivam Sundar', shortName: 'S. Sundar', role: 'ALL_ROUNDER', battingOrder: 4, bowlingOrder: 5 },
      { name: 'Mahendra Balaji', shortName: 'M. Balaji', role: 'WICKET_KEEPER', battingOrder: 5, bowlingOrder: null },
      { name: 'Ravindra Ashwin', shortName: 'R. Ashwin', role: 'ALL_ROUNDER', battingOrder: 6, bowlingOrder: 3 },
      { name: 'Moeen Ganesh', shortName: 'M. Ganesh', role: 'ALL_ROUNDER', battingOrder: 7, bowlingOrder: 4 },
      { name: 'Deepak Chahar', shortName: 'D. Chahar', role: 'BOWLER', battingOrder: 8, bowlingOrder: 1 },
      { name: 'Matheesha Kumar', shortName: 'M. Kumar', role: 'BOWLER', battingOrder: 9, bowlingOrder: 2 },
      { name: 'Tushar Deshpande', shortName: 'T. Deshpande', role: 'BOWLER', battingOrder: 10, bowlingOrder: 6 },
      { name: 'Mahesh Karthik', shortName: 'M. Karthik', role: 'BOWLER', battingOrder: 11, bowlingOrder: null },
    ],
  },
  {
    id: 'team_del',
    name: 'Delhi Thunderbolts',
    shortName: 'DEL',
    primaryColor: '#1D4ED8',
    secondaryColor: '#EF4444',
    players: [
      { name: 'Prithvi Saxena', shortName: 'P. Saxena', role: 'BATTER', battingOrder: 1, bowlingOrder: null },
      { name: 'David Malhotra', shortName: 'D. Malhotra', role: 'BATTER', battingOrder: 2, bowlingOrder: null },
      { name: 'Rishabh Gill', shortName: 'R. Gill', role: 'WICKET_KEEPER', battingOrder: 3, bowlingOrder: null },
      { name: 'Tristan Sehgal', shortName: 'T. Sehgal', role: 'BATTER', battingOrder: 4, bowlingOrder: null },
      { name: 'Axar Chopra', shortName: 'A. Chopra', role: 'ALL_ROUNDER', battingOrder: 5, bowlingOrder: 3 },
      { name: 'Lalit Bedi', shortName: 'L. Bedi', role: 'ALL_ROUNDER', battingOrder: 6, bowlingOrder: 4 },
      { name: 'Sumit Mehra', shortName: 'S. Mehra', role: 'ALL_ROUNDER', battingOrder: 7, bowlingOrder: 5 },
      { name: 'Kuldeep Arora', shortName: 'K. Arora', role: 'BOWLER', battingOrder: 8, bowlingOrder: 2 },
      { name: 'Anrich Saini', shortName: 'A. Saini', role: 'BOWLER', battingOrder: 9, bowlingOrder: 1 },
      { name: 'Khaleel Khanna', shortName: 'K. Khanna', role: 'BOWLER', battingOrder: 10, bowlingOrder: 6 },
      { name: 'Mukesh Tiwari', shortName: 'M. Tiwari', role: 'BOWLER', battingOrder: 11, bowlingOrder: null },
    ],
  },
];

export async function ensureSeedData(): Promise<void> {
  // 1. Upsert teams & players
  for (const teamDef of DEMO_TEAMS) {
    await prisma.team.upsert({
      where: { id: teamDef.id },
      update: {
        name: teamDef.name,
        shortName: teamDef.shortName,
        primaryColor: teamDef.primaryColor,
        secondaryColor: teamDef.secondaryColor,
      },
      create: {
        id: teamDef.id,
        name: teamDef.name,
        shortName: teamDef.shortName,
        primaryColor: teamDef.primaryColor,
        secondaryColor: teamDef.secondaryColor,
      },
    });

    const existingPlayers = await prisma.player.findMany({
      where: { teamId: teamDef.id },
      orderBy: { battingOrder: 'asc' },
    });

    if (existingPlayers.length === 0) {
      await prisma.player.createMany({
        data: teamDef.players.map((p) => ({
          id: `${teamDef.id}_p${p.battingOrder}`,
          teamId: teamDef.id,
          name: p.name,
          shortName: p.shortName,
          role: p.role,
          battingOrder: p.battingOrder,
          bowlingOrder: p.bowlingOrder,
        })),
      });
    }
  }

  // 2. Ensure demo fan and admin accounts exist
  const demoPasswordHash = await bcrypt.hash('CricketDemo2026!', 10);
  await prisma.user.upsert({
    where: { email: 'fan@krikbuzz.live' },
    update: {},
    create: {
      username: 'demo_fan',
      displayName: 'Demo Fan',
      email: 'fan@krikbuzz.live',
      passwordHash: demoPasswordHash,
      role: 'FAN',
      points: 0,
    },
  });

  const adminPasswordHash = await bcrypt.hash('CricketAdmin2026!', 10);
  await prisma.user.upsert({
    where: { email: 'admin@krikbuzz.live' },
    update: {},
    create: {
      username: 'krikbuzz_admin',
      displayName: 'Match Admin',
      email: 'admin@krikbuzz.live',
      passwordHash: adminPasswordHash,
      role: 'ADMIN',
      points: 0,
    },
  });

  // 3. Ensure always-live match "demo" exists
  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {
      isFeatured: true,
      oversPerInnings: env.SIMULATOR_OVERS_PER_INNINGS,
    },
    create: {
      id: 'demo',
      title: 'T20 Premier Cup · Match 24',
      venue: 'Wankhede Arena, Mumbai',
      format: 'T20',
      oversPerInnings: env.SIMULATOR_OVERS_PER_INNINGS,
      status: 'LIVE',
      isFeatured: true,
      homeTeamId: 'team_mum',
      awayTeamId: 'team_blr',
      latestSequence: 0,
    },
  });

  // 4. Ensure secondary showcase matches exist for Match Center directory
  await prisma.match.upsert({
    where: { id: 't20-royals-thunder' },
    update: {},
    create: {
      id: 't20-royals-thunder',
      title: 'T20 Premier Cup · Match 25',
      venue: 'Chepauk Stadium, Chennai',
      format: 'T20',
      oversPerInnings: 20,
      status: 'UPCOMING',
      isFeatured: false,
      homeTeamId: 'team_che',
      awayTeamId: 'team_del',
      latestSequence: 0,
    },
  });
}

// Allow running directly via `npm run db:seed`
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('seed.ts') || process.argv[1].endsWith('seed.js'));

if (isDirectRun) {
  ensureSeedData()
    .then(() => {
      console.log('[seed] Seed completed successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[seed] Failed:', err);
      process.exit(1);
    });
}
