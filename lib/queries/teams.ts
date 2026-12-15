import { prisma } from "@/lib/db";
import { randomBytes } from "crypto";
import { detachTeamMember } from "./event-removals.mjs";

function generateInviteCode(): string {
  return randomBytes(4).toString("hex").toUpperCase();
}

function verifyRegistrationWindow(opensAt?: Date | null, closesAt?: Date | null) {
  const now = new Date();
  if (opensAt && now < new Date(opensAt)) {
    throw new Error("Registration has not opened yet");
  }
  if (closesAt && now > new Date(closesAt)) {
    throw new Error("Registration deadline has passed");
  }
}

export async function getTeamForUser(eventId: string, userId: string) {
  const member = await prisma.teamMember.findFirst({
    where: { userId, team: { eventId } },
    include: {
      team: {
        include: {
          members: { include: { user: true } },
          submission: true,
        },
      },
    },
  });
  return member ? member.team : null;
}

export async function getOpenTeams(eventId: string, skillFilter?: string) {
  const teams = await prisma.team.findMany({
    where: {
      eventId,
      isOpen: true,
      ...(skillFilter ? { lookingFor: { has: skillFilter } } : {}),
    },
    include: {
      members: { include: { user: true } },
      event: { select: { maxTeamSize: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return teams.filter((t) => t.members.length < t.event.maxTeamSize);
}

export async function createTeam(
  eventId: string,
  userId: string,
  name: string,
  isOpen = true,
  lookingFor: string[] = [],
) {
  return prisma.$transaction(async (tx) => {
    // Serialize implicit registrations with organizer removals for this event.
    const [event] = await tx.$queryRaw<
      { registrationOpensAt: Date | null; registrationClosesAt: Date | null }[]
    >`
      SELECT "registrationOpensAt", "registrationClosesAt" FROM "Event"
      WHERE "id" = ${eventId} FOR NO KEY UPDATE
    `;
    if (!event) throw new Error("Event not found");
    verifyRegistrationWindow(event.registrationOpensAt, event.registrationClosesAt);

    const existingTeam = await tx.teamMember.findFirst({
      where: { userId, team: { eventId } },
    });
    if (existingTeam) throw new Error("User is already in a team for this event");

    await tx.registration.upsert({
      where: { eventId_userId: { eventId, userId } },
      update: {},
      create: { eventId, userId },
    });

    return tx.team.create({
      data: {
        eventId,
        name,
        inviteCode: generateInviteCode(),
        isOpen,
        lookingFor,
        members: { create: { userId, role: "LEADER" } },
      },
      include: {
        members: { include: { user: true } },
      },
    });
  }, { isolationLevel: "ReadCommitted" });
}

export async function joinTeamByInviteCode(
  eventId: string,
  userId: string,
  inviteCode: string,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${eventId} FOR NO KEY UPDATE`;

    const existingTeam = await tx.teamMember.findFirst({
      where: { userId, team: { eventId } },
    });
    if (existingTeam) throw new Error("User is already in a team for this event");

    const [lockedTeam] = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "Team"
      WHERE "eventId" = ${eventId} AND "inviteCode" = ${inviteCode}
      FOR UPDATE
    `;
    if (!lockedTeam) throw new Error("Invalid invite code");

    const team = await tx.team.findUniqueOrThrow({
      where: { id: lockedTeam.id, eventId },
      include: {
        members: true,
        event: { select: { maxTeamSize: true, registrationOpensAt: true, registrationClosesAt: true } },
      },
    });
    if (team.members.length === 0) throw new Error("This team no longer accepts members");
    verifyRegistrationWindow(team.event.registrationOpensAt, team.event.registrationClosesAt);
    if (team.members.length >= team.event.maxTeamSize) {
      throw new Error("Team has reached maximum team size");
    }

    await tx.registration.upsert({
      where: { eventId_userId: { eventId, userId } },
      update: {},
      create: { eventId, userId },
    });
    return tx.teamMember.create({
      data: { teamId: team.id, userId, role: "MEMBER" },
    });
  }, { isolationLevel: "ReadCommitted" });
}

export async function leaveTeam(eventId: string, userId: string) {
  await prisma.$transaction(async (tx) => {
    const removed = await detachTeamMember(tx, eventId, userId);
    if (!removed) throw new Error("Not a member of any team");
  }, { isolationLevel: "ReadCommitted" });
}

export async function updateTeamLookingFor(
  eventId: string,
  teamId: string,
  userId: string,
  lookingFor: string[],
) {
  const member = await prisma.teamMember.findFirst({
    where: { teamId, userId, team: { eventId } },
  });
  if (!member) throw new Error("Not authorized to update this team");

  return prisma.team.update({
    where: { id: teamId, eventId },
    data: { lookingFor },
  });
}
