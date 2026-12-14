import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { log } from "@/lib/log";

/**
 * Auth landing for email links (password recovery, invites) — handles BOTH
 * Supabase flows, or those links dead-end:
 *   • PKCE:       ?code=…                    → exchangeCodeForSession
 *   • token-hash: ?token_hash=…&type=…       → verifyOtp
 * A browser-initiated reset uses PKCE; Supabase's default recovery/invite
 * emails and any admin-generated link (auth.admin.generateLink /
 * inviteUserByEmail) use the token-hash flow. On success we set the session
 * cookie and forward to ?next=.
 */
const OTP_TYPES = new Set<EmailOtpType>([
  "email",
  "recovery",
  "invite",
  "magiclink",
  "signup",
  "email_change",
]);

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  return land(url, {
    code: url.searchParams.get("code"),
    tokenHash: url.searchParams.get("token_hash"),
    type: url.searchParams.get("type"),
    next: url.searchParams.get("next"),
  });
}

/**
 * The Continue button of /auth/confirm posts here. A link that needs a button
 * pressed cannot be used up by a mail scanner that only opens addresses (some
 * follow the links on the page too, which a plain link did not survive).
 */
export async function POST(request: NextRequest) {
  const url = new URL(request.url);
  const form = await request.formData().catch(() => null);
  const field = (name: string) => {
    const value = form?.get(name);
    return typeof value === "string" ? value : null;
  };
  return land(url, {
    code: null,
    tokenHash: field("token_hash"),
    type: field("type"),
    next: field("next"),
  });
}

async function land(
  url: URL,
  given: {
    code: string | null;
    tokenHash: string | null;
    type: string | null;
    next: string | null;
  },
) {
  const { code, tokenHash } = given;
  const typeParam = given.type;
  // 303: after a POST the browser must GET the page it is sent to
  const go = (path: string) => NextResponse.redirect(new URL(path, url.origin), 303);

  // Open-redirect guard: only same-origin relative paths. "//host" and
  // "/\\host" are protocol-relative URLs in browsers, so they're rejected too.
  const nextParam = given.next ?? "/";
  const next =
    nextParam.startsWith("/") && !nextParam.startsWith("//") && !nextParam.startsWith("/\\")
      ? nextParam
      : "/";

  const supabase = await createClient();

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return go(next);
    log.warn("Auth code exchange failed", { code: error.code, message: error.message });
  } else if (tokenHash && typeParam && OTP_TYPES.has(typeParam as EmailOtpType)) {
    const { error } = await supabase.auth.verifyOtp({
      type: typeParam as EmailOtpType,
      token_hash: tokenHash,
    });
    if (!error) return go(next);
    log.warn("Auth OTP verification failed", { code: error.code, message: error.message });
  }

  // a used or expired link: say so on the login page
  return go("/login?link=expired");
}
