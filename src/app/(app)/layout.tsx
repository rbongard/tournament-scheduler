import Link from "next/link";
import { signOut } from "@/lib/auth";
import { requireUser } from "@/lib/guards";
import { getBrand } from "@/lib/club";
import { clubFont } from "@/lib/fonts";
import { ClubLogo } from "@/components/ClubLogo";
import { NavLinks, type NavItem } from "@/components/NavLinks";
import { UserMenu } from "@/components/UserMenu";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const brand = await getBrand();
  const isHost = user.roles.includes("HOST") || user.roles.includes("ADMIN");
  const isAdmin = user.roles.includes("ADMIN");

  // Profile + Settings now live in the user dropdown (top-right).
  const items: NavItem[] = [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/tournaments", label: "Tournaments" },
    { href: "/stats", label: "Stats" },
    ...(isHost ? [{ href: "/groups", label: "Groups" }] : []),
    ...(isAdmin ? [{ href: "/templates", label: "Templates" }] : []),
    ...(isAdmin ? [{ href: "/members", label: "Members" }] : []),
  ];

  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3">
          <Link href="/dashboard" className="flex items-center gap-2">
            <ClubLogo src={brand.logoSrc} alt={brand.clubName} size={brand.logoSize} />
            <span
              className="hidden font-semibold text-navy sm:inline"
              style={{ fontFamily: clubFont(brand.clubNameFont).stack }}
            >
              {brand.clubName}
            </span>
          </Link>

          <NavLinks items={items} />

          <UserMenu
            name={user.name ?? ""}
            email={user.email ?? ""}
            isAdmin={isAdmin}
            signOutAction={async () => {
              "use server";
              await signOut({ redirectTo: "/" });
            }}
          />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-8">{children}</main>
    </div>
  );
}
