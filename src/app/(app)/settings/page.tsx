import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";
import { can, canManageSettings, isManager } from "@/application/authorization";
import { organizationRoleLabel } from "@/domain/types";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeSwitcher } from "@/components/theme/theme-switcher";
import {
  Users,
  Key,
  Cpu,
  Puzzle,
  Globe,
  Clock,
  Upload,
  Palette,
  UserCog,
  User,
} from "lucide-react";
import { TeamsClient } from "./teams-client";
import { MembersClient } from "./members-client";
import { HealthStatus } from "./health-status";
import { AiProvidersClient } from "@/components/settings/ai-providers-client";

export default async function SettingsPage() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(
    cookieStore.get("kept_session")?.value,
  );
  if (!authUser) return null;
  if (!canManageSettings(authUser.person)) notFound();

  const env = getEnv();
  const org = authUser.organization;
  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;
  const canManage = isManager(authUser.person);
  const canManageAi = can(authUser.person, "ai:manage");

  const orgPeople = await withContainer(
    () => sessionCookie,
    orgId,
    async (container) => {
      const people = await container.repositories.people.getByOrgId(orgId);
      return people.map((p) => ({
        id: p.id,
        name: p.name,
        email: p.email,
        role: p.role,
        active: p.active,
      }));
    },
  );

  return (
    <PageContainer>
      <PageHeader
        title="Settings"
        description="Workspace configuration and connected services."
      />

      {can(authUser.person, "billing:manage") && <Card className="mb-5"><CardHeader action={<Link href="/settings/billing" className="text-primary hover:underline">Manage billing</Link>}>Organization billing</CardHeader><CardContent>View packages, member capacity, payment methods and invoices.</CardContent></Card>}
      {/* Profile */}
      <Card className="mb-5">
        <CardHeader>
          <div className="flex items-center gap-2">
            <User className="h-3.5 w-3.5 text-text-muted" />
            Profile
          </div>
        </CardHeader>
        <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
          <SettingsRow label="Name" value={authUser.person.name} />
          <SettingsRow label="Email" value={authUser.person.email} />
          <SettingsRow
            label="Role"
            value={organizationRoleLabel(authUser.person.role)}
          />
          <SettingsRow label="Organization" value={org?.name ?? "—"} />
          {org?.trialEndsAt && (
            <SettingsRow label="Trial" value={getTrialLabel(org.trialEndsAt)} />
          )}
        </CardContent>
      </Card>

      <div className="grid gap-5 md:grid-cols-2">
        {/* Service Health */}
        {canManage && (
          <div className="md:col-span-2">
            <HealthStatus />
          </div>
        )}

        {/* Workspace */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Globe className="h-3.5 w-3.5 text-text-muted" />
              Workspace
            </div>
          </CardHeader>
          <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
            <SettingsRow label="Name" value={org?.name ?? "—"} />
            <SettingsRow
              label="Timezone"
              value={
                <span className="flex items-center gap-1.5">
                  <Clock className="h-3 w-3 text-text-faint" />
                  {org?.timezone ?? "—"}
                </span>
              }
            />
          </CardContent>
        </Card>

        {canManage && (
          <Card>
            <CardHeader
              action={
                <Link
                  href="/imports"
                  className="text-[12px] font-medium text-primary hover:underline"
                >
                  Open
                </Link>
              }
            >
              <div className="flex items-center gap-2">
                <Upload className="h-3.5 w-3.5 text-text-muted" />
                Project imports
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-[13px] text-text-muted">
                Upload a ZIP of project docs. AI extracts facts,
                responsibilities, and context, then you approve the new project.
              </p>
            </CardContent>
          </Card>
        )}

        {/* Members */}
        {canManage && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Users className="h-3.5 w-3.5 text-text-muted" />
                Members
              </div>
            </CardHeader>
            <CardContent>
              <MembersClient
                initialMembers={orgPeople}
                neonDelivery={process.env.APP_DATA_MODE === "postgres"}
              />
            </CardContent>
          </Card>
        )}

        {/* Teams */}
        {canManage && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <UserCog className="h-3.5 w-3.5 text-text-muted" />
                Teams
              </div>
            </CardHeader>
            <CardContent>
              <TeamsClient people={orgPeople} />
            </CardContent>
          </Card>
        )}

        {/* Authentication */}
        {canManage && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Key className="h-3.5 w-3.5 text-text-muted" />
                Authentication
              </div>
            </CardHeader>
            <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
              <SettingsRow
                label="Provider"
                value={
                  <Badge
                    tone={env.AUTH_PROVIDER === "neon" ? "success" : "neutral"}
                  >
                    {env.AUTH_PROVIDER === "mock"
                      ? "Development"
                      : env.AUTH_PROVIDER}
                  </Badge>
                }
              />
            </CardContent>
            <div className="border-t border-border-subtle px-6 py-4">
              <p className="text-[12px] text-text-faint">
                {env.AUTH_PROVIDER === "mock"
                  ? "Running in development mode with mock sign-in. Set AUTH_PROVIDER=neon and provide NEON_AUTH_* credentials to enable real authentication."
                  : "Users authenticate through the configured identity provider."}
              </p>
            </div>
          </Card>
        )}

        {/* AI — the single place where AI configuration happens */}
        {canManageAi && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Cpu className="h-3.5 w-3.5 text-text-muted" />
                AI providers
              </div>
            </CardHeader>
            <CardContent>
              <AiProvidersClient orgId={authUser.organization.id} />
            </CardContent>
          </Card>
        )}

        {/* Appearance */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Palette className="h-3.5 w-3.5 text-text-muted" />
              Appearance
            </div>
          </CardHeader>
          <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
            <div className="flex items-center justify-between px-6 py-4">
              <span className="text-sm text-text-secondary">Theme</span>
              <ThemeSwitcher />
            </div>
          </CardContent>
        </Card>

        {/* Workday */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="h-3.5 w-3.5 text-text-muted" />
              Workday
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-medium text-text-faint">
                  Working days
                </p>
                <p className="mt-0.5 text-sm text-text">Monday – Friday</p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-faint">Timezone</p>
                <p className="mt-0.5 text-sm text-text">
                  {org?.timezone ?? "UTC"}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-faint">
                  Require Check-In
                </p>
                <p className="mt-0.5 text-sm text-success">Enabled</p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-faint">
                  Require Day Close
                </p>
                <p className="mt-0.5 text-sm text-success">Enabled</p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-faint">
                  Require Check-Out
                </p>
                <p className="mt-0.5 text-sm text-success">Enabled</p>
              </div>
              <div>
                <p className="text-xs font-medium text-text-faint">
                  Daily updates
                </p>
                <p className="mt-0.5 text-sm text-text">
                  Required for active tasks
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Integrations */}
        {canManage && (
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Puzzle className="h-3.5 w-3.5 text-text-muted" />
                Integrations
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-[13px] font-medium text-text">GitHub</p>
                <p className="mt-1 text-[12px] leading-relaxed text-text-muted">
                  GitHub activity is matched to projects automatically and shown
                  as evidence on each project&apos;s Overview and Activity tabs.
                  It is not used for productivity tracking.
                </p>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </PageContainer>
  );
}

function getTrialLabel(trialEndsAt: Date | string): string {
  const ends = new Date(trialEndsAt);
  const now = new Date();
  const daysLeft = Math.ceil(
    (ends.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
  );
  if (daysLeft <= 0) return "Expired — upgrade to continue";
  if (daysLeft === 1) return "1 day left";
  return `${daysLeft} days left`;
}

function SettingsRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-6 py-4">
      <span className="text-sm text-text-secondary">{label}</span>
      <span className="text-sm font-medium text-text">{value}</span>
    </div>
  );
}
