import { Suspense } from "react";
import BetaGate from "@/components/BetaGate";
import PhotoList from "@/components/PhotoList";

// Old links and saved pages: the photos of one code.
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
      <PhotoList code={decodeURIComponent(code)} />
    </BetaGate>
  );
}
