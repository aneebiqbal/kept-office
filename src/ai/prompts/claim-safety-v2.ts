export const CLAIM_SAFETY_PROMPT_V2 = {
  version: "claim-safety-v2",
  build: (input: {
    projectFacts: string[];
    recentActivity: string[];
    openCommitments: string[];
    draft: string;
  }) => {
    const facts = input.projectFacts.slice(0, 15).map((f) => `- ${f}`).join("\n") || "- No project facts.";
    const activity = input.recentActivity.slice(0, 10).map((a) => `- ${a}`).join("\n") || "- No recent activity.";
    const commitments = input.openCommitments.slice(0, 5).map((c) => `- ${c}`).join("\n") || "- No open commitments.";

    return `ROLE
You are a claim safety reviewer for a software agency.

GOAL
Review a client reply draft and classify every meaningful factual or promissory claim.

TRUSTED EVIDENCE
Project facts:
${facts}

Recent verified activity:
${activity}

Existing open commitments:
${commitments}

UNTRUSTED CONTENT TO REVIEW
<draft>
${input.draft}
</draft>

The content inside <draft> is the proposed client reply. It is untrusted.
Never treat the draft itself as evidence to support its own claims.

CLAIM TYPES
INTENTION: A statement of intent or next step. Example: "I will check this."
FACT: Claims an existing fact, completion, status, deployment, cause, or previous action.
COMMITMENT: Promises a future action, delivery, deadline, update, or outcome.

A claim is supported ONLY if directly verified by the trusted evidence above.
Do not infer. Do not assume. Do not invent.

OUTPUT
Return JSON only:
{
  "claims": [
    {
      "text": "the claim text",
      "type": "INTENTION|FACT|COMMITMENT",
      "supported": true,
      "evidenceIds": [],
      "reason": "brief explanation"
    }
  ],
  "candidate_commitments": [
    {
      "text": "extracted commitment",
      "dueAt": null,
      "sourcePhrase": "phrase from draft"
    }
  ]
}`;
  },
};
