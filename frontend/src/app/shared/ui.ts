import {
  Component,
  DestroyRef,
  ElementRef,
  Injectable,
  Signal,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { gsap } from 'gsap';
import { Tone, avatarTone, initials } from '../core/labels';
import { errorMessage } from '../core/http';
import { reducedMotion } from './motion';

// ================================================================ data loader
export interface Loader<T> {
  data: Signal<T | undefined>;
  loading: Signal<boolean>;
  error: Signal<string | null>;
  reload: () => void;
  set: (v: T) => void;
}

/** Minimal async state holder: call in an injection context (field initializer). */
export function loader<T>(source: () => Observable<T>, opts: { immediate?: boolean } = {}): Loader<T> {
  const data = signal<T | undefined>(undefined);
  const loading = signal(false);
  const error = signal<string | null>(null);
  let sub: Subscription | undefined;
  inject(DestroyRef).onDestroy(() => sub?.unsubscribe());
  const reload = () => {
    sub?.unsubscribe();
    loading.set(true);
    error.set(null);
    sub = source().subscribe({
      next: (v) => {
        data.set(v);
        loading.set(false);
      },
      error: (e) => {
        error.set(errorMessage(e));
        loading.set(false);
      },
    });
  };
  if (opts.immediate !== false) reload();
  return { data, loading, error, reload, set: (v: T) => data.set(v) };
}

// ================================================================ badge
const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-3 text-ink-2',
  info: 'bg-primary-soft text-on-primary-soft',
  success: 'bg-success-soft text-success',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  critical: 'bg-critical text-on-critical',
};

@Component({
  selector: 'app-badge',
  host: { class: 'inline-flex' },
  template: `<span class="inline-flex h-6 items-center gap-1 rounded-full pr-2.5 text-xs font-medium whitespace-nowrap" [class]="cls()" [class.pl-2.5]="!icon()" [class.pl-1.5]="!!icon()">
    @if (icon()) {
      <span aria-hidden="true" class="icon text-[16px]!" [class.icon-fill]="tone() === 'critical'">{{ icon() }}</span>
    }
    @if (tone() === 'critical' && pulse()) {
      <span class="relative mr-0.5 flex size-1.5"><span class="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-75"></span><span class="relative inline-flex size-1.5 rounded-full bg-current"></span></span>
    }
    <ng-content />
  </span>`,
})
export class Badge {
  readonly tone = input<Tone>('neutral');
  readonly icon = input<string | undefined>();
  readonly pulse = input(false);
  protected cls = computed(() => TONES[this.tone()]);
}

// ================================================================ avatar
@Component({
  selector: 'app-avatar',
  host: { class: 'inline-flex shrink-0' },
  template: `<span class="inline-flex items-center justify-center rounded-full font-medium select-none" [class]="tone()" [style.width.px]="size()" [style.height.px]="size()" [style.font-size.px]="size() * 0.38">{{ letters() }}</span>`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(40);
  protected letters = computed(() => initials(this.name()));
  protected tone = computed(() => avatarTone(this.name()));
}

// ================================================================ states
@Component({
  selector: 'app-empty',
  host: { class: 'block' },
  template: `<div class="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
    <span class="flex size-16 items-center justify-center rounded-full bg-surface-2 text-ink-3"><span aria-hidden="true" class="icon text-[32px]!">{{ icon() }}</span></span>
    <p class="text-base font-medium text-ink">{{ title() }}</p>
    @if (text()) {
      <p class="max-w-sm text-sm text-ink-3">{{ text() }}</p>
    }
    <ng-content />
  </div>`,
})
export class Empty {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly text = input<string>();
}

@Component({
  selector: 'app-error',
  host: { class: 'block' },
  template: `<div class="flex items-start gap-3 rounded-2xl bg-danger-soft/60 p-4 text-sm text-danger" role="alert">
    <span aria-hidden="true" class="icon mt-px text-[20px]!">error</span>
    <div class="min-w-0 flex-1">
      <p class="font-medium">{{ title() }}</p>
      <p class="mt-0.5 break-words opacity-90">{{ message() }}</p>
    </div>
    <button class="btn btn-sm btn-text text-danger!" (click)="retry.emit()"><span aria-hidden="true" class="icon text-[18px]!">refresh</span>Réessayer</button>
  </div>`,
})
export class ErrorState {
  readonly message = input.required<string>();
  readonly title = input('Chargement impossible');
  readonly retry = output<void>();
}

@Component({
  selector: 'app-skeleton',
  host: { class: 'block animate-pulse rounded-xl bg-surface-3/80' },
  template: ``,
})
export class Skeleton {}

@Component({
  selector: 'app-spinner',
  host: { class: 'inline-flex' },
  template: `<svg class="animate-spin" [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-opacity=".2" stroke-width="3"/><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
})
export class Spinner {
  readonly size = input(20);
}

// ================================================================ page header
@Component({
  selector: 'app-page-header',
  host: { class: 'block' },
  template: `<header class="flex flex-wrap items-end justify-between gap-4 pb-6">
    <div class="min-w-0">
      @if (eyebrow()) {
        <p class="mb-1 text-sm font-medium text-primary">{{ eyebrow() }}</p>
      }
      <h1 class="text-[28px] leading-tight font-normal tracking-tight text-ink sm:text-[32px]">{{ title() }}</h1>
      @if (subtitle()) {
        <p class="mt-1.5 max-w-2xl text-[15px] text-ink-2">{{ subtitle() }}</p>
      }
    </div>
    <div class="flex flex-wrap items-center gap-2"><ng-content /></div>
  </header>`,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly eyebrow = input<string>();
}

// ================================================================ dialog
@Component({
  selector: 'app-dialog',
  template: `@if (visible()) {
    <div class="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" (keydown.escape)="close()">
      <div #scrim class="absolute inset-0 bg-scrim" (click)="dismissable() && close()"></div>
      <div #panel role="dialog" aria-modal="true" [attr.aria-label]="title()" tabindex="-1"
        class="relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[28px] bg-surface-1 shadow-2xl outline-none sm:rounded-[28px] dark:bg-surface-3"
        [style.max-width.px]="width()">
        <div class="flex items-start gap-3 px-6 pt-6 pb-4">
          @if (icon()) {
            <span aria-hidden="true" class="icon mt-0.5 text-[24px]! text-primary">{{ icon() }}</span>
          }
          <div class="min-w-0 flex-1">
            <h2 class="text-[22px] leading-tight text-ink">{{ title() }}</h2>
            @if (subtitle()) {
              <p class="mt-1 text-sm text-ink-2">{{ subtitle() }}</p>
            }
          </div>
          <button class="btn-icon -mt-1 -mr-2" aria-label="Fermer" (click)="close()"><span aria-hidden="true" class="icon">close</span></button>
        </div>
        <div class="scroll-thin min-h-0 flex-1 overflow-y-auto px-6 pb-2"><ng-content /></div>
        <div class="flex flex-wrap justify-end gap-2 px-6 pt-3 pb-6"><ng-content select="[actions]" /></div>
      </div>
    </div>
  }`,
})
export class Dialog {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly icon = input<string>();
  readonly width = input(560);
  readonly dismissable = input(true);
  readonly closed = output<void>();

  protected visible = signal(false);
  private panel = viewChild<ElementRef<HTMLElement>>('panel');
  private scrim = viewChild<ElementRef<HTMLElement>>('scrim');
  private closing = false;

  constructor() {
    effect(() => {
      const o = this.open();
      if (o && this.closing) {
        // Reopened during the exit animation: cancel it and show the panel again.
        this.closing = false;
        const p = this.panel()?.nativeElement;
        const s = this.scrim()?.nativeElement;
        if (p) gsap.killTweensOf(p);
        if (s) gsap.killTweensOf(s);
        queueMicrotask(() => requestAnimationFrame(() => this.animateIn()));
      } else if (o && !this.visible()) {
        this.visible.set(true);
        document.body.style.overflow = 'hidden';
        queueMicrotask(() => requestAnimationFrame(() => this.animateIn()));
      } else if (!o && this.visible()) {
        this.animateOut();
      }
    });
    inject(DestroyRef).onDestroy(() => (document.body.style.overflow = ''));
  }

  close(): void {
    this.open.set(false);
  }

  private animateIn(): void {
    const p = this.panel()?.nativeElement;
    const s = this.scrim()?.nativeElement;
    p?.focus();
    if (!p || !s || reducedMotion()) return;
    const mobile = matchMedia('(max-width: 639px)').matches;
    gsap.fromTo(s, { opacity: 0 }, { opacity: 1, duration: 0.25, ease: 'power1.out' });
    gsap.fromTo(
      p,
      mobile ? { yPercent: 100 } : { opacity: 0, scale: 0.94, y: 12 },
      mobile ? { yPercent: 0, duration: 0.45, ease: 'expo.out' } : { opacity: 1, scale: 1, y: 0, duration: 0.4, ease: 'expo.out' },
    );
  }

  private animateOut(): void {
    if (this.closing) return;
    const p = this.panel()?.nativeElement;
    const s = this.scrim()?.nativeElement;
    const done = () => {
      if (!this.closing) return; // reopened meanwhile
      this.closing = false;
      this.visible.set(false);
      document.body.style.overflow = '';
      this.closed.emit();
    };
    this.closing = true;
    if (!p || !s || reducedMotion()) return done();
    const mobile = matchMedia('(max-width: 639px)').matches;
    gsap.to(s, { opacity: 0, duration: 0.2, ease: 'power1.in' });
    gsap.to(p, { ...(mobile ? { yPercent: 100 } : { opacity: 0, scale: 0.96, y: 8 }), duration: 0.2, ease: 'power2.in', onComplete: done });
  }
}

// ================================================================ confirm
interface ConfirmRequest {
  title: string;
  message: string;
  confirm?: string;
  danger?: boolean;
  icon?: string;
  resolve: (ok: boolean) => void;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  readonly current = signal<ConfirmRequest | null>(null);
  ask(o: Omit<ConfirmRequest, 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => this.current.set({ ...o, resolve }));
  }
}

@Component({
  selector: 'app-confirm-host',
  imports: [Dialog],
  template: `<app-dialog [open]="open()" (openChange)="!$event && answer(false)" [title]="req()?.title ?? ''" [icon]="req()?.icon ?? (req()?.danger ? 'warning' : 'help')" [width]="440" (closed)="cleanup()">
    <p class="text-sm leading-relaxed text-ink-2">{{ req()?.message }}</p>
    <ng-container actions>
      <button class="btn btn-text" (click)="answer(false)">Retour</button>
      <button class="btn" [class.btn-filled]="!req()?.danger" [class.btn-danger]="req()?.danger" (click)="answer(true)">{{ req()?.confirm ?? 'Confirmer' }}</button>
    </ng-container>
  </app-dialog>`,
})
export class ConfirmHost {
  private svc = inject(ConfirmService);
  protected req = signal<ConfirmRequest | null>(null);
  protected open = signal(false);
  constructor() {
    effect(() => {
      const r = this.svc.current();
      if (r) {
        this.req.set(r);
        this.open.set(true);
      }
    });
  }
  answer(ok: boolean): void {
    const r = this.req();
    if (!r) return;
    this.svc.current.set(null);
    r.resolve(ok);
    this.open.set(false);
  }
  cleanup(): void {
    if (!this.open()) this.req.set(null);
  }
}

// ================================================================ sparkline
@Component({
  selector: 'app-sparkline',
  host: { class: 'block' },
  template: `<svg [attr.viewBox]="'0 0 ' + w + ' ' + h()" class="block w-full overflow-visible" [style.height.px]="h()" preserveAspectRatio="none" aria-hidden="true">
    @if (band(); as b) {
      <rect x="0" [attr.y]="b.y" [attr.width]="w" [attr.height]="b.h" class="fill-success/10" />
    }
    @if (path()) {
      <path [attr.d]="area()" class="fill-primary/10" />
      <path #line [attr.d]="path()" fill="none" class="stroke-primary" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
      <circle [attr.cx]="last().x" [attr.cy]="last().y" r="3" class="fill-primary" />
    }
  </svg>`,
})
export class Sparkline {
  readonly values = input<(number | null | undefined)[]>([]);
  readonly h = input(48);
  /** Normal range, drawn as a band. */
  readonly normal = input<[number, number] | undefined>();
  protected readonly w = 200;
  private line = viewChild<ElementRef<SVGPathElement>>('line');
  private drawn = false;

  private pts = computed(() => {
    const v = this.values().filter((x): x is number => typeof x === 'number');
    if (v.length < 2) return [] as { x: number; y: number; lo: number; span: number }[];
    const n = this.normal();
    const lo = Math.min(...v, n?.[0] ?? Infinity);
    const hi = Math.max(...v, n?.[1] ?? -Infinity);
    const pad = (hi - lo) * 0.15 || 1;
    const y = (x: number) => this.h() - ((x - (lo - pad)) / (hi - lo + 2 * pad)) * this.h();
    return v.map((x, i) => ({ x: (i / (v.length - 1)) * this.w, y: y(x), lo: lo - pad, span: hi - lo + 2 * pad }));
  });
  protected path = computed(() => this.pts().map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
  protected area = computed(() => (this.path() ? `${this.path()} L${this.w},${this.h()} L0,${this.h()} Z` : ''));
  protected last = computed(() => this.pts().at(-1) ?? { x: 0, y: 0 });
  protected band = computed(() => {
    const n = this.normal();
    const p = this.pts()[0];
    if (!n || !p) return null;
    const y = (x: number) => this.h() - ((x - p.lo) / p.span) * this.h();
    return { y: y(n[1]), h: Math.max(0, y(n[0]) - y(n[1])) };
  });

  constructor() {
    afterNextRender(() => {
      const el = this.line()?.nativeElement;
      if (!el || this.drawn || reducedMotion()) return;
      this.drawn = true;
      const len = el.getTotalLength();
      gsap.fromTo(el, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut', clearProps: 'strokeDasharray,strokeDashoffset' });
    });
  }
}

export const UI = [Badge, Avatar, Empty, ErrorState, Skeleton, Spinner, PageHeader, Dialog, Sparkline] as const;
