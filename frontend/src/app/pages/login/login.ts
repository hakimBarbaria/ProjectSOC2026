import { Component, ElementRef, OnDestroy, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { gsap } from 'gsap';
import { AuthService } from '../../core/auth.service';
import { DEMO_ACCOUNTS } from '../../core/config';
import { ThemeService } from '../../core/ui.service';
import { Spinner } from '../../shared/ui';
import { reducedMotion } from '../../shared/motion';

declare const ngDevMode: unknown;

@Component({
  selector: 'app-login',
  imports: [FormsModule, Spinner],
  templateUrl: './login.html',
})
export class Login implements OnDestroy {
  private auth = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  protected theme = inject(ThemeService);

  protected username = '';
  protected password = '';
  protected showPassword = signal(false);
  protected busy = signal(false);
  protected error = signal<string | null>(null);
  protected expired = this.route.snapshot.queryParamMap.has('expire');
  // `ngDevMode` is replaced by `false` in production builds, so the demo
  // credentials are removed from the bundle instead of merely hidden.
  protected demo = typeof ngDevMode !== 'undefined' && ngDevMode ? DEMO_ACCOUNTS : [];

  private root = viewChild.required<ElementRef<HTMLElement>>('root');
  private form = viewChild.required<ElementRef<HTMLElement>>('form');
  private ctx?: gsap.Context;

  constructor() {
    afterNextRender(() => {
      if (reducedMotion()) return;
      this.ctx = gsap.context(() => {
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
        tl.from('[data-hero-word]', { yPercent: 110, opacity: 0, duration: 1, stagger: 0.06 })
          .from('[data-hero-sub]', { y: 16, opacity: 0, duration: 0.8 }, '-=0.7')
          .fromTo('[data-ecg]', { strokeDashoffset: 1200 }, { strokeDashoffset: 0, duration: 2.2, ease: 'power2.inOut' }, '-=0.9')
          .from('[data-float]', { y: 40, opacity: 0, scale: 0.9, duration: 1, stagger: 0.12 }, '-=1.8')
          .from('[data-form] > *', { y: 18, opacity: 0, duration: 0.7, stagger: 0.05 }, 0.15);

        gsap.to('[data-float="a"]', { y: -10, duration: 3, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.5 });
        gsap.to('[data-float="b"]', { y: 12, duration: 3.6, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 1.8 });
        gsap.to('[data-float="c"]', { y: -8, duration: 2.8, ease: 'sine.inOut', yoyo: true, repeat: -1, delay: 2 });
        gsap.to('[data-pulse]', { scale: 1.25, opacity: 0.2, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: -1, transformOrigin: 'center' });
      }, this.root().nativeElement);
    });
  }

  ngOnDestroy(): void {
    this.ctx?.revert();
  }

  fill(a: (typeof DEMO_ACCOUNTS)[number]): void {
    this.username = a.username;
    this.password = a.password;
    this.error.set(null);
  }

  async submit(): Promise<void> {
    if (!this.username.trim() || !this.password) {
      this.error.set('Saisissez votre identifiant et votre mot de passe.');
      this.shake();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.login(this.username.trim(), this.password);
      const back = this.route.snapshot.queryParamMap.get('retour');
      await this.router.navigateByUrl(back && back.startsWith('/') && !back.startsWith('//') ? back : this.auth.homePath());
    } catch (e) {
      this.error.set(e instanceof TypeError ? 'Serveur d’authentification injoignable (Keycloak, port 8180).' : (e as Error).message);
      this.shake();
    } finally {
      this.busy.set(false);
    }
  }

  private shake(): void {
    if (reducedMotion()) return;
    gsap.fromTo(this.form().nativeElement, { x: 0 }, { keyframes: { x: [-10, 9, -6, 4, 0] }, duration: 0.45, ease: 'power1.out' });
  }
}
