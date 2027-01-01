import { z } from "zod";

export const ScoreInputSchema = z.object({
  assignmentId: z.string().min(1),
  criterionId: z.string().min(1),
  value: z.preprocess(
    (value) => typeof value === "string" && value.trim() !== "" ? Number(value) : value,
    z.number().min(0),
  ),
  comment: z.string().trim().min(1, "A comment is required with every score").max(2000),
});

export const GenerateAssignmentsSchema = z.object({
  judgesPerSubmission: z.number().int().min(1).default(2),
  anchorSubmissionIds: z.array(z.string()).default([]),
  round: z.number().int().min(1).default(1),
});
