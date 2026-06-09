import Link from "next/link";
import { signIn } from "@/lib/auth";
import { getBrand, heroLogoSize } from "@/lib/club";
import { getValidInvitation } from "@/lib/invitations";
import { Button } from "@/components/ui/primitives";
import { ClubLogo } from "@/components/ClubLogo";

export const dynamic = "force-dynamic";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invite = await getValidInvitation(token);
  const brand = await getBrand();

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-8 text-center">
      <ClubLogo
        src={brand.logoSrc}
        alt={brand.clubName}
        size={heroLogoSize(brand.logoSize)}
        className="mx-auto"
      />

      {invite ? (
        <>
          <div>
            <h1 className="text-2xl font-bold text-navy">
              Welcome to {brand.clubName}
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              You&apos;re invited as <strong>{invite.email}</strong>. Sign in to
              finish setting up your account.
            </p>
          </div>
          <form
            action={async () => {
              "use server";
              await signIn("resend", {
                email: invite.email,
                redirectTo: "/profile",
              });
            }}
          >
            <Button type="submit" className="w-full">
              Accept &amp; sign in
            </Button>
          </form>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-bold text-navy">Invitation not valid</h1>
          <p className="text-sm text-gray-600">
            This invitation has expired or already been used. Ask your club admin
            for a new one.
          </p>
          <Link href="/" className="text-sm text-royal hover:underline">
            ← Home
          </Link>
        </>
      )}
    </main>
  );
}
