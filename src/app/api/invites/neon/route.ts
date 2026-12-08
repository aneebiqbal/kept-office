import { neonAcceptance } from "@/infrastructure/invitations/neon-handlers";
export const runtime = "nodejs";
export const GET = (request: Request) => neonAcceptance(request, false);
export const POST = (request: Request) => neonAcceptance(request, true);
