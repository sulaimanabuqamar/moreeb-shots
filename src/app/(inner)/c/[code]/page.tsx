import { Suspense } from "react";
import BetaGate from "@/components/BetaGate";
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
  return (
    <BetaGate role="driver">
      <Gallery code={decodeURIComponent(code)} />
    </BetaGate>
  );
}
