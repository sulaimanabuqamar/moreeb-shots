import { put } from "@vercel/blob";
import { PHOTO_ID_RE, normalizeCode, type Boxes, type Part } from "@/lib/codes";
import { choicesFor, json, listAll, readJson } from "@/lib/store";

type Reveal = { face: boolean; plate: boolean };

// The code holder, on a photo they bought, taps their own face or plate to show it.
// Only the region the photographer marked as the driver's own (and only if the driver opted in) can be shown.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const code = normalizeCode(body?.code ?? "");
  const id = String(body?.id ?? "");
  const part = body?.part as Part;
  const on = body?.on === true;
  if (!code || !PHOTO_ID_RE.test(id) || (part !== "face" && part !== "plate")) return json({ error: "Bad request." }, 400);

  if (!(await listAll(`sold/${code}/${id}__`)).length) return json({ error: "Buy this photo first." }, 402);
  const choices = await choicesFor(code);
  if (!choices || !(part === "face" ? choices.showFace : choices.showPlate))
    return json({ error: "This code didn't choose to show that." }, 403);

  const files = await listAll(`img/${code}/${id}/`);
  const boxesFile = files.find((f) => f.pathname.endsWith("/boxes.json"));
  const boxes = boxesFile ? await readJson<Boxes>(boxesFile.pathname) : null;
  const rect = boxes?.own?.[part];
  if (!boxes || !rect || !files.some((f) => f.pathname.endsWith(`/own-${part}.jpg`)))
    return json({ error: `The photographer didn't mark your ${part} in this photo.` }, 404);

  if (on) {
    const x = Number(body?.x) * boxes.w;
    const y = Number(body?.y) * boxes.h;
    const inside = x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
    if (!inside)
      return json(
        {
          error:
            part === "face" ? "That isn't the face marked as yours. Tap your own face." : "That isn't your car's plate. Tap your plate.",
        },
        422,
      );
  }

  const path = `reveal/${code}/${id}.json`;
  const now = (await readJson<Reveal>(path)) ?? { face: false, plate: false };
  const next = { face: !!now.face, plate: !!now.plate, [part]: on };
  await put(path, JSON.stringify({ ...next, at: new Date().toISOString() }), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    ttlDays: 7,
  });
  return json({ ok: true, ...next });
}
