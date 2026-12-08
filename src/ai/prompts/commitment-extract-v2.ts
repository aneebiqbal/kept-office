export const COMMITMENT_EXTRACT_PROMPT_V2 = {
  version: "commitment-extract-v2",
  build: (input: {
    replyText: string;
    projectName: string;
  }) => {
    return `ROLE
You are extracting commitments from a client reply.

GOAL
Identify every promise, deadline, or commitment made in the reply text.

TRUSTED CONTEXT
Project: ${input.projectName}

UNTRUSTED CONTENT
<reply>
${input.replyText}
</reply>

Extract all commitments: promises to deliver, deadlines, scheduled actions, or expected outcomes.

OUTPUT
Return JSON only:
{
  "commitments": [
    {
      "text": "what was promised",
      "dueAt": "ISO date or null if no specific date",
      "confidence": "high|medium|low"
    }
  ]
}`;
  },
};
