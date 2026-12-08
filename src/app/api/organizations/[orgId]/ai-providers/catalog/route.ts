import { NextResponse } from "next/server";
import { listProviderDescriptors } from "@/infrastructure/ai/providers/registry";
import { requireAiAdmin } from "@/lib/auth/ai-admin";

export async function GET(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;

  const providers = listProviderDescriptors().map((descriptor) => ({
    id: descriptor.id,
    name: descriptor.name,
    docsUrl: descriptor.docsUrl,
    defaultModel: descriptor.defaultModel,
    configFields: descriptor.configFields,
    models: descriptor.models,
  }));

  return NextResponse.json({ providers });
}
