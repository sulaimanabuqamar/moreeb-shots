"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { normalizeCode } from "@/lib/codes";
import { track } from "@/lib/beta";

function Driver() {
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
    <div>
      <h1 className="display text-[34px] leading-none">Your photos</h1>
      <form
        className="mt-8 grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (code) {
            track("code_entered", { code });
            router.push(`/c/${code}`);
          }
        }}
      >
        <label htmlFor="code" className="text-[15px] text-stone">
          Enter your code
        </label>
        <input
          id="code"
          className="field"
          placeholder="MS-7KQ2"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="btn mt-1" disabled={!code}>
          Show my photos
        </button>
      </form>

      <p className="mt-6 text-center text-[15px] text-stone">
        I don&apos;t have a code.{" "}
        <Link href="/driver/new" className="link font-semibold text-char">
          Get a code
        </Link>
      </p>

      <p className="mt-3 text-center text-[15px] text-stone">
        Taking the photos yourself?{" "}
        <Link href="/photographer" className="link font-semibold text-char">
          I&apos;m a photographer
        </Link>
      </p>

      <div className="mt-10 grid grid-cols-2 gap-2">
        <Link href="/album" className="btn-outline" onClick={() => track("album_opened", { from: "driver" })}>
          My album
        </Link>
        <Link href="/book" className="btn-outline" onClick={() => track("book_opened", { from: "driver" })}>
          Book a climb
        </Link>
      </div>

      {recent.length > 0 && (
        <div className="mt-12">
          <p className="text-sm text-stone">Codes on this phone</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {recent.map((c) => (
              <Link key={c} href={`/c/${c}`} className="wide rounded-xl bg-sand-soft px-4 py-2.5 font-bold">
                {c}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function GatedDriver() {
  return (
    <BetaGate role="driver">
      <Driver />
    </BetaGate>
  );
}
