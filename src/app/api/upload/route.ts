import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { PHOTO_PATH_RE } from "@/lib/codes";
import { exists, json } from "@/lib/store";

// Issues a short-lived token so the photographer's phone uploads straight to the private store.
// Only already-blurred JPEGs, only to a claim code with consent on record, only by a registered photographer code.
// Every photo expires automatically after 1 day (ttlDays) unless it is bought.
export async function POST(request: Request) {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const m = pathname.match(PHOTO_PATH_RE);
        if (!m) throw new Error("Bad upload path.");
        let pid = "";
        try {
          pid = JSON.parse(clientPayload ?? "{}").pid ?? "";
        } catch {}
        if (pid !== m[3] || !(await exists(`photographers/${pid}.json`)))
          throw new Error("Unknown photographer code.");
        if (!(await exists(`codes/${m[1]}.json`))) throw new Error("No consent on record for this claim code.");
        return {
          allowedContentTypes: ["image/jpeg"],
          maximumSizeInBytes: 8 * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: false,
          ttlDays: 1,
        };
      },
    });
    return Response.json(result);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
}
