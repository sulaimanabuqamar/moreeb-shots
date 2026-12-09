"use client";
import { usePathname, useRouter } from "next/navigation";

// Where "Back" goes when there is no earlier page in this tab (e.g. opened from a QR code or a link).
function parentOf(path: string) {
  if (path.startsWith("/driver/new")) return "/driver";
  if (path.startsWith("/photographer/new")) return "/photographer";
  if (path.startsWith("/c/")) return "/driver";
  if (path.startsWith("/ledger")) return "/photographer";
  return "/";
}

export default function BackButton() {
  const router = useRouter();
  const path = usePathname();
  return (
    <button
      type="button"
      onClick={() => {
        const sameSite = document.referrer && new URL(document.referrer).origin === window.location.origin;
        if (sameSite && window.history.length > 1) router.back();
        else router.push(parentOf(path));
      }}
      className="-ml-2 flex h-11 items-center gap-1 rounded-xl pr-3 pl-1 text-[16px] font-semibold text-char active:bg-sand-soft"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      Back
    </button>
  );
}
