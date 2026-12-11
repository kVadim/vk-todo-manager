import type { Profile as GithubProfile } from 'passport-github2';
import type { Profile as GoogleProfile } from 'passport-google-oauth20';
import type { ProviderProfile } from '../../users/users.service.js';

// Профиль Google из OpenID Connect userinfo (spec 6): sub, name, email,
// picture. passport-google-oauth20 уже разложил их по полям профиля.
export function fromGoogleProfile(profile: GoogleProfile): ProviderProfile {
  const email = profile.emails?.[0]?.value ?? null;

  return {
    provider: 'google',
    providerUserId: profile.id,
    email,
    displayName: profile.displayName || email || 'Google user',
    avatarUrl: profile.photos?.[0]?.value ?? null,
  };
}

// Адрес из GET /user/emails. Стратегия GitHub создана с allRawEmails: true,
// поэтому в profile.emails весь список с флагами primary и verified.
interface GithubEmail {
  value: string;
  primary?: boolean;
  verified?: boolean;
}

// Профиль GitHub (spec 6): id строкой, name или login, avatar_url и
// основной подтверждённый email, если он есть.
export function fromGithubProfile(profile: GithubProfile): ProviderProfile {
  const emails = (profile.emails ?? []) as GithubEmail[];
  const email =
    emails.find((item) => item.primary && item.verified)?.value ?? null;

  return {
    provider: 'github',
    providerUserId: profile.id,
    email,
    displayName: profile.displayName || profile.username || 'GitHub user',
    avatarUrl: profile.photos?.[0]?.value ?? null,
  };
}
