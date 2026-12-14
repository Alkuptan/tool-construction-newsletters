import { z } from "zod";

export const TEMPLATE_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
/** The bucket's own limit (migration 0006); also the free plan's largest file. */
export const TEMPLATE_MAX_BYTES = 50 * 1024 * 1024;

export const createTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(120, "Name must be 120 characters or fewer."),
});
export type CreateTemplateInput = z.input<typeof createTemplateSchema>;

const frameSchema = z.object({
  n: z.number().int().min(0).max(999),
  slide: z.number().int().min(1).max(999),
  x: z.number(),
  y: z.number(),
  width: z.number().min(0),
  height: z.number().min(0),
  aspect: z.number().min(0),
});

const short = z.string().max(500);

/** The check report made in the browser by src/lib/merge readTemplate(). */
export const templateReportSchema = z.object({
  slides: z.number().int().min(0).max(999),
  fields: z.array(short).max(500),
  frames: z.array(frameSchema).max(200),
  unknownFields: z.array(short).max(500),
  problems: z.array(z.string().max(1000)).max(500),
});

export const addVersionSchema = z.object({
  templateId: z.guid(),
  storagePath: z.string().min(1).max(400),
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((n) => /\.pptx$/i.test(n), "Only PowerPoint files (.pptx) can be templates."),
  fileSize: z.number().int().min(1).max(TEMPLATE_MAX_BYTES, "The file is larger than 50 MB."),
  report: templateReportSchema,
  makeActive: z.boolean(),
});
export type AddVersionInput = z.input<typeof addVersionSchema>;

export const setActiveVersionSchema = z.object({
  templateId: z.guid(),
  versionId: z.guid(),
});
export type SetActiveVersionInput = z.input<typeof setActiveVersionSchema>;

export const downloadVersionSchema = z.object({ versionId: z.guid() });
