import "server-only";
import { createClient } from "@/lib/supabase/server";

export type ToolSettings = {
  photoMaxEdge: number;
  photoQuality: number;
  photoKeepOriginals: boolean;
  ccEmails: string[];
  emailSubject: string;
  emailBody: string;
};

/** Admin only (RLS); null for anyone else. */
export async function getToolSettings(): Promise<ToolSettings | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("app_settings").select("*").maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    photoMaxEdge: data.photo_max_edge,
    photoQuality: Number(data.photo_quality),
    photoKeepOriginals: data.photo_keep_originals,
    ccEmails: data.cc_emails,
    emailSubject: data.email_subject,
    emailBody: data.email_body,
  };
}
