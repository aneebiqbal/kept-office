import type { OrganizationRole } from "@/domain/types";
import {
  SEED_PERSON_ANEEB,
  SEED_PERSON_NAJIULLAH,
  SEED_PERSON_HASSAN,
  SEED_PERSON_SUHAIB,
  SEED_PERSON_MAZAR,
  SEED_PERSON_ANAS,
  SEED_PERSON_SARA,
  SEED_PERSON_ADMIN,
  SEED_PERSON_CEO,
  SEED_PERSON_BD,
} from "./seeds/seed-ids";

export interface MockPersona {
  id: string;
  name: string;
  role: OrganizationRole;
  email?: string;
  /** True for personas that start without an organisation (onboarding demo). */
  unassigned?: boolean;
}

/**
 * Personas backed by the demo seed (`scripts/seed-demo.ts`) and the mock
 * fixtures. These are valid in both `postgres` and `mock` data modes.
 */
export const SEED_MOCK_PERSONAS: MockPersona[] = [
  { id: SEED_PERSON_ANEEB, name: "Aneeb", role: "owner" },
  { id: SEED_PERSON_NAJIULLAH, name: "NajiUllah", role: "team_lead" },
  { id: SEED_PERSON_HASSAN, name: "Hassan", role: "developer" },
  { id: SEED_PERSON_SUHAIB, name: "Suhaib", role: "team_lead" },
  { id: SEED_PERSON_MAZAR, name: "Mazar Khan", role: "qa" },
  { id: SEED_PERSON_ANAS, name: "Anas", role: "developer" },
  { id: SEED_PERSON_SARA, name: "Sara Malik", role: "manager" },
  { id: SEED_PERSON_ADMIN, name: "Demo Admin", role: "admin" },
  { id: SEED_PERSON_CEO, name: "Amina Rao", role: "ceo" },
  { id: SEED_PERSON_BD, name: "Bilal Chaudhry", role: "bd" },
];

/**
 * Extra personas only available when `APP_DATA_MODE=mock` (new-workspace
 * onboarding). Never shown in Postgres mode.
 */
export const EXTRA_MOCK_PERSONAS: MockPersona[] = [
  {
    id: "a0000000-0000-0000-0000-000000000020",
    name: "Demo New Founder",
    email: "founder@example.test",
    role: "developer",
    unassigned: true,
  },
];
