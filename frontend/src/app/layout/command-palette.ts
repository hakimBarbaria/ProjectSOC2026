import { Component, ElementRef, computed, effect, inject, input, model, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { gsap } from 'gsap';
import { PortailApi } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { Patient } from '../core/models';
import { Avatar } from '../shared/ui';
import { reducedMotion } from '../shared/motion';
import { NavItem } from './nav';

interface Result {
  kind: 'page' | 'patient';
  label: string;
  hint: string;
  icon?: string;
  path: string;
}

const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

@Component({
  selector: 'app-command-palette',
  imports: [Avatar],
  template: `@if (open()) {
    <div class="fixed inset-0 z-[60] flex justify-center px-3 pt-[10vh] sm:px-6" (keydown)="onKey($event)">
      <div #scrim class="absolute inset-0 bg-scrim" (click)="open.set(false)"></div>
      <div #panel class="relative flex max-h-[70vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[28px] bg-surface-1 shadow-2xl dark:bg-surface-3" role="dialog" aria-label="Recherche">
        <div class="flex h-16 items-center gap-3 border-b border-line px-5">
          <span aria-hidden="true" class="icon text-ink-2">search</span>
          <input #field class="h-full min-w-0 flex-1 bg-transparent text-[17px] text-ink outline-none placeholder:text-ink-3" placeholder="Rechercher…" [value]="q()" (input)="q.set(field.value); active.set(0)" aria-label="Rechercher" />
          <span class="kbd">Échap</span>
        </div>
        <ul class="scroll-thin flex-1 overflow-y-auto p-2" role="listbox">
          @for (r of results(); track r.path; let i = $index) {
            @if (i === 0 || results()[i - 1].kind !== r.kind) {
              <li class="px-4 pt-3 pb-1 text-xs font-medium tracking-wide text-ink-3">{{ r.kind === 'page' ? 'Pages' : 'Patients' }}</li>
            }
            <li role="option" [attr.aria-selected]="i === active()">
              <button class="flex h-14 w-full items-center gap-4 rounded-2xl px-4 text-left transition-colors" [class.bg-primary-soft]="i === active()" [class.text-on-primary-soft]="i === active()" (mouseenter)="active.set(i)" (click)="go(r)">
                @if (r.kind === 'patient') {
                  <app-avatar [name]="r.label" [size]="32" />
                } @else {
                  <span class="flex size-8 items-center justify-center"><span aria-hidden="true" class="icon text-ink-2">{{ r.icon }}</span></span>
                }
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[15px] text-ink">{{ r.label }}</span>
                  <span class="block truncate text-xs text-ink-3">{{ r.hint }}</span>
                </span>
                @if (i === active()) {
                  <span aria-hidden="true" class="icon text-[18px]! text-ink-3">keyboard_return</span>
                }
              </button>
            </li>
          } @empty {
            <li class="px-4 py-10 text-center text-sm text-ink-3">Aucun résultat pour « {{ q() }} »</li>
          }
        </ul>
      </div>
    </div>
  }`,
})
export class CommandPalette {
  readonly open = model(false);
  readonly items = input<NavItem[]>([]);
  private router = inject(Router);
  private auth = inject(AuthService);
  private api = inject(PortailApi);

  protected q = signal('');
  protected active = signal(0);
  private patients = signal<Patient[]>([]);
  private loaded = false;
  private field = viewChild<ElementRef<HTMLInputElement>>('field');
  private panel = viewChild<ElementRef<HTMLElement>>('panel');

  protected results = computed<Result[]>(() => {
    const q = norm(this.q().trim());
    const pages: Result[] = this.items()
      .filter((n) => !q || norm(`${n.label} ${n.keywords ?? ''}`).includes(q))
      .map((n) => ({ kind: 'page', label: n.label, hint: n.section ?? 'Page', icon: n.icon, path: n.path }));
    const patients: Result[] = !this.auth.isStaff()
      ? []
      : this.patients()
          .filter((p) => !q || norm(`${p.prenom} ${p.nom} ${p.id} ${p.cin ?? ''} ${p.numeroVignetteCNAM ?? ''}`).includes(q))
          .slice(0, q ? 8 : 4)
          .map((p) => ({ kind: 'patient', label: `${p.prenom} ${p.nom}`, hint: `${p.id}${p.age ? ' · ' + p.age + ' ans' : ''}${p.coordonnees?.ville ? ' · ' + p.coordonnees.ville : ''}`, path: `/console/patients/${p.id}` }));
    return [...pages, ...patients];
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.q.set('');
      this.active.set(0);
      if (this.auth.isStaff() && !this.loaded) {
        this.loaded = true;
        this.api.patients().subscribe({ next: (p) => this.patients.set(p), error: () => (this.loaded = false) });
      }
      queueMicrotask(() =>
        requestAnimationFrame(() => {
          this.field()?.nativeElement.focus();
          const p = this.panel()?.nativeElement;
          if (p && !reducedMotion()) gsap.fromTo(p, { opacity: 0, y: -12, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: 'expo.out' });
        }),
      );
    });
  }

  onKey(e: KeyboardEvent): void {
    const n = this.results().length;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.active.set((this.active() + 1) % Math.max(n, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.active.set((this.active() - 1 + n) % Math.max(n, 1));
    } else if (e.key === 'Enter') {
      const r = this.results()[this.active()];
      if (r) this.go(r);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      this.open.set(false);
    }
  }

  go(r: Result): void {
    this.open.set(false);
    void this.router.navigateByUrl(r.path);
  }
}
