export interface DeveloperVoiceProfile {
  usesFirstPerson: boolean;
  typicalGreeting: string;
  typicalClosing: string;
  bannedPhrases: string[];
  averageLength: "short" | "medium" | "long";
  tone: "direct" | "friendly" | "concise" | "technical";
  technicalDepth: "low" | "balanced" | "high";
  editPatterns: {
    deletedPhrases: string[];
    addedPhrases: string[];
    totalEdits: number;
    unchangedCount: number;
    lightEditCount: number;
    heavyEditCount: number;
    discardedCount: number;
  };
}

export function getDefaultVoiceProfile(): DeveloperVoiceProfile {
  return {
    usesFirstPerson: true,
    typicalGreeting: "",
    typicalClosing: "",
    bannedPhrases: [],
    averageLength: "short",
    tone: "direct",
    technicalDepth: "balanced",
    editPatterns: {
      deletedPhrases: [],
      addedPhrases: [],
      totalEdits: 0,
      unchangedCount: 0,
      lightEditCount: 0,
      heavyEditCount: 0,
      discardedCount: 0,
    },
  };
}

export function analyzeEdit(original: string, edited: string): {
  isUnchanged: boolean;
  isLightEdit: boolean;
  isHeavyEdit: boolean;
  deletedPhrases: string[];
  addedPhrases: string[];
} {
  if (original === edited) {
    return { isUnchanged: true, isLightEdit: false, isHeavyEdit: false, deletedPhrases: [], addedPhrases: [] };
  }

  const originalWords = original.toLowerCase().split(/\s+/);
  const editedWords = edited.toLowerCase().split(/\s+/);

  const deleted = originalWords.filter((w) => !editedWords.includes(w));
  const added = editedWords.filter((w) => !originalWords.includes(w));

  const changeRatio = (deleted.length + added.length) / Math.max(originalWords.length, 1);

  return {
    isUnchanged: false,
    isLightEdit: changeRatio < 0.15,
    isHeavyEdit: changeRatio >= 0.15,
    deletedPhrases: deleted.slice(0, 5),
    addedPhrases: added.slice(0, 5),
  };
}
