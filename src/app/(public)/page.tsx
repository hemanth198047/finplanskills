import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/server/context";
import { Icon, type IconName } from "@/ui/icons";

const POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: "home", title: "One calm home screen", text: "See what came in, what went out, and what is coming up, in plain words." },
  { icon: "lock", title: "You decide who sees what", text: "Each account can be private, totals only, or shared. Connecting an account never shares it automatically." },
  { icon: "shield", title: "Honest about what it knows", text: "Every number says where it came from and how fresh it is. No guesses dressed up as facts." },
];

export default async function Landing() {
  if (await currentUser()) redirect("/dashboard");
  return (
    <>
      <section className="sunrise mt-2">
        <h1 className="max-w-xl text-4xl font-bold sm:text-6xl">Money, sorted out together.</h1>
        <p className="mt-4 max-w-lg text-lg text-white/90">
          A friendly home for your family&apos;s money. Track what comes in and goes out, plan for bills, and work towards goals, at your own pace and in your own way.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/signup" className="btn btn-primary">Create your household</Link>
          <Link href="/login" className="btn border-white/60 bg-transparent text-white hover:bg-white/10">Sign in</Link>
        </div>
      </section>
      <ul className="mt-8 grid gap-4 sm:grid-cols-3">
        {POINTS.map((p) => (
          <li key={p.title} className="card">
            <div className="mb-3 grid size-11 place-items-center rounded-full bg-lagoon-wash text-lagoon-deep"><Icon name={p.icon} /></div>
            <h2 className="text-xl font-bold">{p.title}</h2>
            <p className="mt-1 text-ink-soft">{p.text}</p>
          </li>
        ))}
      </ul>
      <p className="mt-8 max-w-prose text-ink-soft">
        Nothing is connected to your bank automatically yet. You can add accounts and transactions by hand today, and secure bank connections and statement import are being built next. We will always tell you what is live and what is not.
      </p>
    </>
  );
}
