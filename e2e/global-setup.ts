import { assertDevDatabase } from "../scripts/dev-db-guard";

/**
 * Runs once before the whole e2e suite. Refuses unless the dev-DB guard passes,
 * so `npm run test:e2e:shell` can never hit a production database. The guard
 * loads .env / .env.local at import time and exits non-zero on refusal.
 */
export default function globalSetup(): void {
  assertDevDatabase();
}
