import type { Metadata } from "next";
import { Suspense } from "react";
import Shared from "./Shared";
import { DEFAULT_SPOT, spotOf } from "@/lib/spots";
import { spotOfShare } from "@/lib/workSpots";

// A shared photo: the climb and a button to book your own. No code, plate or name anywhere on the page.
const SITE = "https://moreeb-shots.abuqamar.dev";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const t = /^[a-z0-9]{14}$/.test(token) ? token : "";
  const spot = t ? await spotOfShare(t).catch(() => DEFAULT_SPOT) : DEFAULT_SPOT;
  const title = spot === DEFAULT_SPOT ? "A climb at Tal Moreeb" : `A car ${spotOf(spot).where}`;
  return {
    title,
    description: "Shot by a young local photographer with Moreeb Shots. Book your own climb.",
    openGraph: t ? { title, images: [`${SITE}/api/shared?t=${t}`] } : undefined,
  };
}

export default function Page({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense fallback={null}>
      <WithToken params={params} />
    </Suspense>
  );
}

async function WithToken({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = /^[a-z0-9]{14}$/.test(token) ? token : "";
  return <Shared token={t} spot={t ? await spotOfShare(t).catch(() => DEFAULT_SPOT) : DEFAULT_SPOT} />;
}
