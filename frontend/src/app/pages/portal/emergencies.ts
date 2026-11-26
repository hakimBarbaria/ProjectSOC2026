import { Component, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { of } from 'rxjs';
import { PortailApi } from '../../core/api.service';
import { AMBULANCE_FLOW, PRIORITE, STATUT_AMBULANCE } from '../../core/labels';
import { InterventionAmbulance } from '../../core/models';
import { PatientContext } from '../../core/ui.service';
import { Badge, Empty, ErrorState, PageHeader, Skeleton, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';
import { PatientGate, onPatient } from './patient-gate';

/** Ambulance intervention with a progress stepper. Reused by the staff console. */
@Component({
  selector: 'app-ambulance-card',
  imports: [DatePipe, Badge],
  template: `@let a = item();
    <article class="card p-5">
      <div class="flex flex-wrap items-start gap-3">
        <span class="flex size-11 shrink-0 items-center justify-center rounded-full" [class]="done() ? 'bg-surface-3 text-ink-3' : 'bg-danger-soft text-danger'"><span aria-hidden="true" class="icon">ambulance</span></span>
        <div class="min-w-0 flex-1">
          <p class="text-[15px] text-ink">{{ a.motif }}</p>
          <p class="mt-0.5 text-sm text-ink-3">{{ a.dateDemande | date: 'd MMM y, HH:mm' }} · {{ a.adresse }}</p>
        </div>
        <div class="flex gap-1.5">
          <app-badge [tone]="P[a.priorite].tone" [pulse]="!done()">{{ P[a.priorite].label }}</app-badge>
          <app-badge [tone]="S[a.statut].tone" [icon]="S[a.statut].icon">{{ S[a.statut].label }}</app-badge>
        </div>
      </div>
      @if (a.statut !== 'ANNULEE') {
        <ol class="mt-5 flex items-center">
          @for (s of flow; track s; let i = $index; let last = $last) {
            <li class="flex items-center" [class.flex-1]="!last">
              <span class="flex size-7 shrink-0 items-center justify-center rounded-full text-xs" [title]="S[s].label"
                [class]="i < step() ? 'bg-primary text-on-primary' : i === step() ? 'bg-primary text-on-primary ring-4 ring-primary/20' : 'bg-surface-3 text-ink-3'">
                @if (i < step() || (i === step() && done())) { <span aria-hidden="true" class="icon text-[16px]!">check</span> } @else { {{ i + 1 }} }
              </span>
              @if (!last) { <span class="mx-1 h-0.5 flex-1 rounded-full" [class]="i < step() ? 'bg-primary' : 'bg-surface-3'"></span> }
            </li>
          }
        </ol>
        <div class="mt-2 hidden justify-between text-[11px] text-ink-3 sm:flex">
          @for (s of flow; track s) { <span>{{ S[s].label }}</span> }
        </div>
      }
      <div class="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-2">
        <span><span aria-hidden="true" class="icon mr-1 align-[-5px] text-[18px]! text-ink-3">local_shipping</span>{{ a.vehicule }}</span>
        <span><span aria-hidden="true" class="icon mr-1 align-[-5px] text-[18px]! text-ink-3">timer</span>Délai estimé {{ a.delaiEstimeMinutes }} min</span>
        @if (a.alerteOrigineId) { <span class="font-mono text-xs text-ink-3">Alerte {{ a.alerteOrigineId }}</span> }
      </div>
      <ng-content />
    </article>`,
})
export class AmbulanceCard {
  readonly item = input.required<InterventionAmbulance>();
  protected flow = AMBULANCE_FLOW;
  protected S = STATUT_AMBULANCE;
  protected P = PRIORITE;
  protected step = () => Math.max(0, AMBULANCE_FLOW.indexOf(this.item().statut as (typeof AMBULANCE_FLOW)[number]));
  protected done = () => this.item().statut === 'TERMINEE' || this.item().statut === 'ANNULEE';
}

@Component({
  selector: 'app-portal-emergencies',
  imports: [Empty, ErrorState, PageHeader, Skeleton, Reveal, PatientGate, AmbulanceCard],
  template: `<app-patient-gate>
    <app-page-header title="Urgences" subtitle="Interventions déclenchées automatiquement par votre télésurveillance.">
      <button class="btn btn-outline" (click)="data.reload()"><span aria-hidden="true" class="icon text-[20px]!">refresh</span>Actualiser</button>
    </app-page-header>
    <div class="mb-6 flex items-start gap-4 rounded-3xl bg-surface-2 p-5">
      <span aria-hidden="true" class="icon text-primary">info</span>
      <p class="text-sm leading-relaxed text-ink-2">En cas d’urgence vitale, appelez le <strong class="text-ink">190 (SAMU)</strong>. Lorsqu’un capteur détecte une anomalie critique, une ambulance est envoyée à votre adresse et son suivi apparaît ici.</p>
    </div>
    @if (data.loading()) {
      <app-skeleton class="h-44" />
    } @else if (data.error()) {
      <app-error [message]="data.error()!" (retry)="data.reload()" />
    } @else {
      <div class="flex flex-col gap-4">
        @for (a of data.data(); track a.id; let i = $index) {
          <app-ambulance-card [appReveal]="i" [item]="a" />
        } @empty {
          <div class="card"><app-empty icon="health_and_safety" title="Aucune intervention" text="Aucune ambulance n’a été envoyée pour vous." /></div>
        }
      </div>
    }
  </app-patient-gate>`,
})
export class PortalEmergencies {
  private api = inject(PortailApi);
  private ctx = inject(PatientContext);
  protected data = loader<InterventionAmbulance[]>(() => (this.ctx.id() ? this.api.interventionsPatient(this.ctx.id()!) : of([])), { immediate: false });
  constructor() {
    onPatient(() => this.data.reload());
  }
}
