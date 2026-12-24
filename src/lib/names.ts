// Drivers see a photographer's first name only. It comes from the name they signed up with.
const JOINED = /^(abd|abdul|abdel|abdal|abdu|abu|bu|umm|um|al|el|bin|ibn|عبد|أبو|ابو|بو|أم|ام)$/iu; // "Abdul Rahman" and "أبو خالد" are one name

export function firstName(full: unknown): string {
  const words = String(full ?? "")
    .replace(/[^\p{L}\p{M} .'-]/gu, " ")
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w));
  if (!words.length) return "Your photographer";
  const n = words.length > 1 && JOINED.test(words[0]) ? `${words[0]} ${words[1]}` : words[0];
  return (n[0].toUpperCase() + n.slice(1)).slice(0, 24);
}
