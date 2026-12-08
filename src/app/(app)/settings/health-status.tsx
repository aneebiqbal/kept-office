"use client";

import { useState, useEffect } from "react";
import { CheckCircle2, XCircle, AlertTriangle, RefreshCw } from "lucide-react";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface HealthCheck {
  name: string;
  status: "ok" | "error" | "not_configured";
  detail: string;
}

interface HealthResponse {
  overall: "healthy" | "degraded" | "partial";
  checks: HealthCheck[];
}

const STATUS_CONFIG = {
  ok: { icon: CheckCircle2, tone: "success" as const, label: "Connected" },
  error: { icon: XCircle, tone: "danger" as const, label: "Error" },
  not_configured: { icon: AlertTriangle, tone: "warning" as const, label: "Not configured" },
};

export function HealthStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function fetchHealth() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/health/detailed");
      if (!res.ok) {
        setError("Failed to fetch health status");
        return;
      }
      const data = await res.json();
      setHealth(data);
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchHealth();
  }, []);

  return (
    <Card>
      <CardHeader
        action={
          <Button size="sm" variant="ghost" icon={<RefreshCw className="h-3 w-3" />} onClick={fetchHealth} disabled={loading}>
            Refresh
          </Button>
        }
      >
        <span className="text-sm font-medium text-text">
          Service Status {loading ? "— checking..." : health?.overall ? `— ${health.overall}` : ""}
        </span>
      </CardHeader>
      <CardContent className="space-y-0 p-0 divide-y divide-border-subtle">
        {loading && !health && (
          <div className="px-6 py-4">
            <p className="text-sm text-text-muted">Checking services...</p>
          </div>
        )}
        {error && (
          <div className="px-6 py-4">
            <p className="text-sm text-danger">{error}</p>
          </div>
        )}
        {health?.checks.map((check) => {
          const config = STATUS_CONFIG[check.status];
          const Icon = config.icon;
          return (
            <div key={check.name} className="flex items-center justify-between px-6 py-3">
              <div className="flex items-center gap-2">
                <Icon className={`h-3.5 w-3.5 ${check.status === "ok" ? "text-success" : check.status === "error" ? "text-danger" : "text-warning"}`} />
                <span className="text-sm text-text">{check.name}</span>
              </div>
              <Badge tone={config.tone} className="text-[11px]">
                {check.detail}
              </Badge>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
