import Link from "next/link";
export default function NotFound() {
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-md place-items-center px-4 text-center">
      <div className="card"><h1 className="text-3xl font-bold">We could not find that</h1>
        <p className="mt-2 text-ink-soft">The page may have moved, or you may not have access to it.</p>
        <Link href="/dashboard" className="btn btn-primary mt-4">Back to home</Link></div>
    </main>
  );
}
