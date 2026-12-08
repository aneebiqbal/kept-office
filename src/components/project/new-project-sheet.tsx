"use client";

import { useState } from "react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { CheckCircle2 } from "lucide-react";

interface NewProjectSheetProps {
  open: boolean;
  onClose: () => void;
  people: Array<{ id: string; name: string; role: string }>;
}

interface Client {
  id: string;
  name: string;
}

const TECHNICAL_LEVELS = [
  { value: "non-technical", label: "Non-technical" },
  { value: "moderate", label: "Moderate" },
  { value: "technical", label: "Technical" },
];

export function NewProjectSheet({ open, onClose, people }: NewProjectSheetProps) {
  const { show } = useToast();
  const [step, setStep] = useState<"client" | "project">("client");
  const [success, setSuccess] = useState(false);

  // Client fields
  const [clientId, setClientId] = useState("");
  const [newClientName, setNewClientName] = useState("");
  const [newClientContact, setNewClientContact] = useState("");
  const [newClientEmail, setNewClientEmail] = useState("");
  const [newClientTech, setNewClientTech] = useState("moderate");
  const [creatingNewClient, setCreatingNewClient] = useState(false);

  // Project fields
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [ownerId, setOwnerId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [clients] = useState<Client[]>([]);

  async function handleCreateClient() {
    if (!newClientName.trim() || !newClientContact.trim()) return;
    setCreatingNewClient(true);

    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newClientName.trim(),
          contactName: newClientContact.trim(),
          email: newClientEmail.trim() || null,
          technicalLevel: newClientTech,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setClientId(data.client.id);
        setStep("project");
        show("Client created");
      } else {
        const data = await res.json();
        show(data.error ?? "Failed to create client", "danger");
      }
    } catch {
      show("Failed to create client", "danger");
    } finally {
      setCreatingNewClient(false);
    }
  }

  async function handleCreateProject() {
    if (!projectName.trim() || !ownerId) return;
    setSubmitting(true);

    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: projectName.trim(),
          description: projectDescription.trim() || null,
          clientId,
          primaryOwnerId: ownerId,
        }),
      });

      if (res.ok) {
        setSuccess(true);
        show("Project created");
        setTimeout(() => {
          setSuccess(false);
          onClose();
          resetForm();
        }, 1500);
      } else {
        const data = await res.json();
        show(data.error ?? "Failed to create project", "danger");
      }
    } catch {
      show("Failed to create project", "danger");
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setStep("client");
    setClientId("");
    setNewClientName("");
    setNewClientContact("");
    setNewClientEmail("");
    setNewClientTech("moderate");
    setProjectName("");
    setProjectDescription("");
    setOwnerId("");
  }

  if (success) {
    return (
      <Sheet open={open} onClose={onClose} title="Success">
        <div className="flex flex-col items-center justify-center py-12">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success-bg">
            <CheckCircle2 className="h-6 w-6 text-success" />
          </div>
          <h3 className="mt-4 text-[16px] font-semibold text-text">Project Created!</h3>
          <p className="mt-1 text-[13px] text-text-muted">You can now assign responsibilities to your team.</p>
        </div>
      </Sheet>
    );
  }

  if (step === "client") {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title="New Project"
        description="First, select or create a client."
        footer={
          <div className="flex gap-2">
            <Button
              onClick={() => {
                if (clientId) setStep("project");
                else handleCreateClient();
              }}
              disabled={!clientId && (!newClientName.trim() || !newClientContact.trim())}
              loading={creatingNewClient}
              className="flex-1"
            >
              {clientId ? "Next" : "Create Client & Continue"}
            </Button>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {clients.length > 0 && !creatingNewClient && (
            <>
              <FormField label="Select Existing Client" htmlFor="client">
                <Select id="client" value={clientId} onChange={(e) => setClientId(e.target.value)}>
                  <option value="">Create new client</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              {clientId && (
                <Button type="button" variant="secondary" onClick={() => setStep("project")}>
                  Next
                </Button>
              )}
            </>
          )}

          {!clientId && (
            <>
              <FormField label="Client Name" htmlFor="client-name">
                <input
                  id="client-name"
                  type="text"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-faint transition-colors duration-150 focus:border-primary focus:outline-none"
                  placeholder="Acme Corp"
                />
              </FormField>
              <FormField label="Contact Name" htmlFor="client-contact">
                <input
                  id="client-contact"
                  type="text"
                  value={newClientContact}
                  onChange={(e) => setNewClientContact(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-faint transition-colors duration-150 focus:border-primary focus:outline-none"
                  placeholder="John Smith"
                />
              </FormField>
              <FormField label="Contact Email" htmlFor="client-email" optional>
                <input
                  id="client-email"
                  type="email"
                  value={newClientEmail}
                  onChange={(e) => setNewClientEmail(e.target.value)}
                  className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-faint transition-colors duration-150 focus:border-primary focus:outline-none"
                  placeholder="john@acme.com"
                />
              </FormField>
              <FormField label="Technical Level" htmlFor="client-tech">
                <Select id="client-tech" value={newClientTech} onChange={(e) => setNewClientTech(e.target.value)}>
                  {TECHNICAL_LEVELS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </FormField>
            </>
          )}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New Project"
      description={`Project for ${newClientName || "client"}`}
      footer={
        <div className="flex gap-2">
          <Button onClick={handleCreateProject} disabled={!projectName.trim() || !ownerId} loading={submitting} className="flex-1">
            Create Project
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <FormField label="Project Name" htmlFor="project-name">
          <input
            id="project-name"
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-faint transition-colors duration-150 focus:border-primary focus:outline-none"
            placeholder="Project Alpha"
          />
        </FormField>

        <FormField label="Description" htmlFor="project-desc" optional>
          <input
            id="project-desc"
            type="text"
            value={projectDescription}
            onChange={(e) => setProjectDescription(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-faint transition-colors duration-150 focus:border-primary focus:outline-none"
            placeholder="Brief project description"
          />
        </FormField>

        <FormField label="Project Owner" htmlFor="owner">
          <Select id="owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">Select owner</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.role})
              </option>
            ))}
          </Select>
        </FormField>
      </div>
    </Sheet>
  );
}
