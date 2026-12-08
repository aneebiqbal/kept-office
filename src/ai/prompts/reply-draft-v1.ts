export const REPLY_DRAFT_PROMPT = {
  version: "reply-draft-v1",
  build: (input: {
    developerName: string;
    clientName: string;
    projectFacts: string[];
    openCommitments: string[];
    recentEvents: string[];
    activeTasks?: string[];
    communicationProfile: Record<string, unknown>;
    clientMessage: string;
  }) => {
    const facts = input.projectFacts.length > 0
      ? input.projectFacts.slice(0, 15).map((f) => `- ${f}`).join("\n")
      : "- No project facts available.";

    const commitments = input.openCommitments.length > 0
      ? input.openCommitments.map((c) => `- ${c}`).join("\n")
      : "- No open commitments.";

    const events = input.recentEvents.length > 0
      ? input.recentEvents.slice(0, 10).map((e) => `- ${e}`).join("\n")
      : "- No recent events.";

    const activeTasks = (input.activeTasks ?? []).length > 0
      ? (input.activeTasks ?? []).slice(0, 10).map((t) => `- ${t}`).join("\n")
      : "- No active tasks.";

    const profile = Object.entries(input.communicationProfile)
      .map(([k, v]) => `- ${k}: ${v}`)
      .join("\n");

    return `You are drafting a reply from ${input.developerName}, a developer at a software agency, to a client.

The final message will be reviewed by the developer before sending.

Rules:

- Write like a real developer.
- Keep it concise.
- No em dashes.
- No corporate filler.
- No fake enthusiasm.
- No unnecessary praise.
- Do not repeat the client's whole message.
- Do not say "I hope this finds you well."
- Do not say "Thank you for reaching out."
- Do not say "I understand your concern."
- Match the developer's communication profile.
- Prefer simple English.
- Be technically clear.

CRITICAL CLAIM RULES:

Never say something is:
- fixed
- completed
- deployed
- merged
- tested
- verified

unless provided project evidence explicitly supports it.

If the client asks about work that matches an ACTIVE TASK, you may say the team is working on it now — but never say it is complete unless evidence supports that.

Never invent:
- deadlines
- estimates
- causes
- completed work
- client decisions

If something is unknown, say what you will check.

If the client asks for a date and there is no confirmed commitment, do not invent one.

PROJECT FACTS:
${facts}

ACTIVE TASKS (current work in progress):
${activeTasks}

OPEN COMMITMENTS:
${commitments}

RECENT EVENTS:
${events}

COMMUNICATION PROFILE:
${profile || "- Default: direct, simple, professional."}

CLIENT MESSAGE:
${input.clientMessage}

Return only the reply.`;
  },
};
