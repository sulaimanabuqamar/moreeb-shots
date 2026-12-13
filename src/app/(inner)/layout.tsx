import Link from "next/link";
import BackButton from "@/components/BackButton";

export default function InnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col px-6">
      <header className="flex h-16 items-center justify-between">
        <BackButton />
        <Link href="/" className="display text-[15px]">
          Moreeb Shots
        </Link>
      </header>
      <main className="flex-1 pt-3 pb-14">{children}</main>
      <footer className="flex justify-end gap-5 pb-8 text-sm text-stone">
        <Link href="/problem" className="link">
          Report a problem
        </Link>
        <Link href="/privacy" className="link">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
