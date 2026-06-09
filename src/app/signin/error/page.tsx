import Link from "next/link";

export default function SignInErrorPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-bold">🚫 Unable to sign in</h1>
      <p className="text-gray-600 dark:text-gray-400">
        This is an invite-only club. Your email may not have a valid invitation,
        or your account is disabled. Contact your club admin.
      </p>
      <Link href="/signin" className="text-royal hover:underline">
        ← Try again
      </Link>
    </main>
  );
}
