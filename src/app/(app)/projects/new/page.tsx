"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";

interface Client {
  id: string;
  name: string;
}

interface Person {
  id: string;
  name: string;
  role: string;
}

const STEPS = ["Client", "Project details", "Context", "Ownership"];

export default function NewProjectPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [showNewClient, setShowNewClient] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientContact, setNewClientContact] = useState("");

  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");

  const [facts, setFacts] = useState<string[]>([""]);

  const [people, setPeople] = useState<Person[]>([]);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);
  const [contributorIds, setContributorIds] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/clients")
      .then((res) => (res.ok ? res.json() : { clients: [] }))
      .then((data) => setClients(data.clients ?? []))
      .catch(() => {});
    fetch("/api/people")
      .then((res) => (res.ok ? res.json() : { people: [] }))
      .then((data) => setPeople(data.people ?? []))
      .catch(() => {});
  }, []);

  function addFact() {
    setFacts([...facts, ""]);
  }

  function updateFact(index: number, value: string) {
    const updated = [...facts];
    updated[index] = value;
    setFacts(updated);
  }

  function removeFact(index: number) {
    if (facts.length <= 1) return;
    setFacts(facts.filter((_, i) => i !== index));
  }

  async function handleSubmit() {
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: projectName,
          description: projectDescription || null,
          clientId: selectedClientId,
          newClient: selectedClientId
            ? null
            : { name: newClientName, contactName: newClientContact },
          facts: facts.filter((f) => f.trim().length > 0),
          ownerId: selectedOwnerId,
          contributorIds,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Failed to create project");
        return;
      }

      const data = await res.json();
      router.refresh();
      router.push(`/projects/${data.projectId}`);
    } catch {
      setError("Failed to create project. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const canProceedStep1 =
    selectedClientId || (newClientName.trim().length > 0 && newClientContact.trim().length > 0);
  const canProceedStep2 = projectName.trim().length > 0;
  const canSubmit = Boolean(selectedOwnerId);
  const clientLabel = selectedClientId
    ? clients.find((c) => c.id === selectedClientId)?.name
    : newClientName || "—";
  const ownerLabel = people.find((p) => p.id === selectedOwnerId)?.name ?? "—";

  return (
    <PageContainer width="form">
      <button
        onClick={() => router.push("/projects")}
        className="mb-3 inline-flex items-center gap-1 text-sm text-text-muted hover:text-text"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to projects
      </button>
      <h1 className="text-2xl font-semibold tracking-tight text-text">New Project</h1>

      <ol className="mt-6 mb-8 flex items-center gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n === step ? "current" : n < step ? "done" : "upcoming";
          return (
            <li key={label} className="flex flex-1 items-center gap-2">
              <div
                className={cn(
                  "flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                  state === "done" && "bg-primary text-primary-foreground",
                  state === "current" && "border-2 border-primary text-primary",
                  state === "upcoming" && "border border-border text-text-faint",
                )}
              >
                {state === "done" ? <Check className="h-3 w-3" /> : n}
              </div>
              <span
                className={cn(
                  "hidden text-xs font-medium sm:inline",
                  state === "upcoming" ? "text-text-faint" : "text-text",
                )}
              >
                {label}
              </span>
              {n < STEPS.length && <div className="h-px flex-1 bg-border" />}
            </li>
          );
        })}
      </ol>

      {error && <Alert tone="danger" title={error} className="mb-6" />}

      {step === 1 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-medium text-text">Who is this project for?</h2>
          </div>
          {clients.length > 0 && !showNewClient && (
            <div className="space-y-2">
              {clients.map((client) => (
                <button
                  key={client.id}
                  onClick={() => setSelectedClientId(client.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-md border p-4 text-left text-sm font-medium transition-colors duration-150",
                    selectedClientId === client.id
                      ? "border-primary bg-info-bg text-primary"
                      : "border-border text-text hover:border-border-strong",
                  )}
                >
                  {client.name}
                  {selectedClientId === client.id && <Check className="h-4 w-4" />}
                </button>
              ))}
              <button
                onClick={() => setShowNewClient(true)}
                className="text-sm font-medium text-primary hover:underline"
              >
                + Create new client
              </button>
            </div>
          )}
          {(showNewClient || clients.length === 0) && (
            <div className="space-y-4">
              <FormField label="Client / company name" htmlFor="client-name">
                <Input
                  id="client-name"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  placeholder="Acme Corp"
                />
              </FormField>
              <FormField label="Contact name" htmlFor="client-contact">
                <Input
                  id="client-contact"
                  value={newClientContact}
                  onChange={(e) => setNewClientContact(e.target.value)}
                  placeholder="John Smith"
                />
              </FormField>
              {clients.length > 0 && (
                <button
                  onClick={() => setShowNewClient(false)}
                  className="text-sm text-text-muted hover:text-text"
                >
                  ← Select existing client
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <h2 className="text-lg font-medium text-text">Project details</h2>
          <FormField label="Project name" htmlFor="project-name">
            <Input
              id="project-name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Mythos"
              autoFocus
            />
          </FormField>
          <FormField label="Description" htmlFor="project-description" optional>
            <Textarea
              id="project-description"
              value={projectDescription}
              onChange={(e) => setProjectDescription(e.target.value)}
              rows={3}
              placeholder="What is this project?"
            />
          </FormField>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div>
            <h2 className="text-lg font-medium text-text">Project context</h2>
            <p className="mt-1 text-sm text-text-muted">
              These facts help AI write accurate client replies later.
            </p>
          </div>
          <div className="space-y-2">
            {facts.map((fact, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  value={fact}
                  onChange={(e) => updateFact(index, e.target.value)}
                  placeholder="e.g. Uses React Native, deployed on AWS"
                />
                {facts.length > 1 && (
                  <button
                    onClick={() => removeFact(index)}
                    aria-label="Remove fact"
                    className="rounded-md px-2 text-text-faint hover:text-text"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
          <button onClick={addFact} className="text-sm font-medium text-primary hover:underline">
            + Add another fact
          </button>
        </div>
      )}

      {step === 4 && (
        <div className="space-y-5">
          <h2 className="text-lg font-medium text-text">Team</h2>
          <p className="text-sm text-text-muted">
            Who works on this project. Ownership is visibility and access — it never creates tasks.
          </p>
          <FormField label="Primary owner" htmlFor="owner">
            <Select id="owner" value={selectedOwnerId ?? ""} onChange={(e) => setSelectedOwnerId(e.target.value || null)}>
              <option value="">Select developer</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name} ({person.role})
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Contributors" htmlFor="contributors" optional>
            <div className="space-y-1.5">
              {people
                .filter((p) => p.id !== selectedOwnerId)
                .map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() =>
                      setContributorIds((prev) =>
                        prev.includes(person.id)
                          ? prev.filter((id) => id !== person.id)
                          : [...prev, person.id],
                      )
                    }
                    className={
                      contributorIds.includes(person.id)
                        ? "flex w-full items-center justify-between rounded-lg border border-primary bg-primary-subtle px-3.5 py-2.5 text-left text-[13.5px] text-primary"
                        : "flex w-full items-center justify-between rounded-lg border border-border-subtle px-3.5 py-2.5 text-left text-[13.5px] text-text-secondary hover:border-border hover:bg-surface-muted"
                    }
                  >
                    <span>{person.name}</span>
                    {contributorIds.includes(person.id) && (
                      <span className="text-[11px] font-medium">Contributor</span>
                    )}
                  </button>
                ))}
            </div>
          </FormField>

          <Card className="bg-surface-muted/50 p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-faint">Summary</p>
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between">
                <dt className="text-text-muted">Client</dt>
                <dd className="text-text">{clientLabel}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-muted">Project</dt>
                <dd className="text-text">{projectName || "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-muted">Owner</dt>
                <dd className="text-text">{ownerLabel}</dd>
              </div>
            </dl>
          </Card>
        </div>
      )}

      <div className="mt-8 flex items-center justify-between">
        {step > 1 ? (
          <Button variant="ghost" onClick={() => setStep(step - 1)} icon={<ArrowLeft className="h-4 w-4" />}>
            Back
          </Button>
        ) : (
          <div />
        )}

        {step < 4 ? (
          <Button
            onClick={() => setStep(step + 1)}
            disabled={(step === 1 && !canProceedStep1) || (step === 2 && !canProceedStep2)}
          >
            Continue
            <ArrowRight className="ml-1.5 h-4 w-4" />
          </Button>
        ) : (
          <Button onClick={handleSubmit} disabled={!canSubmit} loading={isSubmitting}>
            Create Project
          </Button>
        )}
      </div>
    </PageContainer>
  );
}
