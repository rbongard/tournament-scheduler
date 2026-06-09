import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Text,
} from "@react-email/components";
import { brand } from "@/lib/brand";

export function SignInEmail({
  url,
  clubName = brand.clubName,
  logoUrl,
  emoji = "",
}: {
  url: string;
  clubName?: string;
  logoUrl?: string;
  emoji?: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>Your sign-in link for {clubName}</Preview>
      <Body style={{ fontFamily: "system-ui, sans-serif", background: "#f7f8fc" }}>
        <Container style={{ padding: "24px", background: "#fff", borderRadius: 8 }}>
          {logoUrl && (
            <Img
              src={logoUrl}
              alt={clubName}
              height={48}
              style={{ height: 48, width: "auto", marginBottom: 12 }}
            />
          )}
          <Heading style={{ color: brand.colors.navy }}>
            {emoji ? `${emoji} ` : ""}Sign in to {clubName}
          </Heading>
          <Text>
            Someone (hopefully you) requested a sign-in link for {clubName} using
            this email address. Click the button below to sign in — there&apos;s no
            password to remember.
          </Text>
          <Button
            href={url}
            style={{
              background: brand.colors.royal,
              color: "#fff",
              padding: "10px 18px",
              borderRadius: 6,
              textDecoration: "none",
              display: "inline-block",
              marginTop: 8,
            }}
          >
            Sign in
          </Button>
          <Text style={{ color: "#555", fontSize: 13, marginTop: 16 }}>
            Or paste this link into your browser:
            <br />
            <Link href={url} style={{ color: brand.colors.royal, wordBreak: "break-all" }}>
              {url}
            </Link>
          </Text>

          <Hr style={{ borderColor: "#eee", marginTop: 20 }} />
          <Text style={{ color: "#888", fontSize: 12 }}>
            You&apos;re receiving this because someone entered this address to sign
            in to {clubName}. The link can be used once and expires shortly. If it
            wasn&apos;t you, you can safely ignore this email — no one can sign in
            without the link. Questions? Reply to this email or contact your club
            administrator.
          </Text>
          <Text style={{ color: "#aaa", fontSize: 12, marginTop: 8 }}>
            — {clubName}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/** Plain-text version for the multipart/alternative part (better deliverability
 *  than HTML-only, and a fallback for clients that don't render HTML). */
export function signInText(url: string, clubName: string): string {
  return [
    `Sign in to ${clubName}`,
    ``,
    `Someone (hopefully you) requested a sign-in link for ${clubName} using this email address.`,
    `Open this link to sign in — no password needed:`,
    url,
    ``,
    `The link can be used once and expires shortly. If it wasn't you, you can`,
    `safely ignore this email — no one can sign in without the link.`,
    ``,
    `— ${clubName}`,
  ].join("\n");
}
