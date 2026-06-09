import Link from "next/link";
import { signIn, googleEnabled } from "@/lib/auth";
import { getBrand, heroLogoSize } from "@/lib/club";
import { ClubLogo } from "@/components/ClubLogo";

// Depends on the `callbackUrl` query param → rendered per-request.
export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  const brand = await getBrand();
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-8 p-8">
      <div className="flex flex-col items-center gap-3 text-center">
        <ClubLogo src={brand.logoSrc} alt={`${brand.clubName} logo`} size={heroLogoSize(brand.logoSize)} />
        <h1 className="text-3xl font-bold text-navy">Sign in</h1>
        <p className="text-sm text-gray-600">
          {brand.clubName} is invite-only. Please use the email your club invited
          you with or contact the club manager.
        </p>
      </div>

      {error === "RateLimited" && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-center text-sm text-amber-800">
          Too many sign-in attempts. Please wait a few minutes and try again.
        </p>
      )}
      {error === "EmailFailed" && (
        <p className="rounded-md bg-red-50 px-3 py-2 text-center text-sm text-red-700">
          We couldn&apos;t send the sign-in email. The club&apos;s email isn&apos;t
          set up yet — contact your administrator.
        </p>
      )}

      {/* Magic link via Resend */}
      <form
        action={async (formData) => {
          "use server";
          const { rateLimit } = await import("@/lib/rate-limit");
          const email = String(formData.get("email") ?? "").trim().toLowerCase();
          // Cap magic-link requests per address (anti-abuse / inbox flooding).
          const { ok } = rateLimit(`signin:${email}`, 5, 15 * 60 * 1000);
          if (!ok) {
            const { redirect } = await import("next/navigation");
            redirect("/signin?error=RateLimited");
          }
          const { callbackUrl } = await searchParams;
          const { redirect } = await import("next/navigation");
          try {
            await signIn("resend", {
              email,
              redirectTo: callbackUrl ?? "/dashboard",
            });
          } catch (e) {
            // signIn throws NEXT_REDIRECT on success — let that through. A real
            // throw here means the email failed to send (e.g. Resend not set up).
            const digest =
              e && typeof e === "object" && "digest" in e ? String(e.digest) : "";
            if (digest.startsWith("NEXT_REDIRECT")) throw e;
            console.error("[signin] magic-link send failed:", e);
            redirect("/signin?error=EmailFailed");
          }
        }}
        className="flex flex-col gap-3"
      >
        <input
          type="email"
          name="email"
          required
          placeholder="you@example.com"
          className="rounded-md border border-gray-300 px-3 py-2"
        />
        <button
          type="submit"
          className="rounded-md bg-royal px-4 py-2 font-medium text-white hover:bg-royal-dark"
        >
          Email me a magic link
        </button>
      </form>

      {googleEnabled && (
        <>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <hr className="flex-1 border-gray-200" />
            OR
            <hr className="flex-1 border-gray-200" />
          </div>

          {/* Google */}
          <form
            action={async () => {
              "use server";
              const { callbackUrl } = await searchParams;
              await signIn("google", { redirectTo: callbackUrl ?? "/dashboard" });
            }}
          >
            <button
              type="submit"
              className="w-full rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-900"
            >
              Continue with Google
            </button>
          </form>
        </>
      )}

      <p className="text-center text-xs text-gray-400">
        <Link href="/terms" className="hover:underline">Terms</Link>
        {" · "}
        <Link href="/privacy" className="hover:underline">Privacy</Link>
      </p>
    </main>
  );
}
