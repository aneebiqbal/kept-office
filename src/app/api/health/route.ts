import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";

export async function GET() {
  const env = getEnv();
  return NextResponse.json({
    status: "ok",
    mode: env.APP_DATA_MODE,
    timestamp: new Date().toISOString(),
  });
}
