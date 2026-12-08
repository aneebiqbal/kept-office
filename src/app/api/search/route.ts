import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { withContainer } from "@/config/container";
import { globalSearch, type SearchEntityType } from "@/application/search/global-search";
import {
  listVisibleProjects,
  seesAllOrgProjects,
} from "@/application/project-visibility";

const VALID_TYPES: SearchEntityType[] = ["project", "client", "person", "task", "knowledge"];

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const url = new URL(request.url);
      const query = url.searchParams.get("q")?.trim() ?? "";
      const parsedLimit = Number(url.searchParams.get("limit") ?? 20);
      const limit = Math.max(
        1,
        Math.min(Number.isFinite(parsedLimit) ? parsedLimit : 20, 50),
      );
      const typeParam = url.searchParams.get("type");

      const types: SearchEntityType[] = typeParam
        ? typeParam.split(",").filter((t): t is SearchEntityType => VALID_TYPES.includes(t as SearchEntityType))
        : VALID_TYPES;

      if (!query) {
        return NextResponse.json({ query: "", results: [], counts: { project: 0, client: 0, person: 0, task: 0, knowledge: 0 } });
      }

      const { repositories } = container;

      // Resolve the canonical visible-project set for role-based filtering.
      let projectIds: string[] | undefined;
      if (!seesAllOrgProjects(authUser.person)) {
        const visible = await listVisibleProjects(
          repositories,
          authUser.person,
          orgId,
        );
        projectIds = visible.map((project) => project.id);
      }

      const results = await globalSearch(query, {
        orgId,
        personId: authUser.person.id,
        role: authUser.person.role,
        projectIds,
        limit,
        types,
      });

      return NextResponse.json(results);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Search failed" },
        { status: 500 },
      );
    }
  });
}
