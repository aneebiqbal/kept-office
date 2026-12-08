import { Suspense } from "react";
import { getEnv } from "@/lib/env";
import LoginForm from "./login-form";
import {
  EXTRA_MOCK_PERSONAS,
  SEED_MOCK_PERSONAS,
  type MockPersona,
} from "@/mocks/auth-personas";

// The provider is resolved server-side; render per request so a build made
// with one provider is never served under another.
export const dynamic = "force-dynamic";

export default function LoginPage() {
  const env = getEnv();
  const authProvider = env.AUTH_PROVIDER;
  // Only advertise personas that actually exist in the active data mode.
  const mockPersonas: MockPersona[] =
    env.APP_DATA_MODE === "mock"
      ? [...SEED_MOCK_PERSONAS, ...EXTRA_MOCK_PERSONAS]
      : SEED_MOCK_PERSONAS;

  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><p className="text-sm text-text-muted">Loading...</p></div>}>
      <LoginForm authProvider={authProvider} mockPersonas={mockPersonas} />
    </Suspense>
  );
}
