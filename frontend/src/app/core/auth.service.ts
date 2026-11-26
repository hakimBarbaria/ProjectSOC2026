import { Injectable, computed, signal } from '@angular/core';
import { Role, SessionUser } from './models';
import { KEYCLOAK } from './config';

interface TokenSet {
  accessToken: string;
  refreshToken: string;
  idToken?: string;
  expiresAt: number;
  refreshExpiresAt: number;
}

const STORAGE_KEY = 'sh-session';
const KNOWN_ROLES: Role[] = ['PATIENT', 'MEDECIN', 'ADMIN'];

/**
 * Keycloak session for the SPA: in-app sign-in (direct grant on the public
 * "healthcare-web" client), silent refresh, and logout at the identity provider.
 * Tokens live in sessionStorage so closing the tab ends the session.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly tokens = signal<TokenSet | null>(this.restore());
  private refreshing: Promise<string | null> | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;

  readonly user = computed<SessionUser | null>(() => {
    const t = this.tokens();
    return t ? userFromToken(t.accessToken) : null;
  });
  readonly isAuthenticated = computed(() => this.user() !== null);
  readonly isStaff = computed(() => this.hasAnyRole('MEDECIN', 'ADMIN'));
  readonly isAdmin = computed(() => this.hasAnyRole('ADMIN'));

  constructor() {
    const t = this.tokens();
    if (t && t.refreshExpiresAt < Date.now()) this.clear();
    else if (t) this.scheduleRefresh(t);
  }

  hasAnyRole(...roles: Role[]): boolean {
    const r = this.user()?.roles ?? [];
    return roles.some((x) => r.includes(x));
  }

  /** Landing route for the signed-in user. */
  homePath(): string {
    if (!this.isAuthenticated()) return '/connexion';
    return this.isStaff() ? '/console' : '/portail';
  }

  async login(username: string, password: string): Promise<void> {
    const body = new URLSearchParams({
      grant_type: 'password',
      client_id: KEYCLOAK.clientId,
      username,
      password,
      scope: 'openid profile email',
    });
    const res = await this.post(KEYCLOAK.tokenUrl, body);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      if (res.status === 401 || err.error === 'invalid_grant') throw new Error('Identifiant ou mot de passe incorrect.');
      if (err.error === 'unauthorized_client') throw new Error("Ce client n'autorise pas la connexion directe.");
      throw new Error(`Connexion impossible (${res.status}).`);
    }
    this.store(await res.json());
  }

  async logout(): Promise<void> {
    const t = this.tokens();
    this.clear();
    if (!t) return;
    // Ends the SSO session at Keycloak; failure is harmless (tokens are already gone locally).
    await this.post(
      KEYCLOAK.logoutUrl,
      new URLSearchParams({ client_id: KEYCLOAK.clientId, refresh_token: t.refreshToken }),
    ).catch(() => undefined);
  }

  /** A token valid for at least 30 s, refreshing it if needed. Null when the session is over. */
  async validToken(): Promise<string | null> {
    const t = this.tokens();
    if (!t) return null;
    if (t.expiresAt - Date.now() > 30_000) return t.accessToken;
    return this.refresh();
  }

  refresh(): Promise<string | null> {
    if (this.refreshing) return this.refreshing;
    const t = this.tokens();
    if (!t) return Promise.resolve(null);
    this.refreshing = (async () => {
      try {
        const res = await this.post(
          KEYCLOAK.tokenUrl,
          new URLSearchParams({ grant_type: 'refresh_token', client_id: KEYCLOAK.clientId, refresh_token: t.refreshToken }),
        );
        if (!res.ok) {
          this.clear();
          return null;
        }
        return this.store(await res.json()).accessToken;
      } catch {
        // Network error: keep the current token, the next call will retry.
        return t.expiresAt > Date.now() ? t.accessToken : null;
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  // ---------------------------------------------------------------- internals
  private post(url: string, body: URLSearchParams): Promise<Response> {
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  }

  private store(r: { access_token: string; refresh_token: string; id_token?: string; expires_in: number; refresh_expires_in: number }): TokenSet {
    const now = Date.now();
    const t: TokenSet = {
      accessToken: r.access_token,
      refreshToken: r.refresh_token,
      idToken: r.id_token,
      expiresAt: now + r.expires_in * 1000,
      // refresh_expires_in = 0 means "offline" (no expiry)
      refreshExpiresAt: r.refresh_expires_in ? now + r.refresh_expires_in * 1000 : Number.MAX_SAFE_INTEGER,
    };
    this.tokens.set(t);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(t));
    } catch {
      /* storage unavailable: session lasts for this page only */
    }
    this.scheduleRefresh(t);
    return t;
  }

  private scheduleRefresh(t: TokenSet): void {
    clearTimeout(this.refreshTimer);
    const delay = Math.max(5_000, t.expiresAt - Date.now() - 60_000);
    this.refreshTimer = setTimeout(() => void this.refresh(), Math.min(delay, 2_147_000_000));
  }

  private clear(): void {
    clearTimeout(this.refreshTimer);
    this.tokens.set(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  private restore(): TokenSet | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as TokenSet) : null;
    } catch {
      return null;
    }
  }
}

function decodeJwt(token: string): Record<string, unknown> {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(part)
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    return JSON.parse(json);
  } catch {
    return {};
  }
}

function userFromToken(token: string): SessionUser {
  const c = decodeJwt(token) as {
    preferred_username?: string;
    name?: string;
    given_name?: string;
    family_name?: string;
    email?: string;
    patientId?: string;
    realm_access?: { roles?: string[] };
  };
  const roles = (c.realm_access?.roles ?? []).filter((r): r is Role => KNOWN_ROLES.includes(r as Role));
  return {
    username: c.preferred_username ?? '',
    name: c.name ?? [c.given_name, c.family_name].filter(Boolean).join(' ') ?? c.preferred_username ?? '',
    firstName: c.given_name ?? '',
    lastName: c.family_name ?? '',
    email: c.email ?? '',
    roles,
    patientId: c.patientId,
  };
}
