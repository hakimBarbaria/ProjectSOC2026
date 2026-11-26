import { Component, computed, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { of } from 'rxjs';
import { PortailApi } from '../../core/api.service';
import { STATUT_ORDONNANCE } from '../../core/labels';
import { Ordonnance, StatutOrdonnance } from '../../core/models';
import { PatientContext } from '../../core/ui.service';
import { Badge, Empty, ErrorState, PageHeader, Skeleton, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';
import { PatientGate, onPatient } from './patient-gate';

/** Prescription card, reused by the staff patient record. */
@Component({
  selector: 'app-ordonnance-card',
  imports: [DatePipe, Badge],
  template: `@let o = ordonnance();
    <article class="card overflow-hidden">
      <header class="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
        <span class="flex size-10 items-center justify-center rounded-full bg-warn-soft text-warn"><span aria-hidden="true" class="icon text-[20px]!">prescriptions</span></span>
        <div class="min-w-0 flex-1">
          <p class="font-mono text-sm text-ink">{{ o.id }}</p>
          <p class="text-xs text-ink-3">Dr {{ o.medecin.prenom }} {{ o.medecin.nom }} · {{ o.medecin.specialite }}</p>
        </div>
        <app-badge [tone]="L[o.statut].tone" [icon]="L[o.statut].icon">{{ L[o.statut].label }}</app-badge>
      </header>
      <ul class="divide-y divide-line">
        @for (l of o.lignes; track l.medicament) {
          <li class="flex flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3.5">
            <div class="min-w-0 flex-1">
              <p class="text-[15px] text-ink">{{ l.medicament }} <span class="text-ink-3">· {{ l.dosage }}</span></p>
              <p class="text-sm text-ink-2">{{ l.posologie }}</p>
            </div>
            <span class="text-sm text-ink-3"><span aria-hidden="true" class="icon mr-1 align-[-4px] text-[18px]!">timelapse</span>{{ l.dureeJours }} jours</span>
          </li>
        }
      </ul>
      <footer class="flex flex-wrap items-center gap-x-6 gap-y-1 bg-surface-1 px-5 py-3 text-xs text-ink-3 dark:bg-surface-2">
        <span>Émise le {{ o.dateEmission | date: 'd MMM y' }}</span>
        <span>Valable jusqu’au {{ o.dateValidite | date: 'd MMM y' }}</span>
        @if (o.remarques) { <span class="text-ink-2"><span aria-hidden="true" class="icon mr-1 align-[-4px] text-[16px]!">info</span>{{ o.remarques }}</span> }
      </footer>
    </article>`,
})
export class OrdonnanceCard {
  readonly ordonnance = input.required<Ordonnance>();
  protected L = STATUT_ORDONNANCE;
}

@Component({
  selector: 'app-portal-prescriptions',
  imports: [Empty, ErrorState, PageHeader, Skeleton, Reveal, PatientGate, OrdonnanceCard],
  template: `<app-patient-gate>
    <app-page-header title="Ordonnances" subtitle="Vos prescriptions, de la plus récente à la plus ancienne." />
    <div class="mb-6 flex flex-wrap gap-2">
      @for (f of filters; track f.label) {
        <button class="chip" [attr.aria-pressed]="filter() === f.id" (click)="filter.set(f.id)">
          @if (filter() === f.id) { <span aria-hidden="true" class="icon text-[18px]!">check</span> }{{ f.label }}
        </button>
      }
    </div>
    @if (data.loading()) {
      <div class="grid gap-4 lg:grid-cols-2">@for (i of [1, 2]; track i) { <app-skeleton class="h-56" /> }</div>
    } @else if (data.error()) {
      <app-error [message]="data.error()!" (retry)="data.reload()" />
    } @else {
      <div class="grid items-start gap-4 lg:grid-cols-2">
        @for (o of shown(); track o.id; let i = $index) {
          <app-ordonnance-card [appReveal]="i" [ordonnance]="o" />
        } @empty {
          <div class="card lg:col-span-2"><app-empty icon="medication" title="Aucune ordonnance" /></div>
        }
      </div>
    }
  </app-patient-gate>`,
})
export class PortalPrescriptions {
  private api = inject(PortailApi);
  private ctx = inject(PatientContext);
  protected filters: { id: StatutOrdonnance | null; label: string }[] = [
    { id: null, label: 'Toutes' },
    { id: 'ACTIVE', label: 'Actives' },
    { id: 'DELIVREE', label: 'Délivrées' },
    { id: 'EXPIREE', label: 'Expirées' },
  ];
  protected filter = signal<StatutOrdonnance | null>(null);
  protected data = loader<Ordonnance[]>(() => (this.ctx.id() ? this.api.prescriptions(this.ctx.id()!) : of([])), { immediate: false });
  protected shown = computed(() => (this.data.data() ?? []).filter((o) => !this.filter() || o.statut === this.filter()));

  constructor() {
    onPatient(() => this.data.reload());
  }
}
