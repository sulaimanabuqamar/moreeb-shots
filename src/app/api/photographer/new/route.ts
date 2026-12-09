import { newPid } from "@/lib/codes";
import { json, putOnce } from "@/lib/store";

// A photographer code is an anonymous ID. We store the code and a timestamp. No names.
export async function POST() {
  for (let i = 0; i < 6; i++) {
    const pid = newPid();
    const ok = await putOnce(`photographers/${pid}.json`, { createdAt: new Date().toISOString() }).catch(
      () => false,
    );
    if (ok) return json({ pid });
  }
  return json({ error: "Could not create a code. Please try again." }, 500);
}
