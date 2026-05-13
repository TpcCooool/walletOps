export function parseCsv(value: string | undefined) {
  return (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function isEmailAllowedByConfig({
  email,
  allowedEmails,
  allowedDomains,
}: {
  email: string;
  allowedEmails: readonly string[];
  allowedDomains: readonly string[];
}) {
  const normalized = normalizeEmail(email);
  const normalizedEmails = allowedEmails.map(normalizeEmail);
  const normalizedDomains = allowedDomains.map(normalizeEmail);

  if (normalizedEmails.length === 0 && normalizedDomains.length === 0) {
    return true;
  }

  if (normalizedEmails.includes(normalized)) {
    return true;
  }

  const atIndex = normalized.lastIndexOf("@");
  if (atIndex === -1) {
    return false;
  }

  return normalizedDomains.includes(normalized.slice(atIndex + 1));
}
