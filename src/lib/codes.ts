// Shared between server and browser. No personal data lives here.
// Claim codes avoid look-alike characters (0/O, 1/I/L) so they are easy to read off a phone.
export const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const A = `[${ALPHABET}]`;

export const CODE_RE = new RegExp(`^MS-${A}{4}$`);
export const PID_RE = new RegExp(`^P-${A}{6}$`);
export const PHOTO_ID_RE = /^[a-z0-9]{10}$/;

// Blob pathnames. The store is PRIVATE: every image is served through our API.
//   codes/MS-XXXX.json                         consent record (code + timestamp only)
//   claims/MS-XXXX.json                        the visitor opened their code
//   img/MS-XXXX/<photoId>/P-XXXXXX/preview.jpg watermarked, faces blurred (TTL 1 day)
//   img/MS-XXXX/<photoId>/P-XXXXXX/full.jpg    faces blurred, no watermark (TTL 1 day)
//   uploads/MS-XXXX/<photoId>__P-XXXXXX.json   counter marker (no content)
//   sold/MS-XXXX/<photoId>__P-XXXXXX.json      demo sale (price only)
export const PHOTO_PATH_RE = new RegExp(
  `^img/(MS-${A}{4})/([a-z0-9]{10})/(P-${A}{6})/(preview|full)\\.jpg$`,
);
export const SOLD_RE = new RegExp(`^sold/(MS-${A}{4})/([a-z0-9]{10})__(P-${A}{6})\\.json$`);
export const UPLOAD_RE = new RegExp(`^uploads/(MS-${A}{4})/([a-z0-9]{10})__(P-${A}{6})\\.json$`);

export const PRICE_AED = 25; // DEMO price
export const PHOTOGRAPHER_SHARE = 0.8; // DEMO split
export const UNSOLD_TTL_MS = 24 * 60 * 60 * 1000;

function randomFrom(alphabet: string, n: number) {
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (x) => alphabet[x % alphabet.length]).join("");
}

export const newCode = () => `MS-${randomFrom(ALPHABET, 4)}`;
export const newPid = () => `P-${randomFrom(ALPHABET, 6)}`;
export const newPhotoId = () => randomFrom("abcdefghijklmnopqrstuvwxyz0123456789", 10);

/** "ms 7kq2", "7KQ2", "MS-7KQ2" -> "MS-7KQ2" (or "" if it cannot be a code). */
export function normalizeCode(input: string): string {
  let t = (input || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (t.startsWith("MS") && t.length === 6) t = t.slice(2);
  const code = `MS-${t}`;
  return CODE_RE.test(code) ? code : "";
}

export const photoPath = (code: string, id: string, pid: string, kind: "preview" | "full") =>
  `img/${code}/${id}/${pid}/${kind}.jpg`;
