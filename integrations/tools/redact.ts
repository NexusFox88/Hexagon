/** Redact credential echoes before results are wrapped, persisted or returned. */
export function redactJsonCredentials<T>(value: T, credentials: string[]): T {
  const parts = [...new Set(credentials.filter(Boolean).flatMap(part => [part, encodeURIComponent(part)]))]
    .sort((a, b) => b.length - a.length);
  const redact = (text: string) => parts.reduce((result, part) => result.replaceAll(part, '[REDACTED]'), text);
  const visit = (item: any): any => {
    if (typeof item === 'string') return redact(item);
    if (Array.isArray(item)) return item.map(visit);
    if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([key, child]) => [redact(key), visit(child)]));
    return item;
  };
  return visit(value);
}
