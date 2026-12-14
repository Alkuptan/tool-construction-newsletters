// A unit's stage and its words (pure: safe in the browser and in tests).
export type Stage =
  | "not_this_quarter"
  | "no_template"
  | "waiting"
  | "ready"
  | "generated"
  | "converted"
  | "approved"
  | "draft_made"
  | "sent";

export const STAGE_LABEL: Record<Stage, string> = {
  not_this_quarter: "Not this quarter",
  no_template: "No template",
  waiting: "Waiting for photos",
  ready: "Ready",
  generated: "Generated",
  converted: "Converted",
  approved: "Approved",
  draft_made: "Draft made",
  sent: "Sent",
};
