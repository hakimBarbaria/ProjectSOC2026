import { Component, effect, inject, signal, untracked } from '@angular/core';
import { PatientContext } from '../../core/ui.service';
import { Empty, Skeleton } from '../../shared/ui';

/**
 * Wraps portal pages: waits for the signed-in account to be linked to its
 * patient record, and explains what to do when no record matches.
 */
@Component({
  selector: 'app-patient-gate',
  imports: [Empty, Skeleton],
  template: `@if (ctx.patient()) {
      <ng-content />
    } @else if (failed()) {
      <div class="card mt-6"><app-empty icon="person_search" title="Dossier patient introuvable" text="Votre compte n’est associé à aucun dossier patient. Contactez l’accueil de l’hôpital : un administrateur doit renseigner votre numéro de dossier (attribut patientId dans Keycloak)." /></div>
    } @else {
      <div class="flex flex-col gap-4 pt-2">
        <app-skeleton class="h-10 w-72" />
        <app-skeleton class="h-5 w-96 max-w-full" />
        <div class="mt-4 grid gap-4 md:grid-cols-3">
          <app-skeleton class="h-40" /><app-skeleton class="h-40" /><app-skeleton class="h-40" />
        </div>
      </div>
    }`,
})
export class PatientGate {
  protected ctx = inject(PatientContext);
  protected failed = signal(false);

  constructor() {
    this.ctx.resolve().then(
      (p) => this.failed.set(!p),
      () => this.failed.set(true),
    );
  }
}

/** Runs `cb` (outside tracking) each time the linked patient id becomes available or changes. */
export function onPatient(cb: (id: string) => void): void {
  const ctx = inject(PatientContext);
  let last: string | null = null;
  effect(() => {
    const id = ctx.id();
    if (id && id !== last) {
      last = id;
      untracked(() => cb(id));
    }
  });
}
