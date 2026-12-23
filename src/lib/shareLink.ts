// Browser only. Make (or reuse) the share link for a bought photo and hand it to the phone's share sheet.
import { track, uid } from "./beta";
import { DEFAULT_SPOT, spotOf } from "./spots";

export async function shareLink(code: string, id: string, hidePlate = true): Promise<string> {
  const r = await fetch("/api/share", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ uid: uid(), code, id, hidePlate }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.url) throw new Error(j.error || "Couldn't make the link. Please try again.");
  if (navigator.share) {
    try {
      await navigator.share({ url: j.url, title: spotOf(j.spot).id === DEFAULT_SPOT ? "My climb at Tal Moreeb" : `My car ${spotOf(j.spot).where}` });
      track("share_link_shared", { code, photo: id, how: "share sheet", hidePlate: !!j.hidePlate });
      return "";
    } catch {
      track("share_link_cancelled", { code, photo: id });
      return "";
    }
  }
  await navigator.clipboard?.writeText(j.url).catch(() => {});
  track("share_link_shared", { code, photo: id, how: "copied", hidePlate: !!j.hidePlate });
  return "Link copied.";
}
