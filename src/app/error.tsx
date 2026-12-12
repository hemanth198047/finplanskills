"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto grid min-h-dvh max-w-md place-items-center px-4 text-center">
      <div className="card"><h1 className="text-3xl font-bold">Something went wrong</h1>
        <p className="mt-2 text-ink-soft">Nothing was lost. Try again, and if it keeps happening, reload the page.</p>
        <button onClick={reset} className="btn btn-primary mt-4">Try again</button></div>
    </main>
  );
}
