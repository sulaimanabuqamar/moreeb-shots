"use client";
import Image from "next/image";
import Link from "next/link";
import { useT } from "@/lib/i18n";
import LanguagePicker from "@/components/LanguagePicker";
import AppearancePicker from "@/components/AppearancePicker";

// The first screen: one photo, one sentence, two ways in. Everything else is small text at the bottom.
export default function Home() {
  const t = useT();
  return (
    <main className="mx-auto flex min-h-svh max-w-[640px] flex-col">
      <div className="relative h-[51.6svh] min-h-60 w-full bg-sand">
        <Image
          src="/img/liwa-4x4.jpg"
          alt={t("A white 4x4 throwing up sand on a dune in the Liwa desert")}
          fill
          priority
          sizes="(min-width: 640px) 640px, 100vw"
          className="object-cover object-[42%_50%]"
        />
      </div>
      <section className="flex flex-1 flex-col px-[22px] pt-6 pb-[max(14px,env(safe-area-inset-bottom))]">
        <h1 className="t-hero">{t("Tal Moreeb, Liwa")}</h1>
        <p className="mt-2.5 text-[18.5px] leading-6 text-stone">{t("Your climb, shot by a local photographer.")}</p>
        <div className="mt-7 grid gap-3">
          <Link href="/driver" className="ios-btn">
            {t("I'm a driver")}
          </Link>
          <Link href="/photographer" className="btn-outline">
            {t("I'm a photographer")}
          </Link>
        </div>
        <nav className="mt-auto pt-6">
          <div className="flex items-center justify-between gap-3">
            <Link href="/demo" className="home-link">
              {t("How it works")}
            </Link>
            <Link href="/privacy" className="home-link">
              {t("Privacy")}
            </Link>
            <Link href="/problem" className="home-link">
              {t("Report a problem")}
            </Link>
          </div>
          <div className="flex items-center justify-between gap-3">
            <AppearancePicker />
            <LanguagePicker />
          </div>
        </nav>
      </section>
    </main>
  );
}
