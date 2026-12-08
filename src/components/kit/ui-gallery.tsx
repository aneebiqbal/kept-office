"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleMinus,
  Flag,
  Info,
  LogIn,
  MessageSquare,
  Moon,
  OctagonAlert,
  Search,
  Sparkles,
  Sun,
  TrendingUp,
  X,
} from "lucide-react";
import { useTheme } from "@/components/theme/theme-provider";
import { cn } from "@/lib/utils";
import { Button, IconButton } from "./button";
import { Avatar, Badge, Kbd, StatusBadge, Tooltip } from "./badge";
import {
  Checkbox,
  ChoiceCard,
  Field,
  Input,
  Segmented,
  Select,
  Switch,
  Textarea,
} from "./field";
import { Banner, Card, CardHeader, EmptyState, Progress, Skeleton, Tabs } from "./card";
import { MetaRow, PageHeader, SnapshotStrip, T } from "./layout";
import { Modal, Sheet } from "./overlay";
import { STATUS, TONE, TONE_MEANING } from "./status";
import { Sidebar, Topbar } from "@/components/app-shell/app-shell";

function Frame({ label, width, children }: { label: string; width: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className={T.label}>{label}</p>
      <div className={cn("h-[420px] overflow-hidden rounded-xl border border-line bg-canvas", width)}>{children}</div>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-0.5 px-5 pb-3 pt-4">
        <h2 className={T.sectionTitle}>{title}</h2>
        {description && <p className={T.small}>{description}</p>}
      </div>
      <div className="border-y border-line bg-canvas p-5">{children}</div>
    </Card>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>;
}

const ALL_STATUSES = Object.entries(STATUS);

export function UiGallery() {
  const { setTheme, resolved } = useTheme();
  const [choice, setChoice] = useState("progress");
  const [seg, setSeg] = useState("client");
  const [chk, setChk] = useState(true);
  const [sw, setSw] = useState(true);
  const [tab, setTab] = useState("needs");
  const [modal, setModal] = useState(false);
  const [sheet, setSheet] = useState(false);

  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6 px-4 py-6 md:px-8 md:py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className={cn(T.label, "mb-1.5")}>Design system</p>
            <h1 className={T.pageTitle}>UI primitives</h1>
            <p className="mt-1 max-w-[62ch] text-sm leading-5 text-fg-muted">
              Every primitive in all its variants. Compare with the Components section of the prototype. Dev only: this
              route 404s in production.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-fg-faint">{resolved} theme</span>
            <IconButton
              icon={resolved === "dark" ? <Sun size={15} /> : <Moon size={15} />}
              label={resolved === "dark" ? "Switch to light" : "Switch to dark"}
              variant="secondary"
              onClick={() => setTheme(resolved === "dark" ? "light" : "dark")}
            />
          </div>
        </header>

        {/* Buttons */}
        <Section title="Buttons" description="Four variants and three sizes. One primary button per area.">
          <div className="flex flex-col gap-4">
            <Row>
              <Button variant="primary">Close day</Button>
              <Button variant="secondary">Update</Button>
              <Button variant="ghost">Cancel</Button>
              <Button variant="danger">Report blocker</Button>
            </Row>
            <Row>
              <Button size="sm" variant="primary">Small</Button>
              <Button size="md" variant="primary">Medium</Button>
              <Button size="lg" variant="primary">Large</Button>
            </Row>
            <Row>
              <Button variant="primary" icon={<Check size={16} />}>Close day</Button>
              <Button variant="secondary" icon={<LogIn size={16} />}>Start day</Button>
              <Button variant="secondary" iconRight={<ArrowRight size={14} />}>Open project</Button>
              <Button variant="ghost" icon={<Sparkles size={16} />}>Draft with AI</Button>
            </Row>
            <Row>
              <IconButton icon={<Search size={16} />} label="Search" variant="secondary" />
              <IconButton icon={<X size={16} />} label="Close" />
              <IconButton icon={<CheckCircle2 size={16} />} label="Refresh" />
            </Row>
            <Row>
              <Button variant="primary" loading>Saving…</Button>
              <Button variant="ghost" loading>Drafting…</Button>
              <Button variant="primary" disabled>Disabled</Button>
            </Row>
          </div>
        </Section>

        {/* Badges */}
        <Section title="Badges" description="Small, read-only labels. StatusBadge gets colour from one map.">
          <div className="flex flex-col gap-3">
            <Row>
              {(Object.keys(TONE) as (keyof typeof TONE)[]).map((t) => (
                <Badge key={t} tone={t} dot>
                  {TONE[t].name}
                </Badge>
              ))}
            </Row>
            <Row>
              <Badge tone="info" icon={<MessageSquare size={12} strokeWidth={2} />}>From client</Badge>
              <Badge tone="neutral" icon={<Sparkles size={12} strokeWidth={2} />}>AI draft · you review</Badge>
              <Badge tone="warning" dot>Needs update</Badge>
              <Badge tone="neutral" variant="outline">Round 2</Badge>
            </Row>
            {ALL_STATUSES.map(([domain, map]) => (
              <div key={domain}>
                <p className={cn(T.label, "mb-2")}>{domain}</p>
                <Row>
                  {Object.keys(map).map((v) => (
                    <StatusBadge key={v} domain={domain as never} value={v} />
                  ))}
                </Row>
              </div>
            ))}
          </div>
        </Section>

        {/* Status language */}
        <Section title="Status language" description="Every backend status maps to one of six tones.">
          <div className="flex flex-col gap-3">
            {(Object.keys(TONE) as (keyof typeof TONE)[]).map((tone) => (
              <div key={tone} className="flex items-start gap-3">
                <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ring-line ${TONE[tone].soft}`}>
                  <span className={`block h-2.5 w-2.5 rounded-full ${TONE[tone].dot}`} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-fg">{TONE[tone].name}</p>
                  <p className={cn(T.mono, "text-fg-faint")}>{tone}</p>
                  <p className="text-[13px] leading-5 text-fg-muted">{TONE_MEANING[tone]}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* Inputs */}
        <Section title="Inputs" description="Every field has a visible label. Errors explain how to fix them.">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Task title" htmlFor="g-title" required hint="Start with a verb, e.g. “Fix OTP redirect loop”.">
              <Input id="g-title" placeholder="What needs doing?" />
            </Field>
            <Field label="Project" htmlFor="g-proj" required>
              <Select id="g-proj" defaultValue="mythos">
                <option value="mythos">Mythos redesign</option>
                <option value="relay">Relay Labs site</option>
              </Select>
            </Field>
            <Field label="What’s blocking you?" htmlFor="g-block" required error="Describe the blocker so your team lead can unblock you.">
              <Textarea id="g-block" error placeholder="e.g. Need staging credentials" rows={3} />
            </Field>
            <Field label="Anything to hand over?" htmlFor="g-hand" optional>
              <Textarea id="g-hand" placeholder="e.g. Merged in PR #219" rows={3} />
            </Field>
          </div>
          <div className="mt-5 flex flex-col gap-4">
            <Field label="Update choice" className="[&>label]:sr-only">
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Update choice">
                <ChoiceCard
                  icon={<TrendingUp size={15} />}
                  tone="success"
                  title="Progress"
                  description="I worked on this and moved it forward."
                  selected={choice === "progress"}
                  onClick={() => setChoice("progress")}
                />
                <ChoiceCard
                  icon={<OctagonAlert size={15} />}
                  tone="danger"
                  title="Blocked"
                  description="I can’t move this without help."
                  selected={choice === "blocked"}
                  onClick={() => setChoice("blocked")}
                />
              </div>
            </Field>
            <Row>
              <Segmented
                ariaLabel="Waiting on"
                value={seg}
                onChange={setSeg}
                size="sm"
                options={[
                  { value: "client", label: "Client" },
                  { value: "admin", label: "Admin" },
                  { value: "team", label: "Team" },
                ]}
              />
            </Row>
            <Checkbox id="g-chk" checked={chk} onChange={setChk} label="Requires a daily update" description="The assignee can’t close their day without updating this task." />
            <Switch id="g-sw" checked={sw} onChange={setSw} label="Backend notes" />
          </div>
        </Section>

        {/* Cards and rows */}
        <Section title="Cards and rows" description="Cards group one topic, separated by borders not shadows.">
          <div className="flex flex-col gap-3">
            <Card>
              <CardHeader title="Your commitments" description="Promises you made to clients." action={<Button size="sm" variant="ghost">View all</Button>} />
              <div className="border-t border-line px-4 py-3">
                <MetaRow
                  items={[
                    { icon: <Flag size={12} />, text: "Relay Labs" },
                    { text: "Due Friday" },
                    { icon: <Info size={12} />, text: "Open" },
                  ]}
                />
              </div>
            </Card>
            <SnapshotStrip
              items={[
                { key: "due", label: "Due today", value: 4 },
                { key: "blocked", label: "Blocked", value: 2, tone: "danger", hint: "Waiting on client" },
                { key: "qa", label: "In QA", value: 3, tone: "info" },
                { key: "done", label: "Completed", value: 7, tone: "success" },
              ]}
            />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          </div>
        </Section>

        {/* Navigation */}
        <Section title="Navigation" description="Tabs filter one list. Counts update as work changes.">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: "needs", label: "Needs update", count: 3 },
              { value: "updated", label: "Updated", count: 1 },
              { value: "all", label: "All tasks", count: 5 },
            ]}
          />
        </Section>

        {/* Feedback */}
        <Section title="Feedback" description="Banners for things on the page. Toasts confirm what just happened.">
          <div className="flex flex-col gap-3">
            <Banner tone="warning" title="Monday, 19 October is still open" action={<Button size="sm" variant="secondary">Close Monday</Button>}>
              Close it so Monday’s updates are recorded against Monday.
            </Banner>
            <Banner tone="danger" title="Staging credentials expired">Mazar is blocked on Mythos QA since yesterday.</Banner>
            <Banner tone="info" title="AI drafts are never sent automatically">You review every draft before it’s saved or sent.</Banner>
            <Banner tone="success" title="Weekly plan published">7 tasks are now in your team’s Today.</Banner>
            <div className="flex max-w-[360px] flex-col gap-4">
              <Progress value={1} max={4} label="Updates done" />
              <Progress value={4} max={4} tone="success" label="All done" />
            </div>
            <EmptyState
              icon={<CheckCircle2 size={18} />}
              title="Every task has today’s update"
              description="You can close your day now. You can still edit updates afterwards."
              action={<Button variant="primary" icon={<Check size={16} />}>Close day</Button>}
            />
          </div>
        </Section>

        {/* Atoms */}
        <Section title="Atoms" description="Avatar, Kbd, Tooltip.">
          <Row>
            <Avatar name="Hassan Raza" />
            <Avatar name="Mazar Iqbal" size={36} />
            <Avatar name="Ayşe Demir" size={22} />
            <Kbd>⌘</Kbd>
            <Kbd>K</Kbd>
            <span className="group relative inline-flex">
              <Button variant="secondary" size="sm">Hover me</Button>
              <Tooltip side="bottom">Tooltip label</Tooltip>
            </span>
          </Row>
        </Section>

        {/* Overlays */}
        <Section title="Overlays" description="Sheets for forms with context, dialogs for confirmations. On mobile, sheets rise from the bottom.">
          <Row>
            <Button variant="secondary" onClick={() => setSheet(true)}>Open sheet</Button>
            <Button variant="secondary" onClick={() => setModal(true)}>Open modal</Button>
          </Row>
        </Section>

        {/* App shell */}
        <Section
          title="App shell"
          description="Sidebar at desktop width (236px) and tablet rail (64px). Below md the sidebar is a drawer behind the top bar hamburger."
        >
          <div className="flex flex-col gap-5">
            <Row>
              <Frame label="Desktop · lg and up" width="w-[236px]">
                <Sidebar
                  orgName="Northbeam Studio"
                  userName="Hassan Raza"
                  role="owner"
                  activeId="today"
                  badges={{ today: 3, inbox: 5 }}
                  checkedIn
                />
              </Frame>
              <Frame label="Tablet rail · md" width="w-[64px]">
                <Sidebar
                  orgName="Northbeam Studio"
                  userName="Hassan Raza"
                  role="owner"
                  activeId="today"
                  badges={{ today: 3, inbox: 5 }}
                  checkedIn
                  collapsed
                />
              </Frame>
              <Frame label="On break" width="w-[236px]">
                <Sidebar
                  orgName="Northbeam Studio"
                  userName="Hassan Raza"
                  role="team_lead"
                  activeId="overview"
                  badges={{}}
                  checkedIn
                  onBreak
                  breakMins={12}
                />
              </Frame>
              <Frame label="Signed out · developer" width="w-[236px]">
                <Sidebar
                  orgName="Northbeam Studio"
                  userName="Mazar Ali"
                  role="developer"
                  activeId="this-week"
                  badges={{ today: 1, inbox: 2 }}
                />
              </Frame>
            </Row>
            <div className="flex flex-col gap-1.5">
              <p className={T.label}>Topbar · desktop</p>
              <div className="overflow-hidden rounded-xl border border-line bg-canvas">
                <Topbar orgName="Northbeam Studio" pageTitle="Today" onMenu={() => {}} />
              </div>
            </div>
          </div>
        </Section>

        <PageHeader
          eyebrow="Example"
          title="PageHeader"
          description="Every page opens with a title and one sentence saying what it’s for."
          actions={<Button variant="primary">Publish week</Button>}
        />
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title="Close Tuesday, 20 October?"
        description="Closing records today’s updates as your end-of-day report."
        footer={
          <>
            <Button variant="ghost" onClick={() => setModal(false)}>Keep working</Button>
            <Button variant="primary" icon={<Check size={16} />} onClick={() => setModal(false)}>Close day</Button>
          </>
        }
      >
        <ul className="flex flex-col gap-2 rounded-lg bg-surface-2 px-3.5 py-3 text-[13.5px]">
          <li className="flex items-center gap-2"><CheckCircle2 size={15} className="text-success" />4 of 4 daily updates saved</li>
          <li className="flex items-center gap-2"><CircleMinus size={15} className="text-fg-faint" />0 optional tasks without an update</li>
        </ul>
      </Modal>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        eyebrow="Task update"
        title="Complete authentication module"
        description="Mythos redesign · assigned to you"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSheet(false)}>Cancel</Button>
            <Button variant="primary" onClick={() => setSheet(false)}>Save update</Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Field label="What did you do?" htmlFor="sheet-update">
            <Textarea id="sheet-update" rows={4} placeholder="e.g. Finished the OTP flow, opened PR #219" />
          </Field>
          <Banner tone="info" title="AI draft, you review">Drafts are never saved or sent automatically.</Banner>
        </div>
      </Sheet>
    </div>
  );
}
