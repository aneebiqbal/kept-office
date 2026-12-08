import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { can } from "@/application/authorization";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { billingService } from "@/infrastructure/billing";
export const dynamic = "force-dynamic";
export default async function BillingRequiredPage() {
  const user = await getAuthUserFromSession(
    (await cookies()).get("kept_session")?.value,
  );
  if (!user) redirect("/login");
  if (!(await billingService().requiresPayment(user.organization.id)))
    redirect("/overview");
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-lg space-y-5 rounded-xl border border-border-subtle bg-surface p-8">
        <h1 className="text-xl font-semibold text-text">
          A subscription is required to continue
        </h1>
        <p className="text-sm text-text-muted">
          {user.organization.name}&apos;s free trial has ended or its
          subscription needs attention. Your projects, members and work are
          preserved.
        </p>
        {can(user.person, "billing:manage") ? (
          <Link
            className="inline-flex rounded-lg bg-primary px-4 py-2 text-primary-foreground"
            href="/settings/billing"
          >
            Choose a package and pay
          </Link>
        ) : (
          <p className="text-sm text-text-muted">
            Ask your organization owner or CEO to complete payment. You do not
            need to create another workspace.
          </p>
        )}
        <Link
          href="/login"
          className="block text-sm text-primary hover:underline"
        >
          Sign in with another account
        </Link>
      </div>
    </main>
  );
}
