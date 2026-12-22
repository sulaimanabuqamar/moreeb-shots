import type { Metadata } from "next";
import { Suspense } from "react";
import Shared from "./Shared";

// A shared photo: the climb and a button to book your own. No code, plate or name anywhere on the page.
const SITE = "https://moreeb-shots.abuqamar.dev";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params;
  const t = /^[a-z0-9]{14}$/.test(token) ? token : "";
  return {
    title: "A climb at Tal Moreeb",
    description: "Shot by a young local photographer with Moreeb Shots. Book your own climb.",
    openGraph: t ? { title: "A climb at Tal Moreeb", images: [`${SITE}/api/shared?t=${t}`] } : undefined,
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
  return <Shared token={/^[a-z0-9]{14}$/.test(token) ? token : ""} />;
}
