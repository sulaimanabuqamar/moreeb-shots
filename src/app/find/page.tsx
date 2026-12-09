"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { normalizeCode } from "@/lib/codes";

export default function Find() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [recent, setRecent] = useState<string[]>([]);
  const code = normalizeCode(value);

  useEffect(() => {
    try {
      setRecent(JSON.parse(localStorage.getItem("ms_codes") || "[]"));
    } catch {}
  }, []);

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-black text-dusk">Find my photos</h1>
      <p className="text-sm text-ink/70">Enter the claim code you got before your climb.</p>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (code) router.push(`/c/${code}`);
        }}
      >
        <input
          className="input"
          placeholder="MS-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="btn" disabled={!code}>
          Show my photos
        </button>
      </form>
      {recent.length > 0 && (
        <div className="card text-sm">
          <p className="mb-2 font-semibold">Codes on this phone</p>
          <div className="flex flex-wrap gap-2">
            {recent.map((c) => (
              <button
                key={c}
                onClick={() => router.push(`/c/${c}`)}
                className="rounded-xl bg-sand px-3 py-2 font-mono font-bold text-dusk"
              >
                {c}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
