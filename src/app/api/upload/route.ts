import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { UNSORTED_RE, UPLOAD_FILE_RE } from "@/lib/codes";
import { mayUpload } from "@/lib/jobs";
import { choicesFor, exists, json } from "@/lib/store";

// Issues a short-lived token so the photographer's phone uploads straight to the private store.
// Only for a booking with consent on record, only from a signed-up photographer, and only from the one who accepted it.
// own-face / own-plate (unblurred) are accepted ONLY if the driver ticked that choice.
// Every file expires automatically (ttlDays) unless the photo is bought.
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const d = pathname.match(UNSORTED_RE);
        if (d) {
          // A drone shot with no driver's code yet: sorted by plate by the erase job, deleted if no plate matches.
          let dpid = "";
          try {
            dpid = JSON.parse(clientPayload ?? "{}").pid ?? "";
          } catch {}
          if (dpid !== d[1] || !(await exists(`photographers/${dpid}.json`))) throw new Error("Sign up first.");
          return {
            allowedContentTypes: ["image/jpeg"],
            maximumSizeInBytes: 8 * 1024 * 1024,
            addRandomSuffix: false,
            allowOverwrite: false,
            ttlDays: 3,
          };
        }
        const m = pathname.match(UPLOAD_FILE_RE);
        if (!m) throw new Error("Bad upload path.");
        const [, code, , pathPid, file] = m;
        let pid = "";
        try {
          pid = JSON.parse(clientPayload ?? "{}").pid ?? "";
        } catch {}
        if (pid !== pathPid || !(await exists(`photographers/${pid}.json`)))
          throw new Error("Sign up first.");
        const choices = await choicesFor(code);
        if (!choices) throw new Error("This driver hasn't agreed to photos, or cancelled.");
        if (!(await mayUpload(code, pid))) throw new Error("Another photographer has this job.");
        if (file === "own-face.jpg" && !choices.showFace) throw new Error("The driver did not choose to show their face.");
        if (file === "own-plate.jpg" && !choices.showPlate) throw new Error("The driver did not choose to show their plate.");
        if (file === "boxes.json" && !choices.showFace && !choices.showPlate) throw new Error("Not needed.");
        return {
          allowedContentTypes: file.endsWith(".json") ? ["application/json"] : ["image/jpeg"],
          maximumSizeInBytes: 8 * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: false,
          ttlDays: 3, // waits for the erase job; the job resets it to 2 days once the photo is ready
        };
      },
    });
    return Response.json(result);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
}
