import { Directive, ElementRef, OnDestroy, afterNextRender, effect, inject, input } from '@angular/core';
import { gsap } from 'gsap';

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

gsap.defaults({ ease: 'power3.out', duration: 0.5 });

/**
 * Fades and lifts the element in when it is created. Inside an @for, pass the
 * index to stagger items: `[appReveal]="$index"`. The delay is capped so long
 * lists never feel slow.
 */
@Directive({ selector: '[appReveal]' })
export class Reveal implements OnDestroy {
  readonly appReveal = input<number | ''>('');
  readonly revealY = input(14);
  private el = inject(ElementRef<HTMLElement>);
  private tween?: gsap.core.Tween;

  constructor() {
    afterNextRender(() => {
      if (reducedMotion()) return;
      const i = typeof this.appReveal() === 'number' ? (this.appReveal() as number) : 0;
      this.tween = gsap.from(this.el.nativeElement, {
        autoAlpha: 0,
        y: this.revealY(),
        duration: 0.55,
        delay: Math.min(i, 12) * 0.035,
        clearProps: 'transform,opacity,visibility',
      });
    });
  }

  ngOnDestroy(): void {
    this.tween?.kill();
  }
}

/** Animates a number from its previous value to the new one. */
@Directive({ selector: '[appCountUp]' })
export class CountUp implements OnDestroy {
  readonly appCountUp = input<number | null | undefined>(0);
  readonly decimals = input(0);
  private el = inject(ElementRef<HTMLElement>);
  private state = { v: 0 };
  private tween?: gsap.core.Tween;

  constructor() {
    effect(() => {
      const target = this.appCountUp() ?? 0;
      const d = this.decimals();
      const write = () => (this.el.nativeElement.textContent = this.state.v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));
      this.tween?.kill();
      if (reducedMotion()) {
        this.state.v = target;
        write();
        return;
      }
      this.tween = gsap.to(this.state, { v: target, duration: 1.1, ease: 'power2.out', onUpdate: write, onComplete: write });
    });
  }

  ngOnDestroy(): void {
    this.tween?.kill();
  }
}

/** Briefly highlights the element whenever the bound value changes (live data). */
@Directive({ selector: '[appFlash]' })
export class Flash implements OnDestroy {
  readonly appFlash = input<unknown>();
  private el = inject(ElementRef<HTMLElement>);
  private first = true;
  private tween?: gsap.core.Tween;

  constructor() {
    effect(() => {
      this.appFlash();
      if (this.first) {
        this.first = false;
        return;
      }
      if (reducedMotion()) return;
      this.tween?.kill();
      const el = this.el.nativeElement;
      const rgb = hexToRgb(getComputedStyle(el).getPropertyValue('--primary').trim()) ?? '11, 87, 208';
      // Animate a box-shadow inset so the element's own background (e.g. an alert tint) is kept.
      this.tween = gsap.fromTo(
        el,
        { boxShadow: `inset 0 0 0 999px rgba(${rgb}, 0.18)` },
        { boxShadow: `inset 0 0 0 999px rgba(${rgb}, 0)`, duration: 1.2, ease: 'power1.out', clearProps: 'boxShadow' },
      );
    });
  }

  ngOnDestroy(): void {
    this.tween?.kill();
  }
}

/** Subtle press/hover lift for cards, driven by GSAP so it can be interrupted smoothly. */
@Directive({
  selector: '[appLift]',
  host: { '(pointerenter)': 'to(-3)', '(pointerleave)': 'to(0)' },
})
export class Lift implements OnDestroy {
  private el = inject(ElementRef<HTMLElement>);
  to(y: number): void {
    if (reducedMotion() || matchMedia('(hover: none)').matches) return;
    gsap.to(this.el.nativeElement, { y, duration: 0.3, ease: 'power2.out', overwrite: 'auto' });
  }
  ngOnDestroy(): void {
    gsap.killTweensOf(this.el.nativeElement);
  }
}

export const MOTION = [Reveal, CountUp, Flash, Lift] as const;

function hexToRgb(hex: string): string | null {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  return m ? `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}` : null;
}
