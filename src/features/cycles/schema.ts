import { z } from "zod";

const text = (max: number) => z.string().max(max);

/** One unit as the Excel adapter (src/lib/import/excel-adapter.ts) outputs it. */
export const cycleUnitInputSchema = z.object({
  unitCode: z.string().trim().min(1).max(80),
  unitKey: z.string().min(1).max(80),
  projectName: text(200),
  poc: z.number().min(0).max(1).nullable(),
  status: text(2000),
  description: text(5000),
  deliveryDate: z.iso.date().nullable(),
  deliveryText: text(200),
  sourceSheet: text(100),
  exportThisQuarter: z.boolean(),
  extra: z.record(z.string().max(200), z.string().max(5000)),
});

export const projectFigureInputSchema = z.object({
  projectName: z.string().trim().min(1).max(120),
  header: text(500),
  poc: z.number().min(0).max(1).nullable(),
  description: text(5000),
});

export const periodLabelField = z
  .string()
  .trim()
  .min(1, "Enter the period, e.g. Q3-2026.")
  .max(40, "The period must be 40 characters or fewer.");

export const stageImportSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  periodLabel: periodLabelField,
  units: z.array(cycleUnitInputSchema).min(1, "The Excel has no units.").max(5000),
  figures: z.array(projectFigureInputSchema).max(500),
  sheets: z.array(z.object({ name: text(100), units: z.number().int().min(0) })).max(50),
  duplicates: z
    .array(z.object({ unitCode: text(80), kept: text(100), dropped: text(100) }))
    .max(5000),
  warnings: z.array(text(500)).max(50),
});
export type StageImportInput = z.input<typeof stageImportSchema>;

export const importIdSchema = z.object({ importId: z.guid() });
export const cycleIdSchema = z.object({ cycleId: z.guid() });
