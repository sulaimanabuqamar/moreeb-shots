// Shared between server and browser. No personal data lives here.
// Claim codes avoid look-alike characters (0/O, 1/I/L) so they are easy to read off a phone.
export const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const A = `[${ALPHABET}]`;

export const CODE_RE = new RegExp(`^MS-${A}{4}$`);
export const PID_RE = new RegExp(`^P-${A}{6}$`);
export const PHOTO_ID_RE = /^[a-z0-9]{10}$/;

// Blob pathnames. The store is PRIVATE: every image is served through our API.
//   codes/MS-XXXX.json                         consent record (code + timestamp only)
//   unsorted/P-XXXXXX/<photoId>/full.jpg        drone shot waiting to be sorted by plate (TTL 3 days)
//   plates/MS-XXXX.json                        the driver's plate, only to recognise their car (TTL 3 days)
//   claims/MS-XXXX.json                        the visitor opened their code
//   img/MS-XXXX/<photoId>/P-XXXXXX/preview.jpg watermarked (TTL 3 days, then 2 days once ready)
//   img/MS-XXXX/<photoId>/P-XXXXXX/full.jpg    no watermark, other cars erased by the erase job
//   img/MS-XXXX/<photoId>/P-XXXXXX/ready.json  erase job done: shown to the driver for 24 h
//   img/MS-XXXX/<photoId>/P-XXXXXX/held.json   customer's car not recognised: shown as it was taken
//   img/MS-XXXX/<photoId>/P-XXXXXX/own-face.jpg   ONLY if the driver opted in: the driver's own face, unblurred
//   img/MS-XXXX/<photoId>/P-XXXXXX/own-plate.jpg  ONLY if the driver opted in: this car's plate, unblurred
//   img/MS-XXXX/<photoId>/P-XXXXXX/boxes.json     where those two crops sit in full.jpg
//   reveal/MS-XXXX/<photoId>.json              what the buyer chose to show (face / plate)
//   photographers/P-XXXXXX.json                photographer code + timestamp
//   uploads/MS-XXXX/<photoId>__P-XXXXXX.json   counter marker (no content)
//   sold/MS-XXXX/<photoId>__P-XXXXXX.json      demo sale (price only)
// Written by the erase job (worker/): ready = other cars erased, held = customer's car not recognised.
export const MARK_RE = new RegExp(`^img/(MS-${A}{4})/([a-z0-9]{10})/(P-${A}{6})/(ready|held)\\.json$`);
// Drone shots uploaded without a driver's code. The erase job files each one under the code whose plate it shows,
// and deletes it if no plate matches.
export const UNSORTED_RE = new RegExp(`^unsorted/(P-${A}{6})/([a-z0-9]{10})/full\\.jpg$`);
export const PHOTO_PATH_RE = new RegExp(
  `^img/(MS-${A}{4})/([a-z0-9]{10})/(P-${A}{6})/(preview|full)\\.jpg$`,
);
// Any file a photographer may upload for one photo.
export const UPLOAD_FILE_RE = new RegExp(
  `^img/(MS-${A}{4})/([a-z0-9]{10})/(P-${A}{6})/(preview\\.jpg|full\\.jpg|own-face\\.jpg|own-plate\\.jpg|boxes\\.json)$`,
);
export type Part = "face" | "plate";
export type Rect = { x: number; y: number; w: number; h: number };
export type Boxes = { w: number; h: number; own: Partial<Record<Part, Rect>> };
export type Choices = { showFace: boolean; showPlate: boolean };

export const SOLD_RE = new RegExp(`^sold/(MS-${A}{4})/([a-z0-9]{10})__(P-${A}{6})\\.json$`);
export const UPLOAD_RE = new RegExp(`^uploads/(MS-${A}{4})/([a-z0-9]{10})__(P-${A}{6})\\.json$`);

export const PRICE_AED = 25; // DEMO price
export const PHOTOGRAPHER_SHARE = 0.8; // DEMO split
export const UNSOLD_TTL_MS = 24 * 60 * 60 * 1000;
// Upload to photo in the gallery: measured 35 s for one photo on the live site (14 Dec); 2 minutes covers a batch
// of photos and the short handover between watchers.
export const PROCESSING_MINUTES = 2;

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
export const filePath = (code: string, id: string, pid: string, file: string) => `img/${code}/${id}/${pid}/${file}`;
