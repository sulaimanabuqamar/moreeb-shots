"use client";
import { useT } from "@/lib/i18n";

/** Translated text inside a server component (privacy page, QR sign). */
export default function Tx({ s }: { s: string }) {
  const t = useT();
  return <>{t(s)}</>;
}
