import { Suspense } from "react";
import Gallery from "./Gallery";

export default function Page({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={null}>
      <WithCode params={params} />
    </Suspense>
  );
}

async function WithCode({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <Gallery code={decodeURIComponent(code)} />;
}
