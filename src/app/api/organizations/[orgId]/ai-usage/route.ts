import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { requireAiAdmin } from "@/lib/auth/ai-admin";

export async function GET(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    const [usage, runs] = await Promise.all([
      container.repositories.events.getAiUsageByOrg(auth.orgId),
      container.repositories.events.listAiRunsByOrg(auth.orgId, 50),
    ]);
    return NextResponse.json({ usage, runs });
  });
}
