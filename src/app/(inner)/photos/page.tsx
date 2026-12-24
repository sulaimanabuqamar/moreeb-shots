"use client";
import BetaGate from "@/components/BetaGate";
import PhotoList from "@/components/PhotoList";
import { Fresh } from "@/components/ios";

export default function Photos() {
  return (
    <BetaGate role="driver">
      <Fresh>
        <PhotoList />
      </Fresh>
    </BetaGate>
  );
}
