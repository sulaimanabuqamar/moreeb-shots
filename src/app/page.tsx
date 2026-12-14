import Image from "next/image";
import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-svh flex-col md:grid md:grid-cols-2">
      <div className="relative h-[56svh] min-h-80 w-full bg-sand md:h-svh">
        <Image
          src="/img/liwa-4x4.jpg"
          alt="A white 4x4 throwing up sand on a dune in the Liwa desert"
          fill
          priority
          sizes="(min-width: 768px) 50vw, 100vw"
          className="object-cover object-[42%_50%]"
        />
      </div>
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col px-6 pt-9 pb-7 md:justify-center">
        <h1 className="display text-[44px] leading-[0.98] md:text-[56px]">Tal Moreeb, Liwa</h1>
        <p className="mt-3 text-lg leading-snug text-stone">Your climb, shot by a local photographer.</p>
        <div className="mt-9 grid gap-3">
          <Link href="/driver" className="btn">
            I&apos;m a driver
          </Link>
          <Link href="/photographer" className="btn-outline">
            I&apos;m a photographer
          </Link>
        </div>
        <p className="mt-5 text-[15px] leading-snug text-stone">
          Testing on your own? Tap I&apos;m a driver to get a code, then Take the photos myself to switch to the photographer side.
        </p>
        <Link href="/demo" className="link mt-4 self-center text-[15px] text-stone">
          See how it works
        </Link>
        <footer className="mt-auto flex justify-between pt-12 text-sm text-stone md:mt-16">
          <span>Moreeb Shots</span>
          <span className="flex gap-5">
            <Link href="/problem" className="link">
              Report a problem
            </Link>
            <Link href="/privacy" className="link">
              Privacy
            </Link>
          </span>
        </footer>
      </section>
    </main>
  );
}
