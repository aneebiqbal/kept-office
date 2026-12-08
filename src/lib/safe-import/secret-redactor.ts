const SECRET_PATTERNS = [
  { regex: /(api[_-]?key|apikey|secret[_-]?key|access[_-]?key|auth[_-]?token|bearer)\s*[:=]\s*["']?[a-zA-Z0-9_\-]{20,}["']?/gi, replacement: "[REDACTED_API_KEY]" },
  { regex: /(password|passwd|pwd)\s*[:=]\s*["']?[^\s"']{8,}["']?/gi, replacement: "[REDACTED_PASSWORD]" },
  { regex: /(aws[_-]?access[_-]?key[_-]?id|aws[_-]?secret[_-]?access[_-]?key)\s*[:=]\s*["']?[A-Z0-9]{20,}["']?/gi, replacement: "[REDACTED_AWS_KEY]" },
  { regex: /(private[_-]?key|rsa[_-]?private[_-]?key)\s*[:=]\s*["']?-----BEGIN[^"]*-----END[^"]*-----["']?/gi, replacement: "[REDACTED_PRIVATE_KEY]" },
  { regex: /(github[_-]?token|ghp_[a-zA-Z0-9]{36}|github[_-]?pat)\s*[:=]?\s*["']?[a-zA-Z0-9_]{20,}["']?/gi, replacement: "[REDACTED_GITHUB_TOKEN]" },
  { regex: /(slack[_-]?token|xox[bprs]-[a-zA-Z0-9\-]+)\s*[:=]?\s*["']?[a-zA-Z0-9\-]{20,}["']?/gi, replacement: "[REDACTED_SLACK_TOKEN]" },
  { regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, replacement: "[REDACTED_EMAIL]" },
];

export function redactSecrets(text: string): string {
  let result = text;
  for (const pattern of SECRET_PATTERNS) {
    result = result.replace(pattern.regex, pattern.replacement);
  }
  return result;
}
