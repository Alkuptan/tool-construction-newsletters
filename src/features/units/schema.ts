import { z } from "zod";

export const PHOTO_MAX_BYTES = 50 * 1024 * 1024;
export const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

const id = z.guid();

/** One photo that finished uploading, to be recorded for one or more units. */
export const recordPhotoSchema = z.object({
  cycleId: id,
  storagePath: z.string().min(1).max(400),
  sourcePath: z.string().trim().min(1).max(600),
  sourceKey: z.string().min(1).max(700),
  fileName: z.string().trim().min(1).max(255),
  fileSize: z.number().int().min(0).max(PHOTO_MAX_BYTES),
  width: z.number().int().positive().max(100000).nullable(),
  height: z.number().int().positive().max(100000).nullable(),
  takenAt: z.iso.datetime().nullable(),
  unitIds: z.array(id).min(1, "Choose the unit for this photo.").max(26),
});

export const setSlotSchema = z.object({
  unitId: id,
  photoId: id,
  /** null = not used in the newsletter */
  slot: z.number().int().min(1).max(20).nullable(),
});

export const unlinkPhotoSchema = z.object({ unitId: id, photoId: id });

/** Also use a photo for other units, typed as unit codes. */
export const linkPhotoSchema = z.object({
  photoId: id,
  codes: z.string().trim().min(1, "Type at least one unit code.").max(2000),
});

export const unitIdsSchema = z.object({
  unitIds: z.array(id).min(1, "Choose at least one unit.").max(1000),
});

export const recordNewsletterSchema = z.object({
  unitId: id,
  templateVersionId: id,
  storagePath: z.string().min(1).max(400),
  emptyFields: z.array(z.string().max(200)).max(200),
  framesWithoutPhoto: z.array(z.number().int().min(1).max(20)).max(20),
});

export type RecordPhotoInput = z.infer<typeof recordPhotoSchema>;

export const recordConvertedSchema = z
  .object({
    unitId: id,
    pdfPath: z.string().min(1).max(400).optional(),
    jpgPath: z.string().min(1).max(400).optional(),
  })
  .refine((v) => v.pdfPath || v.jpgPath, "Choose a PDF or a JPEG.");

export const approveSchema = unitIdsSchema;

export const markSentSchema = unitIdsSchema.extend({
  /** the day it was sent; today when left out */
  sentOn: z.iso.date().optional(),
});

export const reopenSchema = z.object({ unitId: id });
