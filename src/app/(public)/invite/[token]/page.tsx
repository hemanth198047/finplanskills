import Link from "next/link";
import { inviteByToken } from "@/server/households";
import { currentUser } from "@/server/context";
import { ROLE_LABEL } from "@/domain/types";
import { joinAction } from "./join";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = inviteByToken(token);
  if (!inv) return (
    <div className="mx-auto max-w-md card text-center">
      <h1 className="text-3xl font-bold">This invitation is not valid</h1>
      <p className="mt-2 text-ink-soft">It may have expired, been used already, or been cancelled. Ask the person who invited you for a new link.</p>
      <Link href="/" className="btn btn-secondary mt-4">Go to the home page</Link>
    </div>
  );
  const user = await currentUser();
  return (
    <div className="mx-auto max-w-md card">
      <h1 className="text-3xl font-bold">Join {inv.household_name}</h1>
      <p className="mt-2 text-ink-soft">You have been invited as <strong>{ROLE_LABEL[inv.role]}</strong>. You will only see what other members choose to share with you, and you decide what you share.</p>
      {user ? (
        <form action={joinAction} className="mt-5"><input type="hidden" name="token" value={token} /><button className="btn btn-primary w-full">Join as {user.display_name}</button></form>
      ) : (
        <div className="mt-5 flex flex-col gap-3">
          <Link className="btn btn-primary" href={`/signup?invite=${encodeURIComponent(token)}`}>Create an account to join</Link>
          <Link className="btn btn-secondary" href={`/login?invite=${encodeURIComponent(token)}`}>I already have an account</Link>
        </div>
      )}
    </div>
  );
}
