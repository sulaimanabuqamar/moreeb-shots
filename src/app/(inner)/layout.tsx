import Link from "next/link";

export default function InnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col px-6">
      <header className="flex h-16 items-center">
        <Link href="/" className="display text-[17px]">
          Moreeb Shots
        </Link>
      </header>
      <main className="flex-1 pt-4 pb-14">{children}</main>
      <footer className="flex justify-between pb-8 text-sm text-stone">
        <span>Student demo. No real payments.</span>
        <Link href="/privacy" className="link">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
