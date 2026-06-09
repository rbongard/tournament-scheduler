import NextAuth from "next-auth";
import { PrismaAdapter } from "@auth/prisma-adapter";
import Google from "next-auth/providers/google";
import Resend from "next-auth/providers/resend";
import { Resend as ResendClient } from "resend";
import type { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { getEmailBrand } from "@/lib/club";
import { SignInEmail, signInText } from "@/lib/email/templates/SignInEmail";
import { setDevMagicLink } from "@/lib/dev-magic-link";
import { applyInvitationOnCreate } from "@/lib/invitations";

/** Google OAuth is offered only when its credentials are configured. */
export const googleEnabled = Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);

/**
 * Auth.js (NextAuth v5) configuration.
 *  - Passwordless magic link (via Resend) + Google (when configured).
 *  - Invite-only: sign-in is allowed only for known members or addresses with a
 *    valid pending invitation (DESIGN.md §2, §13 Phase 0).
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "database" },
  pages: {
    signIn: "/signin",
    verifyRequest: "/signin/verify",
    error: "/signin/error",
  },
  providers: [
    // Only enable Google when it's actually configured, so the button isn't
    // offered (and can't error) on deployments without OAuth keys.
    ...(googleEnabled ? [Google] : []),
    Resend({
      // Fall back to the transactional key so a single Resend key drives both
      // magic-link delivery and app email.
      apiKey: env.AUTH_RESEND_KEY || env.RESEND_API_KEY,
      from: env.EMAIL_FROM,
      async sendVerificationRequest({ identifier, url, provider }) {
        // Dev: skip email (Resend domain not verified yet) and surface the link
        // on screen + in the terminal so login works locally.
        if (env.NODE_ENV === "development") {
          setDevMagicLink({ url, identifier, at: Date.now() });
          console.log(
            `\n🔗 [dev] Magic link for ${identifier}:\n   ${url}\n   (also shown at /signin/verify)\n`,
          );
          return;
        }
        // Production: send a branded, multipart (HTML + text) email via Resend.
        const { clubName, logoUrl, emoji } = await getEmailBrand();
        const client = new ResendClient(provider.apiKey as string);
        const { error } = await client.emails.send({
          from: provider.from as string,
          to: identifier,
          subject: `Sign in to ${clubName}`,
          react: SignInEmail({ url, clubName, logoUrl, emoji }),
          text: signInText(url, clubName),
        });
        if (error) throw new Error(`Magic-link email failed: ${error.message}`);
      },
    }),
  ],
  events: {
    /** Apply the pending invitation (name/roles, activate) on first sign-in. */
    async createUser({ user }) {
      if (user.email) await applyInvitationOnCreate(user.email);
    },
  },
  callbacks: {
    /** Invite-only gate (+ claim a pre-seeded account on first sign-in). */
    async signIn({ user }) {
      const email = user.email?.toLowerCase();
      if (!email) return false;

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        // Disabled, or pre-seeded but not yet invited → no access.
        if (existing.status === "DISABLED" || existing.status === "PROVISIONAL") {
          return false;
        }
        // Claiming a pre-seeded/invited account: the adapter won't fire
        // createUser (the row already exists), so activate it here and accept any
        // pending invitation. Idempotent — skipped once ACTIVE.
        if (existing.status === "INVITED") {
          await prisma.user.update({
            where: { id: existing.id },
            data: { status: "ACTIVE" },
          });
          await prisma.invitation.updateMany({
            where: { email, status: "PENDING" },
            data: { status: "ACCEPTED", acceptedAt: new Date() },
          });
        }
        return true;
      }

      const invite = await prisma.invitation.findFirst({
        where: { email, status: "PENDING", expiresAt: { gt: new Date() } },
      });
      // No account and no valid invitation → reject (redirects to error page).
      return Boolean(invite);
    },

    /** Expose roles + id on the session. */
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
        session.user.roles = (user as { roles?: Role[] }).roles ?? ["MEMBER"];
      }
      return session;
    },
  },
});
