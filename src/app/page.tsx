import Image from "next/image";
import Link from "next/link";

// The first screen: one photo, one sentence, two ways in.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-svh max-w-[640px] flex-col bg-cell">
      <div className="relative h-[52svh] min-h-72 w-full bg-sand">
        <Image
          src="/img/liwa-4x4.jpg"
          alt="A white 4x4 throwing up sand on a dune in the Liwa desert"
          fill
          priority
          sizes="(min-width: 640px) 640px, 100vw"
          className="object-cover object-[42%_50%]"
        />
      </div>
      <section className="flex flex-1 flex-col px-5 pt-7 pb-[max(20px,env(safe-area-inset-bottom))]">
        <h1 className="t-large">Tal Moreeb, Liwa</h1>
        <p className="t-body mt-2 text-stone">Your climb, shot by a local photographer.</p>
        <div className="mt-8 grid gap-1">
          <Link href="/driver" className="ios-btn">
            I&apos;m a driver
          </Link>
          <Link href="/photographer" className="ios-plain block">
            I&apos;m a photographer
          </Link>
        </div>
        <p className="t-foot mt-4 text-center text-stone">
          Testing on your own? Tap I&apos;m a driver to get a code, then use test mode to take the photos yourself.
        </p>
        <div className="mt-auto flex items-center justify-center gap-6 pt-8">
          <Link href="/demo" className="ios-plain small">
            See how it works
          </Link>
          <Link href="/privacy" className="ios-plain small">
            Privacy
          </Link>
          <Link href="/problem" className="ios-plain small">
            Report a problem
          </Link>
        </div>
      </section>
    </main>
  );
}
