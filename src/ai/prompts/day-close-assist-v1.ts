export const DAY_CLOSE_ASSIST_PROMPT = {
  version: "day-close-assist-v1",
  build: (input: {
    responsibilityTitle: string;
    lastCheckpointNote: string | null;
    githubEvents: string[];
    communicationProfile: Record<string, unknown>;
  }) => {
    const events = input.githubEvents.length > 0
      ? input.githubEvents.map((e) => `- ${e}`).join("\n")
      : "- No GitHub activity detected.";

    const profile = Object.entries(input.communicationProfile)
      .map(([k, v]) => `- ${k}: ${v}`)
      .join("\n");

    return `Based only on the provided GitHub activity since the last checkpoint, suggest one short status line for this responsibility.

Do not exaggerate.
Do not infer work that is not represented here.
Do not add congratulations or commentary.
Use simple developer language.

Responsibility:
${input.responsibilityTitle}

Last checkpoint:
${input.lastCheckpointNote ?? "No previous checkpoint."}

GitHub activity:
${events}

Communication profile:
${profile || "- Default: direct, simple, professional."}

If no relevant GitHub activity exists, return exactly: "No GitHub activity detected since last update."

Return one line only.`;
  },
};
