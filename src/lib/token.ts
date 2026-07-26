/**
 * Read an @theme custom property at runtime, for APIs that take colors as JS
 * values instead of classes (xterm's theme option). Falls back if the property
 * is missing so a renamed token degrades to a readable terminal, not a blank one.
 */
export function token(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}
