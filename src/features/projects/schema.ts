import { z } from "zod";
import { isValidPattern } from "@/lib/import/project-match";
import { nameKey } from "@/lib/merge/text";

const nameField = z
  .string()
  .trim()
  .min(1, "Name is required.")
  .max(120, "Name must be 120 characters or fewer.");

const patternField = z
  .string()
  .trim()
  .max(200, "The pattern must be 200 characters or fewer.")
  .refine((p) => p === "" || isValidPattern(p), "That unit-code pattern is not valid (e.g. ^K6-).")
  .transform((p) => (p === "" ? null : p));

// "" from a select means "no template of its own" (the default one is used).
const templateField = z.union([z.guid(), z.literal("")]).transform((v) => (v === "" ? null : v));

const aliasesField = z
  .array(z.string().trim().max(120, "Each other name must be 120 characters or fewer."))
  .max(40, "At most 40 other names.")
  .transform((list) => {
    const seen = new Set<string>();
    return list.filter((a) => {
      const key = nameKey(a);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });

export const projectSchema = z.object({
  name: nameField,
  unitPattern: patternField,
  templateId: templateField,
  aliases: aliasesField,
});
export type ProjectFormValues = z.input<typeof projectSchema>;
export type ProjectInput = z.output<typeof projectSchema>;

export const updateProjectSchema = projectSchema.extend({ id: z.guid() });
export type UpdateProjectInput = z.input<typeof updateProjectSchema>;

/** "Add this Excel name to project X" (from the unmatched names list). */
export const addAliasSchema = z.object({
  projectId: z.guid(),
  alias: z.string().trim().min(1, "Name is required.").max(120),
});
export type AddAliasInput = z.input<typeof addAliasSchema>;
