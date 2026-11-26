import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PortailApi } from './api.service';
import { AuthService } from './auth.service';
import { Patient } from './models';

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'error';
  action?: { label: string; run: () => void };
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<Toast[]>([]);
  private seq = 0;

  show(message: string, tone: Toast['tone'] = 'info', action?: Toast['action'], ms = 4500): void {
    const id = ++this.seq;
    this.toasts.update((t) => [...t.slice(-3), { id, message, tone, action }]);
    setTimeout(() => this.dismiss(id), ms);
  }
  success(m: string, action?: Toast['action']) {
    this.show(m, 'success', action);
  }
  error(m: string) {
    this.show(m, 'error', undefined, 7000);
  }
  dismiss(id: number): void {
    this.toasts.update((t) => t.filter((x) => x.id !== id));
  }
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly dark = signal(document.documentElement.classList.contains('dark'));
  toggle(): void {
    const d = !this.dark();
    this.dark.set(d);
    document.documentElement.classList.toggle('dark', d);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', d ? '#131314' : '#ffffff');
    try {
      localStorage.setItem('sh-theme', d ? 'dark' : 'light');
    } catch {
      /* ignore */
    }
  }
}

/**
 * Links the signed-in PATIENT account to its record in the portal, using the
 * `patientId` claim that Keycloak adds to the token (admin-managed attribute).
 */
@Injectable({ providedIn: 'root' })
export class PatientContext {
  private api = inject(PortailApi);
  private auth = inject(AuthService);
  readonly patient = signal<Patient | null>(null);
  readonly id = computed(() => this.patient()?.id ?? null);
  private loading: Promise<Patient | null> | null = null;

  constructor() {
    // A session can end without the shell's logout (expired token, 401): never
    // show the previous account's record to the next person who signs in.
    let owner: string | undefined;
    effect(() => {
      const u = this.auth.user()?.username;
      if (u !== owner) {
        owner = u;
        untracked(() => {
          this.patient.set(null);
          this.loading = null;
        });
      }
    });
  }

  async resolve(force = false): Promise<Patient | null> {
    if (this.patient() && !force) return this.patient();
    if (this.loading && !force) return this.loading;
    const u = this.auth.user();
    if (!u) return null;
    this.loading = (async () => {
      try {
        // The backend only lets a patient read the record named in their token,
        // so an account without the claim simply has no portal record.
        if (!u.patientId) return null;
        const p = await firstValueFrom(this.api.patient(u.patientId));
        this.patient.set(p);
        return p;
      } finally {
        this.loading = null;
      }
    })();
    return this.loading;
  }

  set(p: Patient): void {
    this.patient.set(p);
  }

  clear(): void {
    this.patient.set(null);
  }
}
