import { Logo } from "../(app)/layout";
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6"><Logo /></header>
      <main id="main" className="mx-auto max-w-5xl px-4 pb-16 sm:px-6">{children}</main>
      <footer className="mx-auto max-w-5xl px-4 pb-10 text-sm text-ink-soft sm:px-6">
        Hearth is a planning and tracking tool. It is not a licensed financial adviser and does not give financial advice.
      </footer>
    </div>
  );
}
