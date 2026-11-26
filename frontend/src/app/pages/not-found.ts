import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../core/auth.service';
import { Reveal } from '../shared/motion';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink, Reveal],
  template: `<div appReveal class="flex flex-col items-center py-24 text-center">
    <p class="text-[96px] leading-none font-light tracking-tighter text-primary">404</p>
    <h1 class="mt-4 text-2xl text-ink">Page introuvable</h1>
    <p class="mt-2 max-w-sm text-ink-2">Le lien est peut-être incorrect ou la page a été déplacée.</p>
    <a class="btn btn-filled mt-8" [routerLink]="auth.homePath()"><span aria-hidden="true" class="icon text-[20px]!">home</span>Retour à l’accueil</a>
  </div>`,
})
export class NotFound {
  protected auth = inject(AuthService);
}
