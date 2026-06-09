import Link from "next/link";
import { peekEmailChange } from "@/lib/email-change";
import { confirmEmailChangeAction } from "./actions";

function Shell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6">
      <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-navy">{title}</h1>
        <div className="mt-3 flex flex-col gap-3 text-sm text-gray-700">{children}</div>
      </div>
    </main>
  );
}

export default async function ConfirmEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; done?: string; error?: string }>;
}) {
  const sp = await searchParams;

  if (sp.done) {
    return (
      <Shell title="Email updated ✅">
        <p>
          Your sign-in email is now <strong>{sp.done}</strong>. Use it next time
          you sign in.
        </p>
        <Link href="/signin" className="font-medium text-royal hover:underline">
          Go to sign in →
        </Link>
      </Shell>
    );
  }
  if (sp.error) {
    return (
      <Shell title="Couldn't confirm">
        <p>{sp.error}</p>
        <Link href="/profile" className="font-medium text-royal hover:underline">
          Back to profile
        </Link>
      </Shell>
    );
  }

  const token = sp.token;
  const pending = token ? await peekEmailChange(token) : null;
  if (!token || !pending) {
    return (
      <Shell title="Link invalid or expired">
        <p>
          This confirmation link is invalid, already used, or expired. Request the
          change again from your profile.
        </p>
        <Link href="/profile" className="font-medium text-royal hover:underline">
          Back to profile
        </Link>
      </Shell>
    );
  }

  return (
    <Shell title="Confirm your new email">
      <p>
        Confirm changing your sign-in email to{" "}
        <strong>{pending.newEmail}</strong>.
      </p>
      <form action={confirmEmailChangeAction}>
        <input type="hidden" name="token" value={token} />
        <button
          type="submit"
          className="rounded-md bg-royal px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          Confirm change
        </button>
      </form>
    </Shell>
  );
}
