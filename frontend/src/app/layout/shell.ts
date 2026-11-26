import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { gsap } from 'gsap';
import { AuthService } from '../core/auth.service';
import { PatientContext, ThemeService } from '../core/ui.service';
import { Avatar } from '../shared/ui';
import { reducedMotion } from '../shared/motion';
import { CommandPalette } from './command-palette';
import { NavItem, PATIENT_NAV, STAFF_NAV } from './nav';

@Component({
  selector: 'app-shell',
  imports: [NgTemplateOutlet, RouterOutlet, RouterLink, RouterLinkActive, Avatar, CommandPalette],
  templateUrl: './shell.html',
  host: { '(document:keydown)': 'onKey($event)' },
})
export class Shell {
  protected auth = inject(AuthService);
  protected theme = inject(ThemeService);
  private patientCtx = inject(PatientContext);
  private router = inject(Router);

  protected drawer = signal(false);
  protected menu = signal(false);
  protected palette = signal(false);
  protected scrolled = signal(false);

  protected nav = computed<NavItem[]>(() =>
    this.auth.isStaff() ? STAFF_NAV.filter((n) => !n.adminOnly || this.auth.isAdmin()) : PATIENT_NAV,
  );
  protected sections = computed(() => {
    const out: { name: string; items: NavItem[] }[] = [];
    for (const n of this.nav()) {
      const s = n.section ?? '';
      const last = out.at(-1);
      if (last && last.name === s) last.items.push(n);
      else out.push({ name: s, items: [n] });
    }
    return out;
  });
  protected roleLabel = computed(() => (this.auth.isAdmin() ? 'Administrateur' : this.auth.isStaff() ? 'Personnel médical' : 'Patient'));

  private main = viewChild<ElementRef<HTMLElement>>('main');
  private drawerEl = viewChild<ElementRef<HTMLElement>>('drawerEl');
  private menuEl = viewChild<ElementRef<HTMLElement>>('menuEl');
  private lastPath = this.router.url.split(/[?#]/)[0];

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe((e) => {
        this.drawer.set(false);
        this.menu.set(false);
        // Query-string updates (tabs, selected item) are not page changes:
        // keep the scroll position and skip the page transition.
        const path = (e as NavigationEnd).urlAfterRedirects.split(/[?#]/)[0];
        if (path === this.lastPath) return;
        this.lastPath = path;
        window.scrollTo({ top: 0 });
        const el = this.main()?.nativeElement;
        if (el && !reducedMotion()) gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.45, ease: 'power3.out', clearProps: 'transform,opacity' });
      });

    if (!this.auth.isStaff()) void this.patientCtx.resolve();

    effect(() => {
      if (this.drawer()) {
        queueMicrotask(() => {
          const d = this.drawerEl()?.nativeElement;
          if (d && !reducedMotion()) gsap.fromTo(d, { x: -320 }, { x: 0, duration: 0.4, ease: 'expo.out' });
        });
      }
    });
    effect(() => {
      if (this.menu()) {
        queueMicrotask(() => {
          const m = this.menuEl()?.nativeElement;
          if (m && !reducedMotion())
            gsap.fromTo(m, { opacity: 0, scale: 0.92, y: -6, transformOrigin: 'top right' }, { opacity: 1, scale: 1, y: 0, duration: 0.25, ease: 'back.out(1.6)' });
        });
      }
    });

    const onScroll = () => this.scrolled.set(window.scrollY > 4);
    window.addEventListener('scroll', onScroll, { passive: true });
    inject(DestroyRef).onDestroy(() => window.removeEventListener('scroll', onScroll));
  }

  onKey(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      this.palette.update((v) => !v);
    } else if (e.key === '/' && !this.palette() && !isTyping(e)) {
      e.preventDefault();
      this.palette.set(true);
    } else if (e.key === 'Escape') {
      this.menu.set(false);
      this.drawer.set(false);
    }
  }

  async logout(): Promise<void> {
    this.patientCtx.clear();
    await this.auth.logout();
    await this.router.navigate(['/connexion']);
  }
}

function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
}
