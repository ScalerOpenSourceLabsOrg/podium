import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// eslint-disable-next-line no-restricted-imports -- Integration fixtures need a real database client.
import { prisma } from "@/lib/db";
import {
  getModerationSubmissions,
  saveSubmissionDraft,
  submitSubmission,
} from "@/lib/queries/submissions";

describe.skipIf(!process.env.DATABASE_URL)("submission drafts (PostgreSQL)", () => {
  let eventId: string;
  let teamId: string;

  beforeEach(async () => {
    const event = await prisma.event.create({
      data: { slug: randomUUID(), name: "Submission draft test" },
    });
    eventId = event.id;
    const team = await prisma.team.create({
      data: { eventId, name: "Team", inviteCode: randomUUID() },
    });
    teamId = team.id;
  });

  afterEach(async () => {
    if (eventId) await prisma.event.deleteMany({ where: { id: eventId } });
  });

  it("keeps an existing submitted entry in moderation when saving edits", async () => {
    const submitted = await submitSubmission(eventId, teamId, {
      title: "Original project",
    });

    const edited = await saveSubmissionDraft(eventId, teamId, {
      title: "Original project",
      tagline: "Updated tagline",
    });

    expect(edited).toMatchObject({
      id: submitted.id,
      status: "SUBMITTED",
      submittedAt: submitted.submittedAt,
      tagline: "Updated tagline",
    });
    expect(await getModerationSubmissions(eventId)).toMatchObject([
      { id: submitted.id, tagline: "Updated tagline" },
    ]);
  });

  it("creates and updates unsubmitted drafts without submitting them", async () => {
    const draft = await saveSubmissionDraft(eventId, teamId, { title: "Draft" });
    expect(draft).toMatchObject({ status: "DRAFT", submittedAt: null });

    const edited = await saveSubmissionDraft(eventId, teamId, { title: "Edited draft" });
    expect(edited).toMatchObject({
      id: draft.id,
      title: "Edited draft",
      status: "DRAFT",
      submittedAt: null,
    });
    expect(await getModerationSubmissions(eventId)).toEqual([]);
  });
});
