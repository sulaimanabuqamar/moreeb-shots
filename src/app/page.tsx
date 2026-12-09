import Link from "next/link";

export default function Home() {
  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-b from-[#f9d9a7] via-[#e9a35c] to-[#8a4521] p-6 text-white shadow">
        <p className="text-xs font-bold tracking-[0.25em] uppercase opacity-80">Tal Moreeb · Liwa</p>
        <h1 className="mt-2 text-3xl leading-tight font-black">Your climb, shot by a local photographer.</h1>
        <p className="mt-3 text-sm opacity-90">
          Young Al Dhafra photographers shoot cars on the dunes. Drivers opt in first, get a claim code,
          and later find, buy and share their photos. Most of every sale goes to the photographer.
        </p>
      </section>

      <div className="space-y-3">
        <Link href="/optin" className="btn">
          I&apos;m driving · get my claim code
        </Link>
        <Link href="/find" className="btn-light">
          Find my photos
        </Link>
        <Link href="/shoot" className="btn-light">
          I&apos;m a photographer
        </Link>
      </div>

      <section className="card space-y-3 text-sm">
        <h2 className="font-bold text-dusk">How it protects people</h2>
        <ul className="list-disc space-y-1 pl-5 text-ink/80">
          <li>Consent comes first: no code, no photos.</li>
          <li>Cars only. Every face is blurred on the photographer&apos;s phone before upload.</li>
          <li>Number plates are never stored or searched. Photos are found by claim code only.</li>
          <li>No names. The consent record is the code and a time.</li>
          <li>Photos nobody buys are deleted after 24 hours.</li>
        </ul>
        <Link href="/privacy" className="text-dune-dark underline">
          Read exactly what we store
        </Link>
      </section>
    </div>
  );
}
