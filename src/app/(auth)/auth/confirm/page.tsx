import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Set your password" };

/**
 * Where a sign-in link from the Users screen lands (DECISIONS 0034). The
 * one-time token is used only when the person presses Continue: company
 * email scanners open links to check them, and would otherwise use it up
 * before the person ever clicks.
 */
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const tokenHash = one(raw.token_hash);
  const type = one(raw.type) === "invite" ? "invite" : "recovery";
  // always on to choosing a password; never somewhere the link names
  const next = "/reset-password";

  if (!tokenHash) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>This link is incomplete</CardTitle>
          <CardDescription>
            Ask your administrator for a new sign-in link from the Users screen.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {type === "invite" ? "Welcome to Construction Newsletters" : "Set a new password"}
        </CardTitle>
        <CardDescription>
          Press Continue, then choose your password. The link works once and expires after about an
          hour.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {/* A form, not a link: only a person pressing the button uses the token. */}
        <form method="post" action="/auth/callback">
          <input type="hidden" name="token_hash" value={tokenHash} />
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="next" value={next} />
          <button
            type="submit"
            className="inline-flex h-9 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Continue
          </button>
        </form>
      </CardContent>
    </Card>
  );
}
