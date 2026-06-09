import Link from "next/link";
import { env } from "@/lib/env";
import { getDevMagicLink } from "@/lib/dev-magic-link";

export const dynamic = "force-dynamic";

export default function VerifyPage() {
  const isDev = env.NODE_ENV === "development";
  const dev = isDev ? getDevMagicLink() : undefined;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-bold text-navy">📬 Check your email</h1>
      <p className="text-gray-600">
        We sent you a magic link. Click it to finish signing in.
      </p>

      {isDev && (
        <div className="mt-2 rounded-lg border-2 border-dashed border-gold bg-white p-4 text-left">
          <p className="text-xs font-semibold uppercase tracking-wide text-gold-dark">
            Dev mode — email sending is off
          </p>
          {dev ? (
            <>
              <p className="mt-2 text-sm text-gray-600">
                Magic link for <strong>{dev.identifier}</strong>:
              </p>
              <Link
                href={dev.url}
                className="mt-2 inline-block w-full rounded-md bg-royal px-4 py-2 text-center font-medium text-white hover:bg-royal-dark"
              >
                Click here to sign in →
              </Link>
              <p className="mt-3 break-all font-mono text-[11px] text-gray-400">
                {dev.url}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-gray-500">
              No link captured yet — submit the sign-in form, then this page will
              show it. (Also printed in the dev server terminal.)
            </p>
          )}
        </div>
      )}
    </main>
  );
}
