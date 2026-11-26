import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { PortailApi } from '../../core/api.service';
import { errorMessage, fieldErrors } from '../../core/http';
import { ContactUrgence, Coordonnees } from '../../core/models';
import { PatientContext, ToastService } from '../../core/ui.service';
import { Avatar, PageHeader, Spinner } from '../../shared/ui';
import { Reveal } from '../../shared/motion';
import { PatientGate } from './patient-gate';

@Component({
  selector: 'app-portal-profile',
  imports: [DatePipe, FormsModule, Avatar, PageHeader, Spinner, Reveal, PatientGate],
  template: `<app-patient-gate>
    @if (ctx.patient(); as p) {
      <app-page-header title="Mon profil" subtitle="Vos informations personnelles et vos coordonnées." />

      <section appReveal class="card-soft flex flex-wrap items-center gap-5 p-6">
        <app-avatar [name]="p.prenom + ' ' + p.nom" [size]="72" />
        <div class="min-w-0 flex-1">
          <p class="text-2xl text-ink">{{ p.prenom }} {{ p.nom }}</p>
          <p class="mt-1 text-sm text-ink-2">{{ p.sexe === 'F' ? 'Née' : 'Né' }} le {{ p.dateNaissance | date: 'd MMMM y' }} · {{ p.age }} ans</p>
        </div>
        <div class="grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:grid-cols-4">
          <div><p class="text-xs text-ink-3">Dossier</p><p class="font-mono text-ink">{{ p.id }}</p></div>
          <div><p class="text-xs text-ink-3">CIN</p><p class="font-mono text-ink">{{ p.cin || '—' }}</p></div>
          <div><p class="text-xs text-ink-3">Groupe</p><p class="text-ink">{{ p.groupeSanguin || '—' }}</p></div>
          <div><p class="text-xs text-ink-3">CNAM</p><p class="font-mono text-ink">{{ p.numeroVignetteCNAM || '—' }}</p></div>
        </div>
      </section>

      @if (p.allergies) {
        <div [appReveal]="1" class="mt-4 flex items-center gap-3 rounded-2xl bg-danger-soft px-5 py-3 text-sm text-danger">
          <span aria-hidden="true" class="icon">allergy</span><span><strong>Allergies :</strong> {{ p.allergies }}</span>
        </div>
      }

      <form [appReveal]="2" class="mt-8 grid gap-8 lg:grid-cols-2" (ngSubmit)="save()">
        <section class="card p-6">
          <h2 class="flex items-center gap-2 text-lg text-ink"><span aria-hidden="true" class="icon text-primary">contact_mail</span>Coordonnées</h2>
          <div class="mt-5 grid gap-4 sm:grid-cols-2">
            <div class="field sm:col-span-2">
              <label class="label" for="email">E-mail</label>
              <input id="email" name="email" type="email" class="input" [class.is-invalid]="errors()['coordonnees.email']" [(ngModel)]="coord.email" />
              @if (errors()['coordonnees.email']; as e) { <span class="error-text">{{ e }}</span> }
            </div>
            <div class="field sm:col-span-2">
              <label class="label" for="tel">Téléphone</label>
              <input id="tel" name="tel" class="input" placeholder="+21698123456" [class.is-invalid]="errors()['coordonnees.telephone']" [(ngModel)]="coord.telephone" />
              @if (errors()['coordonnees.telephone']; as e) { <span class="error-text">{{ e }}</span> } @else { <span class="hint">Format tunisien, ex. +21698123456</span> }
            </div>
            <div class="field sm:col-span-2">
              <label class="label" for="adr">Adresse</label>
              <input id="adr" name="adr" class="input" [(ngModel)]="coord.adresse" />
            </div>
            <div class="field">
              <label class="label" for="ville">Ville</label>
              <input id="ville" name="ville" class="input" [(ngModel)]="coord.ville" />
            </div>
            <div class="field">
              <label class="label" for="cp">Code postal</label>
              <input id="cp" name="cp" class="input" inputmode="numeric" maxlength="4" [class.is-invalid]="errors()['coordonnees.codePostal']" [(ngModel)]="coord.codePostal" />
              @if (errors()['coordonnees.codePostal']; as e) { <span class="error-text">{{ e }}</span> }
            </div>
          </div>
        </section>

        <section class="card flex flex-col p-6">
          <h2 class="flex items-center gap-2 text-lg text-ink"><span aria-hidden="true" class="icon text-danger">emergency_home</span>Contact d’urgence</h2>
          <p class="mt-1 text-sm text-ink-3">Prévenu en cas d’intervention d’urgence.</p>
          <div class="mt-5 grid gap-4">
            <div class="field">
              <label class="label" for="cun">Nom complet</label>
              <input id="cun" name="cun" class="input" [(ngModel)]="contact.nom" />
            </div>
            <div class="field">
              <label class="label" for="cut">Téléphone</label>
              <input id="cut" name="cut" class="input" placeholder="+21655123456" [class.is-invalid]="errors()['contactUrgence.telephone']" [(ngModel)]="contact.telephone" />
              @if (errors()['contactUrgence.telephone']; as e) { <span class="error-text">{{ e }}</span> }
            </div>
          </div>
          <div class="mt-auto flex justify-end gap-2 pt-8">
            <button type="button" class="btn btn-text" (click)="reset()">Annuler les modifications</button>
            <button type="submit" class="btn btn-filled" [disabled]="saving()">
              @if (saving()) { <app-spinner [size]="18" /> } @else { <span aria-hidden="true" class="icon text-[20px]!">save</span> }Enregistrer
            </button>
          </div>
        </section>
      </form>
    }
  </app-patient-gate>`,
})
export class PortalProfile {
  protected ctx = inject(PatientContext);
  private api = inject(PortailApi);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  protected coord: Coordonnees = {};
  protected contact: ContactUrgence = {};
  protected saving = signal(false);
  protected errors = signal<Record<string, string>>({});

  constructor() {
    void this.ctx.resolve().then(() => this.reset());
  }

  reset(): void {
    const p = this.ctx.patient();
    this.coord = { ...(p?.coordonnees ?? {}) };
    this.contact = { ...(p?.contactUrgence ?? {}) };
    this.errors.set({});
    this.cdr.markForCheck();
  }

  save(): void {
    const p = this.ctx.patient();
    if (!p) return;
    const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v])) as T;
    this.saving.set(true);
    this.errors.set({});
    this.api.modifierCoordonnees(p.id, { coordonnees: clean(this.coord), contactUrgence: clean(this.contact) }).subscribe({
      next: (u) => {
        this.ctx.set(u);
        this.reset();
        this.saving.set(false);
        this.toast.success('Profil mis à jour');
      },
      error: (e) => {
        this.saving.set(false);
        this.errors.set(fieldErrors(e));
        this.toast.error(errorMessage(e));
      },
    });
  }
}
