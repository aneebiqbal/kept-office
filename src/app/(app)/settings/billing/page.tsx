import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { billingService } from "@/infrastructure/billing";
import { getEnv } from "@/lib/env";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { BillingClient } from "./billing-client";
import { isBillingSchemaMissing } from "@/infrastructure/billing/setup-error";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
export default async function BillingPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
} = {}) {
  const query = await searchParams;
  const user = await getAuthUserFromSession(
    (await cookies()).get("kept_session")?.value,
  );
  if (!user || !can(user.person, "billing:manage")) notFound();
  const service = billingService();
  let billing;
  try {
    billing = await service.summary(user.organization.id);
  } catch (error) {
    if (!isBillingSchemaMissing(error)) throw error;
    return (
      <PageContainer>
        <PageHeader
          title="Organization billing"
          description="Packages, member capacity, payments and invoices."
        />
        <Card>
          <CardHeader>Billing setup is incomplete</CardHeader>
          <CardContent className="space-y-3 text-sm text-text-muted">
            <p>
              This workspace has not had its billing setup applied yet. Ask the
              workspace operator to finish setup before subscribing or changing
              packages.
            </p>
            <p>
              Starter includes up to 10 members. Growth includes up to 30. Scale
              supports 50–200 members.
            </p>
            <p>Your existing members and workspace access are unchanged.</p>
            {process.env.NODE_ENV !== "production" && (
              <p>
                For this development environment, review docs/billing.md and run{" "}
                <code>pnpm db:migrate:billing</code> only against an approved
                development database. No migration runs automatically.
              </p>
            )}
          </CardContent>
        </Card>
      </PageContainer>
    );
  }
  const prices = await service.catalog();
  return (
    <PageContainer>
      <PageHeader
        title="Organization billing"
        description="Packages, member capacity, payments and invoices."
      />
      <BillingClient
        billing={billing}
        checkoutReturn={query?.checkout === "success"}
        portalReturn={query?.portal === "return"}
        checkoutCanceled={query?.checkout === "canceled"}
        prices={prices}
        mock={getEnv().BILLING_PROVIDER === "mock"}
        allowTrialSimulation={
          getEnv().APP_DATA_MODE === "mock" &&
          getEnv().BILLING_PROVIDER === "mock"
        }
      />
    </PageContainer>
  );
}
