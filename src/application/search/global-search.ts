import { getDb } from "@/infrastructure/db";
import { sql } from "drizzle-orm";
import { seesAllOrgProjects } from "@/application/project-visibility";

export type SearchEntityType = "project" | "client" | "person" | "task" | "knowledge";

export interface SearchResult {
  id: string;
  type: SearchEntityType;
  title: string;
  snippet: string;
  projectId?: string;
  rank: number;
}

export interface GlobalSearchResults {
  query: string;
  results: SearchResult[];
  counts: Record<SearchEntityType, number>;
}

interface SearchOptions {
  orgId: string;
  personId: string;
  role: string;
  projectIds?: string[];
  limit?: number;
  types?: SearchEntityType[];
}

export async function globalSearch(
  query: string,
  options: SearchOptions,
): Promise<GlobalSearchResults> {
  const { orgId, personId, role, limit = 20, types = ["project", "client", "person", "task", "knowledge"] } = options;

  const db = getDb();

  const trimmedQuery = query.trim();
  const empty = { query: trimmedQuery, results: [], counts: { project: 0, client: 0, person: 0, task: 0, knowledge: 0 } };
  if (!trimmedQuery) return empty;

  // Build a prefix tsquery from sanitised terms. Raw user input is never passed
  // to to_tsquery: punctuation such as `:` or `&` would raise a syntax error.
  const tsquery = trimmedQuery
    .split(/\s+/)
    .map((term) => term.replace(/[^\p{L}\p{N}_-]/gu, "").trim())
    .filter(Boolean)
    .map((term) => `${term}:*`)
    .join(" & ");
  if (!tsquery) return empty;

  const isManager = seesAllOrgProjects({ id: personId, role });

  const results: SearchResult[] = [];
  const counts: Record<SearchEntityType, number> = { project: 0, client: 0, person: 0, task: 0, knowledge: 0 };

  // Projects (role-scoped: managers see the whole org, others only visible projects)
  if (types.includes("project")) {
    const projectWhere = isManager
      ? sql`p.org_id = ${orgId}`
      : sql`(p.org_id = ${orgId} AND p.id = ANY(${options.projectIds ?? []}))`;
    const projectRows = await db.execute(sql`
      SELECT p.id, p.name, p.description,
        ts_rank(p.search_vector, to_tsquery('english', ${tsquery})) as rank
      FROM projects p
      WHERE ${projectWhere}
        AND p.search_vector @@ to_tsquery('english', ${tsquery})
      ORDER BY rank DESC
      LIMIT ${limit}
    `);
    for (const row of projectRows as unknown as Array<{ id: string; name: string; description: string | null; rank: number }>) {
      results.push({
        id: row.id,
        type: "project",
        title: row.name,
        snippet: row.description ?? "",
        projectId: row.id,
        rank: row.rank,
      });
      counts.project++;
    }
  }

  // Clients
  if (types.includes("client")) {
    const clientRows = await db.execute(sql`
      SELECT id, name, contact_name,
        ts_rank(search_vector, to_tsquery('english', ${tsquery})) as rank
      FROM clients
      WHERE org_id = ${orgId}
        AND search_vector @@ to_tsquery('english', ${tsquery})
      ORDER BY rank DESC
      LIMIT ${limit}
    `);
    for (const row of clientRows as unknown as Array<{ id: string; name: string; contact_name: string; rank: number }>) {
      results.push({
        id: row.id,
        type: "client",
        title: row.name,
        snippet: row.contact_name,
        rank: row.rank,
      });
      counts.client++;
    }
  }

  // People (visible to all org members)
  if (types.includes("person")) {
    const personRows = await db.execute(sql`
      SELECT id, name, email,
        ts_rank(search_vector, to_tsquery('english', ${tsquery})) as rank
      FROM people
      WHERE org_id = ${orgId}
        AND active = true
        AND search_vector @@ to_tsquery('english', ${tsquery})
      ORDER BY rank DESC
      LIMIT ${limit}
    `);
    for (const row of personRows as unknown as Array<{ id: string; name: string; email: string; rank: number }>) {
      results.push({
        id: row.id,
        type: "person",
        title: row.name,
        snippet: row.email,
        rank: row.rank,
      });
      counts.person++;
    }
  }

  // Tasks (respect project visibility for developers)
  if (types.includes("task")) {
    const taskWhere = isManager
      ? sql`t.org_id = ${orgId}`
      : sql`(t.assigned_to = ${personId} OR t.project_id = ANY(${options.projectIds ?? []}))`;
    const taskRows = await db.execute(sql`
      SELECT t.id, t.title, t.project_id,
        ts_rank(t.search_vector, to_tsquery('english', ${tsquery})) as rank
      FROM tasks t
      WHERE ${taskWhere}
        AND t.search_vector @@ to_tsquery('english', ${tsquery})
      ORDER BY rank DESC
      LIMIT ${limit}
    `);
    for (const row of taskRows as unknown as Array<{ id: string; title: string; project_id: string; rank: number }>) {
      results.push({
        id: row.id,
        type: "task",
        title: row.title,
        snippet: "",
        projectId: row.project_id,
        rank: row.rank,
      });
      counts.task++;
    }
  }

  // Knowledge (respect project visibility)
  if (types.includes("knowledge")) {
    const knowledgeWhere = isManager
      ? sql`k.org_id = ${orgId}`
      : sql`k.project_id = ANY(${options.projectIds ?? []})`;
    const knowledgeRows = await db.execute(sql`
      SELECT k.id, k.topic, k.content, k.project_id,
        ts_rank(k.search_vector, to_tsquery('english', ${tsquery})) as rank
      FROM imported_knowledge k
      WHERE ${knowledgeWhere}
        AND k.search_vector @@ to_tsquery('english', ${tsquery})
      ORDER BY rank DESC
      LIMIT ${limit}
    `);
    for (const row of knowledgeRows as unknown as Array<{ id: string; topic: string; content: string; project_id: string; rank: number }>) {
      results.push({
        id: row.id,
        type: "knowledge",
        title: row.topic,
        snippet: row.content.substring(0, 200),
        projectId: row.project_id,
        rank: row.rank,
      });
      counts.knowledge++;
    }
  }

  // Sort all results by rank
  results.sort((a, b) => b.rank - a.rank);

  return {
    query: trimmedQuery,
    results: results.slice(0, limit),
    counts,
  };
}
