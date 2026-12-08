import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { createConnectionState, verifyConnectionState } from "@/application/github/connection-service";

/**
 * GitHub App installation callback.
 *
 * GitHub redirects here after a user installs/updates the app. The `state`
 * parameter is signed and project/org scoped, so a callback cannot be used to
 * attach a repository to a different Kept project.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const installationId = url.searchParams.get("installation_id");
  const setupAction = url.searchParams.get("setup_action");
  const state = verifyConnectionState(url.searchParams.get("state"));

  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  const redirectBase = process.env.NEXT_PUBLIC_SITE_URL || "";

  if (!state) {
    return NextResponse.redirect(new URL(`/projects?error=invalid_github_state`, redirectBase));
  }

  if (!authUser || authUser.organization.id !== state.orgId) {
    return NextResponse.redirect(new URL(`/login?redirect=/projects/${state.projectId}`, redirectBase));
  }

  if (!installationId) {
    return NextResponse.redirect(
      new URL(`/projects/${state.projectId}/knowledge?error=github_installation_missing`, redirectBase),
    );
  }

  const orgId = state.orgId;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    if (setupAction === "delete") {
      await container.repositories.github.deleteInstallation(orgId, installationId);
      return NextResponse.redirect(
        new URL(`/projects/${state.projectId}/knowledge?github=installation_removed`, redirectBase),
      );
    }

    const existing = await container.repositories.github.getInstallation(orgId, installationId);
    if (!existing) {
      // The account login is not present in the callback. It is completed by the
      // next repository listing; using the project id keeps the record stable.
      await container.repositories.github.createInstallation({
        orgId,
        installationId,
        accountLogin: `installation-${installationId}`,
        accountType: null,
        accountId: null,
        createdBy: authUser.person.id,
      });
    }

    // Issue a fresh, short-lived state so the project UI can immediately link a
    // repository without replaying the callback state. The GitHub connection
    // card lives on the Knowledge tab, so the callback must land there.
    const nextState = createConnectionState(orgId, state.projectId, authUser.person.id);
    const knowledgeTarget =
      `/projects/${state.projectId}/knowledge` +
      `?github=connected&installation_id=${encodeURIComponent(installationId)}` +
      `&state=${encodeURIComponent(nextState)}`;
    return NextResponse.redirect(new URL(knowledgeTarget, redirectBase));
  });
}
