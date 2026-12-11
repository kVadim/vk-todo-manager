import type { Profile as GithubProfile } from 'passport-github2';
import type { Profile as GoogleProfile } from 'passport-google-oauth20';
import { fromGithubProfile, fromGoogleProfile } from './oauth-profile.js';

// Профили в том виде, в каком их собирают passport-стратегии.
function googleProfile(overrides: Partial<GoogleProfile> = {}): GoogleProfile {
  return {
    provider: 'google',
    id: 'sub-1',
    displayName: 'Grace Hopper',
    emails: [{ value: 'grace@example.com', verified: true }],
    photos: [{ value: 'https://example.com/g.png' }],
    ...overrides,
  } as GoogleProfile;
}

function githubProfile(overrides: Record<string, unknown> = {}): GithubProfile {
  return {
    provider: 'github',
    id: '42',
    username: 'octo',
    displayName: 'Octo Cat',
    emails: [{ value: 'octo@example.com', primary: true, verified: true }],
    photos: [{ value: 'https://example.com/o.png' }],
    ...overrides,
  } as unknown as GithubProfile;
}

describe('fromGoogleProfile', () => {
  it('maps sub, name, email and picture', () => {
    expect(fromGoogleProfile(googleProfile())).toEqual({
      provider: 'google',
      providerUserId: 'sub-1',
      email: 'grace@example.com',
      displayName: 'Grace Hopper',
      avatarUrl: 'https://example.com/g.png',
    });
  });

  it('uses the email as displayName when the name is empty', () => {
    const result = fromGoogleProfile(googleProfile({ displayName: '' }));

    expect(result.displayName).toBe('grace@example.com');
  });

  it('uses "Google user" when there is no name and no email', () => {
    const result = fromGoogleProfile(
      googleProfile({ displayName: '', emails: undefined }),
    );

    expect(result.displayName).toBe('Google user');
    expect(result.email).toBeNull();
  });

  it('returns a null avatar when there is no picture', () => {
    expect(
      fromGoogleProfile(googleProfile({ photos: undefined })).avatarUrl,
    ).toBeNull();
  });
});

describe('fromGithubProfile', () => {
  it('maps id as a string, name, primary verified email and avatar', () => {
    expect(fromGithubProfile(githubProfile())).toEqual({
      provider: 'github',
      providerUserId: '42',
      email: 'octo@example.com',
      displayName: 'Octo Cat',
      avatarUrl: 'https://example.com/o.png',
    });
  });

  it('picks the address that is both primary and verified', () => {
    const result = fromGithubProfile(
      githubProfile({
        emails: [
          {
            value: 'primary-unverified@example.com',
            primary: true,
            verified: false,
          },
          {
            value: 'verified-secondary@example.com',
            primary: false,
            verified: true,
          },
          { value: 'right@example.com', primary: true, verified: true },
        ],
      }),
    );

    expect(result.email).toBe('right@example.com');
  });

  it('returns a null email when no address is primary and verified', () => {
    const result = fromGithubProfile(
      githubProfile({
        emails: [
          { value: 'a@example.com', primary: true, verified: false },
          { value: 'b@example.com', primary: false, verified: true },
        ],
      }),
    );

    expect(result.email).toBeNull();
  });

  it('returns a null email when the list is missing', () => {
    expect(
      fromGithubProfile(githubProfile({ emails: undefined })).email,
    ).toBeNull();
  });

  it('falls back to the login when the name is empty', () => {
    const result = fromGithubProfile(githubProfile({ displayName: '' }));

    expect(result.displayName).toBe('octo');
  });

  it('falls back to "GitHub user" when there is no name and no login', () => {
    const result = fromGithubProfile(
      githubProfile({ displayName: '', username: undefined }),
    );

    expect(result.displayName).toBe('GitHub user');
  });

  it('returns a null avatar when there is no photo', () => {
    expect(
      fromGithubProfile(githubProfile({ photos: undefined })).avatarUrl,
    ).toBeNull();
  });
});
