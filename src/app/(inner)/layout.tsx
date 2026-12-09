import Link from "next/link";
import { Suspense } from "react";
import BackButton from "@/components/BackButton";

export default function InnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col px-6">
      <header className="flex h-16 items-center justify-between">
        <Suspense
          fallback={
            <Link href="/" className="-ml-2 flex h-11 items-center pr-3 pl-1 text-[16px] font-semibold">
              Back
            </Link>
          }
        >
          <BackButton />
        </Suspense>
        <Link href="/" className="display text-[15px]">
          Moreeb Shots
        </Link>
      </header>
      <main className="flex-1 pt-3 pb-14">{children}</main>
      <footer className="flex justify-end pb-8 text-sm text-stone">
        <Link href="/privacy" className="link">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
