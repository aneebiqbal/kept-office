export const COMMITMENT_EXTRACT_STRICT = {
  version: "commitment-extract-strict-v1",
  build: (input: {
    replyText: string;
    projectName: string;
  }) => {
    return `You are analyzing a client reply to detect REAL commitments.

A commitment is a CONCRETE promise of future action with specific timing or outcome.

VALID commitments:
- "I'll send the build tomorrow."
- "I'll have this ready Friday."
- "I'll deploy this tonight."
- "I'll update you by end of day."

NOT commitments:
- "If any additional permissions are required, I'll specify them." (conditional)
- "I won't send keys in Slack." (security practice, not a deliverable)
- "Developer access should be sufficient." (statement of fact)
- "I can check that." (general intention, no promise)
- "I'll let you know if anything comes up." (vague, conditional)
- "Please don't send keys in Slack." (instruction to client)
- "If more permissions are needed, tell us." (conditional)

CORE RULE: If removing the current reply would still cause this to be detected as a commitment, it is NOT a commitment.

Maximum: 0-2 commitments. Prefer ZERO over weak guesses.

REPLY TO ANALYZE:
<reply>
${input.replyText}
</reply>

Return JSON only:
{
  "commitments": [
    {
      "text": "exact commitment text",
      "dueAt": "ISO date or null",
      "confidence": "high|medium|low"
    }
  ]
}

If no real commitments exist, return: {"commitments": []}`;
  },
};
