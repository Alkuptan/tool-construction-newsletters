import { z } from "zod";

export const updateMyNameSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required.").max(120),
});
export type UpdateMyNameInput = z.infer<typeof updateMyNameSchema>;

/** Tool settings (admin): photo quality and the CC list for every Outlook draft. */
export const toolSettingsSchema = z.object({
  photoMaxEdge: z.coerce
    .number()
    .int("Whole pixels only.")
    .min(1000, "At least 1000 px.")
    .max(10000, "At most 10000 px."),
  photoQuality: z.coerce
    .number()
    .gt(0.5, "Quality must be above 0.5.")
    .max(1, "Quality is at most 1."),
  photoKeepOriginals: z.boolean(),
  ccEmails: z
    .string()
    .max(4000)
    .transform((text) =>
      text
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(
      z
        .array(z.email("One of the CC addresses is not a valid email."))
        .max(50, "At most 50 CC addresses."),
    ),
  emailSubject: z.string().trim().min(1, "Enter the email subject.").max(300),
  emailBody: z
    .string()
    .trim()
    .min(1, "Enter the email wording.")
    .max(5000, "The email wording must be 5000 characters or fewer."),
});
export type ToolSettingsFormValues = z.input<typeof toolSettingsSchema>;
