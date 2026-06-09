/**
 * Dev-only store for the most recently generated magic link. In development we
 * skip sending email and surface the link in the browser + terminal instead
 * (see auth.ts `sendVerificationRequest`). Never used in production.
 *
 * Stored on globalThis so it survives module reloads within the single dev
 * server process.
 */
export interface DevMagicLink {
  url: string;
  identifier: string;
  at: number;
}

const g = globalThis as unknown as { __devMagicLink?: DevMagicLink };

export function setDevMagicLink(link: DevMagicLink) {
  g.__devMagicLink = link;
}

export function getDevMagicLink(): DevMagicLink | undefined {
  return g.__devMagicLink;
}
