"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import { Plus, RefreshCw, Trash2, ShieldCheck, ChevronUp, ChevronDown } from "lucide-react";

interface ConfigField {
  key: string;
  label: string;
  type: "api_key" | "text" | "url" | "select";
  required: boolean;
  secret: boolean;
  placeholder?: string;
  helpText?: string;
  options?: Array<{ value: string; label: string }>;
}

interface CatalogModel {
  id: string;
  label: string;
  maxInputTokens: number;
  maxOutputTokens: number;
  capabilities: {
    chat: boolean;
    structuredOutput: boolean;
    vision: boolean;
    tools: boolean;
    embedding: boolean;
  };
}

interface CatalogProvider {
  id: string;
  name: string;
  docsUrl?: string;
  defaultModel: string;
  configFields: ConfigField[];
  models: CatalogModel[];
}

interface ProviderSummary {
  id: string;
  orgId: string;
  provider: string;
  label: string;
  credentialMask: string;
  providerConfig: Record<string, unknown>;
  isActive: boolean;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  lastTestedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Routing {
  primaryProviderId: string;
  primaryModel: string;
  fallbacks: Array<{ providerId: string; model: string }>;
  enabled: boolean;
}

interface EditingState {
  id?: string;
  provider: string;
  label: string;
  config: Record<string, string>;
}

const EMPTY_EDIT: EditingState = { provider: "", label: "", config: {} };

/** Used when no routing row exists (or it could not be loaded) so the routing
 * section is always editable and Save never silently no-ops. */
const EMPTY_ROUTING: Routing = { primaryProviderId: "", primaryModel: "", fallbacks: [], enabled: false };

/**
 * Used only if the catalogue request fails, so the provider dropdown is never
 * empty and users can still connect a provider.
 */
const FALLBACK_CATALOG: CatalogProvider[] = [
  {
    id: "openai",
    name: "OpenAI",
    defaultModel: "gpt-4o-mini",
    configFields: [
      { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "sk-…" },
    ],
    models: [{
      id: "gpt-4o-mini",
      label: "GPT-4o mini",
      maxInputTokens: 128_000,
      maxOutputTokens: 16_384,
      capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
    }],
  },
  {
    id: "longcat",
    name: "LongCat",
    defaultModel: "LongCat-2.0",
    configFields: [
      { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "LongCat API key" },
    ],
    models: [{
      id: "LongCat-2.0",
      label: "LongCat-2.0",
      maxInputTokens: 128_000,
      maxOutputTokens: 8_192,
      capabilities: { chat: true, structuredOutput: true, vision: false, tools: false, embedding: false },
    }, {
      id: "LongCat-2.5",
      label: "LongCat-2.5",
      maxInputTokens: 1_000_000,
      maxOutputTokens: 256_000,
      capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
    }],
  },
  {
    id: "google",
    name: "Google Gemini",
    defaultModel: "gemini-2.0-flash",
    configFields: [
      { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "Google AI API key" },
    ],
    models: [{
      id: "gemini-2.0-flash",
      label: "Gemini 2.0 Flash",
      maxInputTokens: 1_000_000,
      maxOutputTokens: 8_192,
      capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
    }],
  },
  {
    id: "grok",
    name: "Grok (xAI)",
    defaultModel: "grok-4.7",
    configFields: [
      { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "xai-…" },
    ],
    models: [
      {
        id: "grok-4.7",
        label: "Grok 4.7",
        maxInputTokens: 500_000,
        maxOutputTokens: 128_000,
        capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
      },
      {
        id: "grok-4.6",
        label: "Grok 4.6",
        maxInputTokens: 500_000,
        maxOutputTokens: 128_000,
        capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
      },
      {
        id: "grok-4.5",
        label: "Grok 4.5",
        maxInputTokens: 500_000,
        maxOutputTokens: 128_000,
        capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
      },
      {
        id: "grok-4.3",
        label: "Grok 4.3",
        maxInputTokens: 1_000_000,
        maxOutputTokens: 128_000,
        capabilities: { chat: true, structuredOutput: true, vision: true, tools: true, embedding: false },
      },
    ],
  },
  {
    id: "groq",
    name: "Groq",
    defaultModel: "openai/gpt-oss-120b",
    configFields: [
      { key: "apiKey", label: "API key", type: "api_key", required: true, secret: true, placeholder: "gsk_…" },
    ],
    models: [
      {
        id: "openai/gpt-oss-120b",
        label: "Groq GPT-OSS 120B",
        maxInputTokens: 131_072,
        maxOutputTokens: 32_768,
        capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
      },
      {
        id: "openai/gpt-oss-20b",
        label: "Groq GPT-OSS 20B",
        maxInputTokens: 131_072,
        maxOutputTokens: 32_768,
        capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
      },
      {
        id: "qwen/qwen3.8-27b",
        label: "Groq Qwen3.8 27B",
        maxInputTokens: 131_072,
        maxOutputTokens: 32_768,
        capabilities: { chat: true, structuredOutput: true, vision: false, tools: true, embedding: false },
      },
      {
        id: "allam-2-7b",
        label: "Groq Allam 2 7B",
        maxInputTokens: 4_096,
        maxOutputTokens: 4_096,
        capabilities: { chat: true, structuredOutput: true, vision: false, tools: false, embedding: false },
      },
    ],
  },
];

export function AiProvidersClient({ orgId }: { orgId: string }) {
  const router = useRouter();
  const { show } = useToast();
  const [catalog, setCatalog] = useState<CatalogProvider[]>([]);
  const [providers, setProviders] = useState<ProviderSummary[]>([]);
  const [routing, setRouting] = useState<Routing | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const base = `/api/organizations/${orgId}`;

  const load = useCallback(async () => {
    setLoadError(null);
    const [catalogResult, providersResult, routingResult] = await Promise.allSettled([
      fetch(`${base}/ai-providers/catalog`).then((res) => (res.ok ? res.json() : Promise.reject(new Error("catalog failed")))),
      fetch(`${base}/ai-providers`).then((res) => (res.ok ? res.json() : Promise.reject(new Error("providers failed")))),
      fetch(`${base}/ai-routing`).then((res) => (res.ok ? res.json() : Promise.reject(new Error("routing failed")))),
    ]);

    const catalogData = catalogResult.status === "fulfilled"
      ? catalogResult.value as { providers: CatalogProvider[] }
      : null;
    const providersData = providersResult.status === "fulfilled"
      ? providersResult.value as { providers: ProviderSummary[] }
      : null;
    const routingData = routingResult.status === "fulfilled"
      ? routingResult.value as { routing: Routing | null }
      : null;

    // The catalogue is independent of the other requests: a failure to load
    // saved connections must not leave the provider dropdown empty.
    setCatalog(catalogData?.providers?.length ? catalogData.providers : FALLBACK_CATALOG);
    setProviders(providersData?.providers ?? []);
    setRouting(routingData?.routing ?? EMPTY_ROUTING);

    const problems: string[] = [];
    if (!catalogData) problems.push("catalogue unavailable (showing a minimal list)");
    if (!providersData) problems.push("saved connections unavailable");
    if (routingResult.status !== "fulfilled") problems.push("routing unavailable");
    if (problems.length > 0) setLoadError(`AI provider settings: ${problems.join("; ")}.`);

    setLoaded(true);
  }, [base]);

  useEffect(() => {
    void load();
  }, [load]);

  const catalogById = useMemo(() => {
    const map = new Map(catalog.map((provider) => [provider.id, provider]));
    return map;
  }, [catalog]);

  function startAdd() {
    setEditing({ ...EMPTY_EDIT });
  }

  function startEdit(provider: ProviderSummary) {
    setEditing({
      id: provider.id,
      provider: provider.provider,
      label: provider.label,
      config: {
        ...(provider.providerConfig as Record<string, string>),
        // Never pre-fill a credential; rotation is explicit.
        apiKey: "",
      },
    });
  }

  async function saveEditing() {
    if (!editing) return;
    if (!editing.provider || !editing.label.trim()) {
      show("Provider and label are required", "danger");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        provider: editing.provider,
        label: editing.label.trim(),
        config: editing.config,
      };
      const res = editing.id
        ? await fetch(`${base}/ai-providers/${editing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch(`${base}/ai-providers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        show(data.error ?? "Could not save provider", "danger");
        return;
      }
      show(editing.id ? "Provider updated" : "Provider added");
      setEditing(null);
      await load();
      router.refresh();
    } catch {
      show("Could not save provider", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function testUnsaved() {
    if (!editing) return;
    if (!editing.provider) return;
    setTesting("new");
    try {
      const res = await fetch(`${base}/ai-providers/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: editing.provider, config: editing.config }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        show(data.error ?? "Connection test failed", "danger");
        return;
      }
      show(data.ok ? "Connection successful" : `Connection failed: ${data.message}`, data.ok ? "success" : "danger");
    } catch {
      show("Connection test failed", "danger");
    } finally {
      setTesting(null);
    }
  }

  async function testSaved(id: string) {
    setTesting(id);
    try {
      const res = await fetch(`${base}/ai-providers/${id}/test`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        show(data.error ?? "Connection test failed", "danger");
        return;
      }
      show(data.ok ? "Connection successful" : `Connection failed: ${data.message}`, data.ok ? "success" : "danger");
      await load();
    } catch {
      show("Connection test failed", "danger");
    } finally {
      setTesting(null);
    }
  }

  async function removeProvider(id: string, label: string) {
    if (!window.confirm(`Remove "${label}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      const res = await fetch(`${base}/ai-providers/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        show(data.error ?? "Could not remove provider", "danger");
        return;
      }
      show("Provider removed");
      await load();
      router.refresh();
    } catch {
      show("Could not remove provider", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function saveRouting() {
    if (!routing) return;
    setBusy(true);
    try {
      const res = await fetch(`${base}/ai-routing`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(routing),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        show(data.error ?? "Could not save routing", "danger");
        return;
      }
      show("Routing saved");
      setRouting(data.routing);
      router.refresh();
    } catch {
      show("Could not save routing", "danger");
    } finally {
      setBusy(false);
    }
  }

  const editingDescriptor = editing ? catalogById.get(editing.provider) : undefined;

  const canSaveEditing = (() => {
    if (!editing || !editing.provider || !editing.label.trim()) return false;
    const required = editingDescriptor?.configFields.filter((field) => field.required) ?? [];
    return required.every((field) => {
      if (field.type === "api_key" && editing.id) return true; // rotation optional when editing
      return (editing.config[field.key] ?? "").trim() !== "";
    });
  })();

  const providerLabel = useCallback((id: string) => {
    return providers.find((entry) => entry.id === id)?.label
      ?? catalogById.get(id)?.name
      ?? id;
  }, [providers, catalogById]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-text-faint">
          Connectors are encrypted at rest and never leave the server in plaintext.
        </p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => load()} disabled={busy}>
            Refresh
          </Button>
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={startAdd} disabled={busy}>
            Add provider
          </Button>
        </div>
      </div>

      {loadError && (
        <p className="rounded-lg border border-warning/40 bg-warning-bg/30 px-3 py-2 text-[11.5px] text-warning">
          {loadError}
        </p>
      )}

      <Card>
        <CardHeader>Active configuration</CardHeader>
        <CardContent className="space-y-1.5 text-[12.5px]">
          {routing?.enabled ? (
            <>
              <p className="font-medium text-success">Organisation routing is active</p>
              <p className="text-text-muted">
                Primary: {providerLabel(routing.primaryProviderId)} · {routing.primaryModel}
                {routing.fallbacks.length > 0
                  ? ` · ${routing.fallbacks.length} ordered fallback${routing.fallbacks.length === 1 ? "" : "s"}`
                  : ""}
              </p>
            </>
          ) : (
            <>
              <p className="font-medium text-warning">Setup required</p>
              <p className="text-text-muted">
                No AI provider is configured for this organisation, so AI features are unavailable.
              </p>
              <p className="text-[11px] text-text-faint">
                Add a provider connection above and enable routing to activate AI across Kept.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {!loaded ? (
        <p className="text-[12px] text-text-muted">Loading…</p>
      ) : providers.length === 0 ? (
        <p className="text-[12px] text-text-muted">
          No provider connections yet. Environment-based providers remain active until you configure organisation providers.
        </p>
      ) : (
        <div className="grid gap-3">
          {providers.map((provider) => {
            const descriptor = catalogById.get(provider.provider);
            return (
              <Card key={provider.id} className="px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[13px] font-medium text-text">{provider.label}</p>
                      <Badge tone="neutral">{descriptor?.name ?? provider.provider}</Badge>
                      <Badge tone={provider.isActive ? "success" : "neutral"}>
                        {provider.isActive ? "Active" : "Paused"}
                      </Badge>
                      <Badge tone={provider.lastTestStatus === "ok" ? "success" : provider.lastTestStatus === "error" ? "danger" : "neutral"}>
                        {provider.lastTestStatus === "ok" ? "Connected" : provider.lastTestStatus === "error" ? "Error" : "Untested"}
                      </Badge>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-[11.5px] text-text-faint">
                      <ShieldCheck className="h-3 w-3" />
                      {provider.credentialMask} · {String(provider.providerConfig.model ?? descriptor?.defaultModel ?? "default model")}
                    </p>
                    {provider.lastTestMessage ? (
                      <p className="mt-0.5 text-[11px] text-text-faint">{provider.lastTestMessage}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => testSaved(provider.id)} loading={testing === provider.id}>
                      Test
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => startEdit(provider)}>
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => removeProvider(provider.id, provider.label)}>
                      Remove
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {editing ? (
        <Card>
          <CardHeader>{editing.id ? "Edit provider" : "Add provider"}</CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-text">Provider</label>
                <Select
                  value={editing.provider}
                  onChange={(event) => setEditing({ ...editing, provider: event.target.value, config: {} })}
                  disabled={Boolean(editing.id)}
                >
                  <option value="">Select provider…</option>
                  {catalog.map((provider) => (
                    <option key={provider.id} value={provider.id}>{provider.name}</option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-text">Label</label>
                <Input
                  value={editing.label}
                  onChange={(event) => setEditing({ ...editing, label: event.target.value })}
                  placeholder="e.g. Primary OpenAI"
                />
              </div>
            </div>

            {editingDescriptor?.configFields.map((field) => (
              <div key={field.key}>
                <label className="mb-1 block text-[12px] font-medium text-text">
                  {field.label}
                  {field.required ? " *" : ""}
                </label>
                {field.type === "select" ? (
                  <Select
                    value={editing.config[field.key] ?? ""}
                    onChange={(event) => setEditing({
                      ...editing,
                      config: { ...editing.config, [field.key]: event.target.value },
                    })}
                  >
                    <option value="">Select…</option>
                    {(field.options ?? []).map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </Select>
                ) : (
                  <Input
                    type={field.type === "api_key" ? "password" : field.type === "url" ? "url" : "text"}
                    value={editing.config[field.key] ?? ""}
                    onChange={(event) => setEditing({
                      ...editing,
                      config: { ...editing.config, [field.key]: event.target.value },
                    })}
                    placeholder={field.placeholder}
                    autoComplete="off"
                  />
                )}
                {field.helpText ? <p className="mt-1 text-[11px] text-text-faint">{field.helpText}</p> : null}
              </div>
            ))}

            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={saveEditing} loading={busy} disabled={!canSaveEditing}>
                Save
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={testUnsaved}
                loading={testing === "new"}
                disabled={!editing.provider || !canSaveEditing}
              >
                Test connection
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(null)} disabled={busy}>
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <RoutingSection
        routing={routing ?? EMPTY_ROUTING}
        providers={providers}
        catalog={catalog}
        disabled={busy}
        onChange={setRouting}
        onSave={saveRouting}
      />
    </div>
  );
}

function RoutingSection({
  routing,
  providers,
  catalog,
  disabled,
  onChange,
  onSave,
}: {
  routing: Routing;
  providers: ProviderSummary[];
  catalog: CatalogProvider[];
  disabled: boolean;
  onChange: (routing: Routing) => void;
  onSave: () => void;
}) {
  const activeProviders = providers.filter((provider) => provider.isActive);

  const modelsFor = (providerId: string): CatalogModel[] => {
    const provider = providers.find((entry) => entry.id === providerId);
    return catalog.find((entry) => entry.id === provider?.provider)?.models ?? [];
  };

  return (
    <Card>
      <CardHeader>Routing & fallback</CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[12px] font-medium text-text">Primary provider</label>
            <Select
              value={routing.primaryProviderId}
              onChange={(event) => onChange({ ...routing, primaryProviderId: event.target.value })}
              disabled={disabled}
            >
              <option value="">Select provider…</option>
              {activeProviders.map((provider) => (
                <option key={provider.id} value={provider.id}>{provider.label}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-medium text-text">Primary model</label>
            <Select
              value={routing.primaryModel}
              onChange={(event) => onChange({ ...routing, primaryModel: event.target.value })}
              disabled={disabled || !routing.primaryProviderId}
            >
              <option value="">Select model…</option>
              {modelsFor(routing.primaryProviderId).map((model) => (
                <option key={model.id} value={model.id}>{model.label}</option>
              ))}
            </Select>
          </div>
        </div>

        {activeProviders.length === 0 && (
          <p className="rounded-lg bg-surface-muted px-3 py-2 text-[11.5px] text-text-muted">
            Add and activate a provider connection above to configure primary and fallback routing.
          </p>
        )}

        <div className="space-y-2">
          <p className="text-[12px] font-medium text-text">Fallback chain</p>
          {routing.fallbacks.map((fallback, index) => (
            <div key={`${fallback.providerId}-${index}`} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
              <Select
                value={fallback.providerId}
                onChange={(event) => {
                  const fallbacks = [...routing.fallbacks];
                  fallbacks[index] = { ...fallback, providerId: event.target.value, model: "" };
                  onChange({ ...routing, fallbacks });
                }}
                disabled={disabled}
              >
                <option value="">Provider…</option>
                {activeProviders.map((provider) => (
                  <option key={provider.id} value={provider.id}>{provider.label}</option>
                ))}
              </Select>
              <Select
                value={fallback.model}
                onChange={(event) => {
                  const fallbacks = [...routing.fallbacks];
                  fallbacks[index] = { ...fallback, model: event.target.value };
                  onChange({ ...routing, fallbacks });
                }}
                disabled={disabled || !fallback.providerId}
              >
                <option value="">Model…</option>
                {modelsFor(fallback.providerId).map((model) => (
                  <option key={model.id} value={model.id}>{model.label}</option>
                ))}
              </Select>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ChevronUp className="h-3.5 w-3.5" />}
                  aria-label={`Move fallback ${index + 1} up`}
                  onClick={() => {
                    if (index === 0) return;
                    const fallbacks = [...routing.fallbacks];
                    [fallbacks[index - 1], fallbacks[index]] = [fallbacks[index], fallbacks[index - 1]];
                    onChange({ ...routing, fallbacks });
                  }}
                  disabled={disabled || index === 0}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<ChevronDown className="h-3.5 w-3.5" />}
                  aria-label={`Move fallback ${index + 1} down`}
                  onClick={() => {
                    if (index === routing.fallbacks.length - 1) return;
                    const fallbacks = [...routing.fallbacks];
                    [fallbacks[index + 1], fallbacks[index]] = [fallbacks[index], fallbacks[index + 1]];
                    onChange({ ...routing, fallbacks });
                  }}
                  disabled={disabled || index === routing.fallbacks.length - 1}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => onChange({ ...routing, fallbacks: routing.fallbacks.filter((_, i) => i !== index) })}
                  disabled={disabled}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => onChange({ ...routing, fallbacks: [...routing.fallbacks, { providerId: "", model: "" }] })}
            disabled={disabled || activeProviders.length < 2}
          >
            Add fallback
          </Button>
        </div>

        <label className="flex items-center gap-2 text-[12.5px] text-text">
          <input
            type="checkbox"
            checked={routing.enabled}
            onChange={(event) => onChange({ ...routing, enabled: event.target.checked })}
            disabled={disabled}
          />
          Organisation routing enabled
        </label>

        <Button size="sm" onClick={onSave} loading={disabled} disabled={!routing.primaryProviderId || !routing.primaryModel}>
          Save routing
        </Button>
      </CardContent>
    </Card>
  );
}
