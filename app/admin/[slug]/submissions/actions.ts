"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireOrganizer } from "@/lib/auth";
import { getEventBySlug } from "@/lib/queries/events";
import { deleteSubmittedProject } from "@/lib/queries/submissions";

const DeleteSubmissionSchema = z.object({
  submissionId: z.string().min(1),
  confirm: z.literal("delete"),
});

export async function deleteSubmissionAction(slug: string, formData: FormData) {
  const parsed = DeleteSubmissionSchema.safeParse({
    submissionId: formData.get("submissionId"),
    confirm: formData.get("confirm"),
  });
  if (!parsed.success) throw new Error("Confirm deletion of the submission.");

  await requireOrganizer(slug);
  const event = await getEventBySlug(slug);
  if (!event) throw new Error("Event not found.");

  await deleteSubmittedProject(event.id, parsed.data.submissionId);

  revalidatePath(`/admin/${slug}`, "layout");
  revalidatePath(`/e/${slug}`, "layout");
  revalidatePath(`/judge/${slug}`, "layout");
  revalidatePath(`/dashboard/${slug}`, "layout");
}
