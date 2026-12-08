export const CLAIM_SAFETY_PROMPT = {
  version: "claim-safety-v1",
  build: (input: {
    projectFacts: string[];
    recentEvents: string[];
    openCommitments: string[];
    draft: string;
  }) => {
    const facts = input.projectFacts.length > 0
      ? input.projectFacts.slice(0, 15).map((f) => `- ${f}`).join("\n")
      : "- No project facts available.";

    const events = input.recentEvents.length > 0
      ? input.recentEvents.slice(0, 10).map((e) => `- ${e}`).join("\n")
      : "- No recent events.";

    const commitments = input.openCommitments.length > 0
      ? input.openCommitments.map((c) => `- ${c}`).join("\n")
      : "- No open commitments.";

    return `Review this client reply using ONLY the provided evidence.

Classify each meaningful factual or promissory claim as:

INFORMATIONAL
An intention or next step.
Example: "I'll check this."

VERIFIABLE
Claims an existing fact, completion, status, deployment, cause, or previous action.
It is safe only if directly supported by provided evidence.

COMMITMENT
Promises a future action, delivery, deadline, update, or outcome.
Commitments always require human confirmation.

Also identify candidate commitments that would be created if this message is sent.

Do not infer evidence.
Do not infer dates.
Do not invent project state.
Do not treat this AI draft as evidence.

PROJECT FACTS:
${facts}

RECENT EVENTS:
${events}

OPEN COMMITMENTS:
${commitments}

DRAFT:
${input.draft}

Return JSON only:
{
  "flags": [
    {
      "claim": "",
      "class": "informational|verifiable|commitment",
      "evidence_found": true,
      "evidence_refs": []
    }
  ],
  "candidate_commitments": [
    {
      "text": "",
      "due_at": null,
      "source_phrase": ""
    }
  ]
}`;
  },
};
