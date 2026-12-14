// How a unit of a closed or archived cycle is shown (pure, unit-tested): its
// newsletter's last stage, frozen — "out of date" means nothing any more.
import { STAGE_LABEL, type Stage } from "@/features/units/stages";

export type PastStage = { stage: Stage | null; label: string };

export function pastStage(unit: {
  exportThisQuarter: boolean;
  newsletter: { stage: Stage } | null;
}): PastStage {
  if (unit.newsletter) {
    return { stage: unit.newsletter.stage, label: STAGE_LABEL[unit.newsletter.stage] };
  }
  if (!unit.exportThisQuarter) return { stage: null, label: STAGE_LABEL.not_this_quarter };
  return { stage: null, label: "No newsletter" };
}
