import type { Metadata } from "next";
import { PageHeader } from "@/ui/bits";
import { requireCtx } from "@/server/context";

export const metadata: Metadata = { title: "Privacy and trust" };

export default async function Privacy() {
  await requireCtx();
  const Q = ({ q, children }: { q: string; children: React.ReactNode }) => (
    <section className="card"><h2 className="mb-1 text-xl font-bold">{q}</h2><div className="space-y-2 text-ink-soft">{children}</div></section>
  );
  return (
    <>
      <PageHeader title="Privacy and trust" subtitle="What we store, who can see it, and what is and is not connected, in plain words." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Q q="What do we store?">
          <p>Your name and email, a scrambled version of your password, and what you enter: accounts, balances, transactions, categories and notes. Bills are visible to the household or only to you, as you choose. Budget and forecast figures are worked out from the accounts you are allowed to see, so two members can see different numbers. Goals and loans are visible to the household or only to you, as you choose. Comments can be read only by people who can see the item they are on, and the history of important actions records that a comment was added but never what it said. Monthly review notes are shared with the whole household. Dismissed ideas are stored only as a short key. Alert thresholds and net-worth snapshots are stored per person, and net-worth snapshots hold only two totals. If the server has email switched on and you opt in, we use your account address for reminder emails only after you confirm from a link. By default they give only a count, they have a stop link, and turning them off deletes the setting. You can download a copy of what you can see, or delete your account or the whole household, from Your data. Deleting removes everything linked to it, leaving only a note that a deletion happened. Loan figures are only what you type in. We never contact your lender. The emergency-fund estimate uses only spending from accounts you can see in detail. The calendar file you can download contains bill names and amounts but no account names. If you set up a connection, its access key is stored encrypted on the server and is never sent to your browser. Only the person who set it up can see or manage it, and stopping it erases the key straight away. If you import a statement (CSV, Excel or PDF), the file is read once and not kept. Only the transactions you tick are saved, and a temporary copy of the rows is deleted when you save or cancel, or after 24 hours. AI help is off until an adult in the household turns it on, and only works if whoever runs the server added a provider key. When it is on, the question you type is sent to that provider to pick a report. If you ask for a written summary, the report’s headline figures and any category, account or person names in its tables are sent too, but never your sign-in details, email, account numbers or bank descriptions, and never anything you cannot already see. A provider key you add is stored encrypted, shown back only by its last four characters, and erased when you remove it or delete the household. The AI does no arithmetic, and a summary that quotes a number the report does not contain is discarded. We keep a short history of important actions, such as sign-ins and sharing changes, without any amounts or account details in it.</p>
        </Q>
        <Q q="What is kept on this device?">
          <p>A cookie that keeps you signed in, and a small cookie that remembers your language. If you use Quick add, your browser also keeps the names of the accounts and categories you can add to, so the form works offline, and any entries you have not saved yet. The account and category names are removed when you sign out. Waiting entries stay, are labelled with who made them, and only save into that person&apos;s sign-in. You can discard any of them on the Quick add page. A service worker keeps the Quick add page and an offline notice so they open without a connection. It never stores your balances, transactions or other signed-in pages.</p>
        </Q>
        <Q q="Who can see my accounts?">
          <p>Only you, unless you change an account&apos;s sharing. There are four choices: only me, totals only, selected people, or the whole household. The checks run on our server every time, not just in what the screen shows.</p>
          <p>Being the household owner does not let anyone see someone else&apos;s private account.</p>
        </Q>
        <Q q="Is anything connected to my bank?">
          <p><strong>Not yet.</strong> Today every balance and transaction is entered by you, and the app labels them that way. Secure bank connections will use official, consent-based providers. You will always sign in on your bank&apos;s or the provider&apos;s own page, and we will never ask for your online banking password, PIN, card security code or one-time password.</p>
          <p>When connections arrive, each one will show what it reads, for how long, and a clear way to disconnect and delete.</p>
        </Q>
        <Q q="Do you sell or advertise with my data?">
          <p>No. Your data is not sold, and it is not used to show you financial product ads.</p>
        </Q>
        <Q q="How accurate are the numbers?">
          <p>They are only as complete as what has been recorded. Cash you did not write down will be missing, and a balance you entered last month may be out of date. Each screen says how recently a balance was confirmed, and totals leave out moves between your own accounts.</p>
        </Q>
        <Q q="Is this financial advice?">
          <p>No. This is a planning and tracking tool. It is not a licensed financial adviser, and anything it suggests is optional, based only on the data you gave it. For big decisions, talk to a qualified professional.</p>
        </Q>
      </div>
      <p className="mt-5 text-sm text-ink-soft">You can download your data, delete individual accounts, or delete your whole account or household from Your data. You can restore a backup into an empty household from Your data.</p>
    </>
  );
}
