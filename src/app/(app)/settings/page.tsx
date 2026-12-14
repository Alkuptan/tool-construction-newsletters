import { requireSessionPage } from "@/lib/supabase/dal";
import { ProfileForm } from "@/features/settings/components/profile-form";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABELS } from "@/lib/roles";
import { canManageToolSettings } from "@/features/settings/permissions";
import { getToolSettings } from "@/features/settings/queries";
import { ToolSettingsForm } from "@/features/settings/components/tool-settings-form";

export default async function SettingsPage() {
  const user = await requireSessionPage();
  const settings = canManageToolSettings(user) ? await getToolSettings() : null;

  return (
    <>
      <PageHeader title="Settings" description="Your profile and account." />
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>
            Email and role are managed by an admin on the Users page.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ProfileForm initialFullName={user.full_name} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" value={user.email} disabled className="max-w-sm" />
          </div>
          <div className="flex flex-col gap-2">
            <Label>Role</Label>
            <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
          </div>
        </CardContent>
      </Card>
      {settings ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Tool settings</CardTitle>
            <CardDescription>
              Photo quality (default: up to 4000 px at 0.92, print quality for any frame) and the CC
              list for all projects. Admin only.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ToolSettingsForm initial={settings} />
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
