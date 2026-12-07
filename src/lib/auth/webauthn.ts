import { randomBytes } from 'node:crypto';

// Lightweight in-memory WebAuthn challenge store for single-owner personal PWA
const pendingChallenges = new Map<string, { challenge: string; expiresAt: number }>();

export function issueWebAuthnChallenge(key = 'owner'): string {
  const challenge = randomBytes(32).toString('base64url');
  pendingChallenges.set(key, {
    challenge,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
  return challenge;
}

export function consumeWebAuthnChallenge(key = 'owner'): string | null {
  const entry = pendingChallenges.get(key);
  pendingChallenges.delete(key);
  if (!entry || entry.expiresAt < Date.now()) return null;
  return entry.challenge;
}
