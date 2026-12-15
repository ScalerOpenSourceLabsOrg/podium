export async function removeEventRole(prisma, slug, userId, role) {
  if (role !== "ORGANIZER" && role !== "JUDGE") throw new Error("Invalid event role.");

  return prisma.$transaction(async (tx) => {
    // Acquire the event lock before counting so both interfaces serialize revocations.
    const [event] = await tx.$queryRaw`
      SELECT "id" FROM "Event" WHERE "slug" = ${slug} FOR NO KEY UPDATE
    `;
    if (!event) throw new Error("Event not found.");

    const where = { eventId: event.id, userId, role };
    if (role === "ORGANIZER" && await tx.eventMembership.findUnique({
      where: { eventId_userId_role: where },
    })) {
      const count = await tx.eventMembership.count({
        where: { eventId: event.id, role: "ORGANIZER" },
      });
      if (count <= 1) throw new Error("Cannot remove the last organizer from the event.");
    }

    return tx.eventMembership.deleteMany({ where });
  }, { isolationLevel: "ReadCommitted" });
}

export async function removeEventRegistration(prisma, slug, userId) {
  return prisma.$transaction(async (tx) => {
    const [event] = await tx.$queryRaw`
      SELECT "id" FROM "Event" WHERE "slug" = ${slug} FOR NO KEY UPDATE
    `;
    if (!event) throw new Error("Event not found.");

    await detachTeamMember(tx, event.id, userId);
    return tx.registration.deleteMany({ where: { eventId: event.id, userId } });
  }, { isolationLevel: "ReadCommitted" });
}

export async function detachTeamMember(tx, eventId, userId) {
  // Lock the team before reading its roster and submission in a fresh statement.
  const teams = await tx.$queryRaw`
    SELECT t."id" FROM "Team" t
    JOIN "TeamMember" m ON m."teamId" = t."id"
    WHERE t."eventId" = ${eventId} AND m."userId" = ${userId}
    ORDER BY t."id" FOR UPDATE OF t
  `;
  for (const team of teams) {
    await detachFromTeam(tx, eventId, team.id, userId);
  }
  return teams.length > 0;
}

async function detachFromTeam(tx, eventId, teamId, userId) {
  const member = await tx.teamMember.findUnique({
    where: { teamId_userId: { teamId, userId } },
  });
  if (!member) return;

  await tx.teamMember.delete({ where: { id: member.id } });
  const nextMember = await tx.teamMember.findFirst({
    where: { teamId, team: { eventId } },
    orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
  });

  if (!nextMember) {
    const removed = await tx.team.deleteMany({
      where: { id: teamId, eventId, submission: { is: null } },
    });
    if (removed.count === 0) {
      await tx.team.update({
        where: { id: teamId, eventId },
        data: { isOpen: false },
      });
    }
  } else if (member.role === "LEADER") {
    await tx.teamMember.update({
      where: { id: nextMember.id },
      data: { role: "LEADER" },
    });
  }
}
