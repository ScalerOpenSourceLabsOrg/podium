import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import JudgeQueuePage from "@/app/judge/[slug]/page";
import { saveScoreAction } from "@/app/judge/[slug]/actions";

const mocks = vi.hoisted(() => ({
  requireJudge: vi.fn(),
  getEventBySlug: vi.fn(),
  getAssignmentsForJudge: vi.fn(),
  saveScore: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/auth", () => ({ requireJudge: mocks.requireJudge }));
vi.mock("@/lib/queries/events", () => ({ getEventBySlug: mocks.getEventBySlug }));
vi.mock("@/lib/queries/judging", () => ({
  getAssignmentsForJudge: mocks.getAssignmentsForJudge,
  saveScore: mocks.saveScore,
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

function scoreForm(value: string | null, comment: string | null) {
  const form = new FormData();
  form.set("assignmentId", "assignment-1");
  form.set("criterionId", "criterion-1");
  if (value !== null) form.set("value", value);
  if (comment !== null) form.set("comment", comment);
  return form;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.requireJudge.mockResolvedValue({ id: "judge-1" });
  mocks.getEventBySlug.mockResolvedValue({ id: "event-1", name: "Test event" });
});
afterEach(cleanup);

describe("saveScoreAction", () => {
  it.each([null, "", "   "])("rejects a missing or blank score (%s) before saving", async (value) => {
    const result = await saveScoreAction("test", scoreForm(value, "Feedback"));
    expect(result).toHaveProperty("errors.value");
    expect(mocks.saveScore).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([null, "", "   "])("rejects missing or blank feedback (%s) before saving", async (comment) => {
    const result = await saveScoreAction("test", scoreForm("3", comment));
    expect(result).toHaveProperty("errors.comment");
    expect(mocks.saveScore).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each(["0", "2.5"])("saves an explicit score (%s) with trimmed feedback", async (value) => {
    const result = await saveScoreAction("test", scoreForm(value, "  Useful feedback  "));
    expect(result).toEqual({ success: true });
    expect(mocks.saveScore).toHaveBeenCalledWith(
      "event-1", "judge-1", "assignment-1", "criterion-1", Number(value), "Useful feedback",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/judge/test");
  });

  it.each(["-1", "no score", "Infinity"])("rejects an invalid score (%s)", async (value) => {
    const result = await saveScoreAction("test", scoreForm(value, "Feedback"));
    expect(result).toHaveProperty("errors.value");
    expect(mocks.saveScore).not.toHaveBeenCalled();
  });
});

describe("judge score form", () => {
  function mockAssignment(scores: { criterionId: string; value: number; comment: string }[]) {
    mocks.getAssignmentsForJudge.mockResolvedValue([{
      id: "assignment-1",
      submission: { title: "Project", team: { name: "Team" } },
      event: { criteria: [{ id: "criterion-1", name: "Impact", weight: 1, maxScore: 5 }] },
      scores,
    }]);
  }

  it("requires an explicit score and feedback for an unscored criterion", async () => {
    mockAssignment([]);
    render(await JudgeQueuePage({ params: Promise.resolve({ slug: "test" }) }));
    const score = screen.getByRole<HTMLInputElement>("spinbutton");
    const feedback = screen.getByRole<HTMLInputElement>("textbox");
    expect(score.value).toBe("");
    expect(score.required).toBe(true);
    expect(feedback.required).toBe(true);
    expect(score.form?.checkValidity()).toBe(false);
    score.value = "0";
    expect(score.form?.checkValidity()).toBe(false);
    feedback.value = "Feedback";
    expect(score.form?.checkValidity()).toBe(true);
  });

  it("preserves a previously saved zero score and feedback", async () => {
    mockAssignment([{ criterionId: "criterion-1", value: 0, comment: "Existing feedback" }]);
    render(await JudgeQueuePage({ params: Promise.resolve({ slug: "test" }) }));
    expect(screen.getByRole<HTMLInputElement>("spinbutton").value).toBe("0");
    expect(screen.getByRole<HTMLInputElement>("textbox").value).toBe("Existing feedback");
  });
});
