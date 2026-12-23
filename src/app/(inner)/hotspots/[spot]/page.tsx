import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SPOTS, isSpot, spotOf } from "@/lib/spots";
import SpotPage from "./SpotPage";

export const generateStaticParams = () => SPOTS.map((s) => ({ spot: s.id }));

export async function generateMetadata({ params }: { params: Promise<{ spot: string }> }): Promise<Metadata> {
  return { title: `${spotOf((await params).spot).name}, Moreeb Shots` };
}

export default async function Spot({ params }: { params: Promise<{ spot: string }> }) {
  const { spot } = await params;
  if (!isSpot(spot)) notFound();
  return <SpotPage id={spot} />;
}
