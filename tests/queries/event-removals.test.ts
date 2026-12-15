import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- Integration fixtures need a real database client.
import { prisma } from "@/lib/db";
import { removeEventRole as removePanelRole } from "@/lib/queries/event-removals.mjs";
import { deleteSubmittedProject } from "@/lib/queries/submissions";
import { joinTeamByInviteCode } from "@/lib/queries/teams";
import { removeEventRegistration, removeEventRole } from "@/lib/queries/users";

describe.skipIf(!process.env.DATABASE_URL)("event removals (PostgreSQL)", () => {
  let event: { id: string; slug: string };
  let userIds: string[] = [];

  async function createUser() {
    const user = await prisma.user.create({ data: { email: `${randomUUID()}@example.test` } });
    userIds.push(user.id);
    return user.id;
  }

  beforeEach(async () => {
    userIds = [];
    event = await prisma.event.create({ data: { slug: randomUUID(), name: "Removal test" } });
  });

  afterEach(async () => {
    if (event) await prisma.event.deleteMany({ where: { id: event.id } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("keeps one organizer when the app and panel revoke roles concurrently", async () => {
    const organizerIds = await Promise.all([createUser(), createUser()]);
    const where = { eventId: event.id, role: "ORGANIZER" as const };
    await prisma.eventMembership.createMany({
      data: organizerIds.map((userId) => ({ ...where, userId })),
    });

    const results = await Promise.allSettled([
      removeEventRole(event.slug, organizerIds[0], "ORGANIZER"),
      removePanelRole(prisma, event.slug, organizerIds[1], "ORGANIZER"),
    ]);

    expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
    const rejection = results.find((result) => result.status === "rejected");
    expect(rejection?.reason.message).toBe("Cannot remove the last organizer from the event.");
    expect(await prisma.eventMembership.count({ where })).toBe(1);
  });

  it("retains judging records when the last registrant leaves a submitted team", async () => {
    const [userId, judgeId] = await Promise.all([createUser(), createUser()]);
    const eventId = event.id;
    const team = await prisma.team.create({
      data: {
        eventId,
        name: "Solo team",
        inviteCode: randomUUID(),
        members: { create: { userId, role: "LEADER" } },
      },
    });
    await prisma.registration.create({ data: { eventId, userId } });
    const submission = await prisma.submission.create({
      data: { eventId, teamId: team.id, title: "Submission", status: "SUBMITTED" },
    });
    const criterion = await prisma.criterion.create({
      data: { eventId, name: "Impact", weight: 1, maxScore: 5 },
    });
    const assignment = await prisma.assignment.create({
      data: {
        eventId,
        submissionId: submission.id,
        judgeId,
        scores: { create: { criterionId: criterion.id, value: 4 } },
      },
    });

    await removeEventRegistration(event.slug, userId);

    expect(await prisma.registration.count({ where: { eventId, userId } })).toBe(0);
    expect(await prisma.team.findUnique({
      where: { id: team.id },
      include: { members: true, submission: true },
    })).toMatchObject({ members: [], isOpen: false, submission: { id: submission.id } });
    expect(await prisma.assignment.findUnique({
      where: { id: assignment.id },
      include: { scores: true },
    })).toMatchObject({ scores: [{ value: 4 }] });

    await expect(joinTeamByInviteCode(eventId, userId, team.inviteCode))
      .rejects.toThrow("This team no longer accepts members");
    await expect(deleteSubmittedProject(randomUUID(), submission.id))
      .rejects.toThrow("Submission not found for this event.");
    await deleteSubmittedProject(eventId, submission.id);
    expect(await prisma.submission.count({ where: { id: submission.id } })).toBe(0);
    expect(await prisma.team.count({ where: { id: team.id } })).toBe(0);
  });

  it("promotes the earliest remaining member and removes teams without a submission once empty", async () => {
    const [leader, first, second] = await Promise.all([createUser(), createUser(), createUser()]);
    const team = await prisma.team.create({
      data: {
        eventId: event.id,
        name: "Team",
        inviteCode: randomUUID(),
        members: {
          create: [
            { userId: leader, role: "LEADER" },
            { userId: first, joinedAt: new Date("2025-01-01") },
            { userId: second, joinedAt: new Date("2025-01-02") },
          ],
        },
      },
    });

    await removeEventRegistration(event.slug, leader);
    expect(await prisma.teamMember.findMany({ where: { teamId: team.id, role: "LEADER" } }))
      .toMatchObject([{ userId: first }]);

    await Promise.all([
      removeEventRegistration(event.slug, first),
      removeEventRegistration(event.slug, second),
    ]);
    expect(await prisma.team.count({ where: { id: team.id } })).toBe(0);
  });
});
