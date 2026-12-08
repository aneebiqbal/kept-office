import "dotenv/config";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, and } from "drizzle-orm";
import * as schema from "@/infrastructure/db/schema";

const NEON_AUTH_BASE_URL = process.env.NEON_AUTH_BASE_URL ?? "";
const ORG_ID = "a0000000-0000-0000-0000-000000000001";

interface TeamMember {
  name: string;
  email: string;
  role: "ceo" | "developer";
}

const TEAM: Array<TeamMember> = [
  { name: "Aneeb", email: "aneeb@kept.app", role: "ceo" },
  { name: "Najiullah", email: "naji@kept.app", role: "developer" },
  { name: "Abdullah", email: "abdullah@kept.app", role: "developer" },
  { name: "Suhaib", email: "suhaib@kept.app", role: "developer" },
  { name: "Mazar Khan", email: "mazar@kept.app", role: "developer" },
];

const OWNER_CONNECTION = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL!;

let _client: ReturnType<typeof postgres> | null = null;
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

function getOwnerDb() {
  if (!_client) {
    _client = postgres(OWNER_CONNECTION, { prepare: false, max: 1 });
    _db = drizzle(_client, { schema });
  }
  return _db!;
}

async function closeDb() {
  if (_client) {
    await _client.end();
    _client = null;
    _db = null;
  }
}

function generateTempPassword(): string {
  const adjectives = ["Bright", "Swift", "Bold", "Keen", "True", "Grand"];
  const nouns = ["River", "Stone", "Eagle", "Flame", "Crest", "Pulse"];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const num = Math.floor(Math.random() * 900) + 100;
  const special = "!@#$%&*"[Math.floor(Math.random() * 6)];
  return `${adj}${noun}${num}${special}`;
}

async function signUpNeonAuth(
  email: string,
  password: string,
  name: string,
): Promise<{ userId: string | null; alreadyExists: boolean }> {
  const res = await fetch(`${NEON_AUTH_BASE_URL}/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Origin": "http://localhost:3000",
    },
    body: JSON.stringify({ email, password, name }),
  });

  if (res.ok) {
    const data = await res.json();
    const userId = data?.user?.id ?? data?.id ?? null;
    return { userId, alreadyExists: false };
  }

  const errBody = await res.text();

  if (res.status === 422 || res.status === 400) {
    if (errBody.includes("already") || errBody.includes("exists") || errBody.includes("registered")) {
      return { userId: null, alreadyExists: true };
    }
  }

  console.error(`  Neon Auth sign-up failed (${res.status}): ${errBody.slice(0, 200)}`);
  return { userId: null, alreadyExists: false };
}

async function findNeonAuthUserByEmail(email: string): Promise<string | null> {
  try {
    const res = await fetch(
      `${NEON_AUTH_BASE_URL}/list-users?search=${encodeURIComponent(email)}&limit=5`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "Origin": "http://localhost:3000",
        },
      },
    );

    if (res.ok) {
      const data = await res.json();
      const users = data?.users ?? data?.data ?? data ?? [];
      if (Array.isArray(users)) {
        const found = users.find((u: { email?: string }) => u.email?.toLowerCase() === email.toLowerCase());
        if (found) return found.id;
      }
    }
  } catch {
    // fallback: user might not be findable without admin auth
  }
  return null;
}

async function createOrUpdatePerson(
  member: TeamMember,
): Promise<{ personId: string | null; password: string; isNew: boolean; linked: boolean }> {
  const db = getOwnerDb();
  const { people } = schema;

  const existing = await db
    .select()
    .from(people)
    .where(and(eq(people.email, member.email), eq(people.orgId, ORG_ID)))
    .limit(1);

  if (existing.length > 0) {
    const person = existing[0];
    console.log(`  Person already exists: ${person.name} <${person.email}>`);

    if (person.authUserId) {
      return { personId: person.id, password: "", isNew: false, linked: true };
    }

    console.log(`  No auth_user_id linked. Attempting to find Neon Auth user...`);
    const authId = await findNeonAuthUserByEmail(member.email);
    if (authId) {
      await db.update(people).set({ authUserId: authId, updatedAt: new Date() })
        .where(and(eq(people.email, member.email), eq(people.orgId, ORG_ID)));
      console.log(`  ✓ Linked existing Neon Auth user (${authId})`);
      return { personId: person.id, password: "", isNew: false, linked: true };
    }

    const tempPassword = generateTempPassword();
    console.log(`  Creating new Neon Auth user with temp password...`);
    const { userId, alreadyExists } = await signUpNeonAuth(member.email, tempPassword, member.name);

    if (userId) {
      await db.update(people).set({ authUserId: userId, updatedAt: new Date() })
        .where(and(eq(people.email, member.email), eq(people.orgId, ORG_ID)));
      console.log(`  ✓ Created & linked Neon Auth user (${userId})`);
      return { personId: person.id, password: tempPassword, isNew: false, linked: true };
    }

    if (alreadyExists) {
      const foundId = await findNeonAuthUserByEmail(member.email);
      if (foundId) {
        await db.update(people).set({ authUserId: foundId, updatedAt: new Date() })
          .where(and(eq(people.email, member.email), eq(people.orgId, ORG_ID)));
        console.log(`  ✓ Found & linked existing Neon Auth user (${foundId})`);
        return { personId: person.id, password: "", isNew: false, linked: true };
      }
    }

    return { personId: person.id, password: tempPassword, isNew: false, linked: false };
  }

  const tempPassword = generateTempPassword();
  console.log(`  Creating Neon Auth user for ${member.email}...`);
  const { userId } = await signUpNeonAuth(member.email, tempPassword, member.name);

  let authUserId: string | null = userId;
  if (!authUserId) {
    authUserId = await findNeonAuthUserByEmail(member.email);
  }

  if (authUserId) {
    const insertResult = await db
      .insert(people)
      .values({
        orgId: ORG_ID,
        authUserId,
        name: member.name,
        email: member.email,
        role: member.role,
        avatarUrl: null,
        communicationProfile: {},
        active: true,
      })
      .returning({ id: people.id });

    console.log(`  ✓ Created person & linked Neon Auth (${authUserId})`);
    return { personId: insertResult[0]?.id ?? null, password: tempPassword, isNew: true, linked: true };
  }

  console.error(`  ✗ Failed to create Neon Auth user for ${member.email}`);
  return { personId: null, password: tempPassword, isNew: false, linked: false };
}

async function main() {
  const db = getOwnerDb();
  const { organizations } = schema;

  console.log("Verifying organization...");
  const orgResult = await db.select().from(organizations).where(eq(organizations.id, ORG_ID)).limit(1);
  if (orgResult.length === 0) {
    console.error(`Organization ${ORG_ID} not found. Run db:seed first.`);
    await closeDb();
    process.exit(1);
  }
  console.log(`Org: ${orgResult[0].name} (${ORG_ID})\n`);

  console.log("Creating / linking team members...\n");

  const results: Array<{
    name: string;
    email: string;
    role: string;
    password: string;
    loginStatus: string;
  }> = [];

  for (const member of TEAM) {
    console.log(`${member.name} <${member.email}> [${member.role}]`);

    const { password, isNew, linked, personId } = await createOrUpdatePerson(member);

    let loginStatus: string;
    if (!linked) {
      loginStatus = "Auth link failed";
    } else if (isNew) {
      loginStatus = "Ready (new)";
    } else if (password) {
      loginStatus = "Ready (linked)";
    } else {
      loginStatus = "Already existed";
    }

    results.push({
      name: member.name,
      email: member.email,
      role: member.role === "ceo" ? "CEO / Team Lead" : "Developer",
      password,
      loginStatus,
    });

    if (personId) {
      console.log(`  Person ID: ${personId}`);
    }
    console.log("");
  }

  console.log("═".repeat(100));
  console.log("TEAM CREATION SUMMARY");
  console.log("═".repeat(100));
  console.log("");

  const colWidths = {
    name: Math.max(15, ...results.map((r) => r.name.length)),
    email: Math.max(25, ...results.map((r) => r.email.length)),
    role: 16,
    password: 20,
    status: 22,
  };

  const header = [
    "Name".padEnd(colWidths.name),
    "Email".padEnd(colWidths.email),
    "Role".padEnd(colWidths.role),
    "Temporary Password".padEnd(colWidths.password),
    "Login Status",
  ].join(" | ");

  console.log(header);
  console.log("-".repeat(header.length));

  for (const r of results) {
    const row = [
      r.name.padEnd(colWidths.name),
      r.email.padEnd(colWidths.email),
      r.role.padEnd(colWidths.role),
      (r.password || "—").padEnd(colWidths.password),
      r.loginStatus,
    ].join(" | ");
    console.log(row);
  }

  console.log("");
  console.log(`Org ID: ${ORG_ID}`);
  console.log(`Neon Auth URL: ${NEON_AUTH_BASE_URL}`);
  console.log("");
  console.log("IMPORTANT: Share temporary passwords securely with each team member.");
  console.log("Users should change their password on first login.");

  await closeDb();
}

main()
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error("Script failed:", err);
    await closeDb();
    process.exit(1);
  });
