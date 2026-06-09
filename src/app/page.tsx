import Link from "next/link";
import { auth } from "@/lib/auth";
import { getBrand, heroLogoSize } from "@/lib/club";
import { clubFont } from "@/lib/fonts";
import { ClubLogo } from "@/components/ClubLogo";

export default async function Home() {
  const session = await auth();
  const brand = await getBrand();

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-8 p-8">
      <div className="flex items-center gap-4">
        <ClubLogo src={brand.logoSrc} alt={`${brand.clubName} logo`} size={heroLogoSize(brand.logoSize)} />
        <div>
          <p
            className="text-sm font-semibold tracking-wide text-royal uppercase"
            style={{ fontFamily: clubFont(brand.clubNameFont).stack }}
          >
            {brand.clubName}
            {brand.location ? ` · ${brand.location}` : ""}
          </p>
          <h1 className="text-4xl font-bold text-navy">Tournament Scheduler</h1>
        </div>
      </div>

      <p className="text-lg text-gray-600">
        Schedule, run, and score tournaments for {brand.clubName}.
      </p>

      {session?.user ? (
        <div className="flex flex-col gap-3">
          <p className="text-ink">
            Signed in as <strong>{session.user.email}</strong>
          </p>
          <Link
            href="/dashboard"
            className="w-fit rounded-md bg-royal px-4 py-2 font-medium text-white hover:bg-royal-dark"
          >
            Go to dashboard →
          </Link>
        </div>
      ) : (
        <Link
          href="/signin"
          className="w-fit rounded-md bg-royal px-4 py-2 font-medium text-white hover:bg-royal-dark"
        >
          Sign in
        </Link>
      )}
    </main>
  );
}
