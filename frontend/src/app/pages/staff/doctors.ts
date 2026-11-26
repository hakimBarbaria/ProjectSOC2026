import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PortailApi } from '../../core/api.service';
import { toIsoDate } from '../../core/labels';
import { Creneau, Medecin } from '../../core/models';
import { Avatar, Empty, ErrorState, PageHeader, Skeleton, loader } from '../../shared/ui';
import { Lift, Reveal } from '../../shared/motion';
import { forkJoin, map } from 'rxjs';

@Component({
  selector: 'app-doctors',
  imports: [DatePipe, RouterLink, Avatar, Empty, ErrorState, PageHeader, Skeleton, Lift, Reveal],
  template: `<app-page-header title="Médecins & créneaux" subtitle="Équipe médicale et occupation des plannings sur la journée choisie." />

    @if (medecins.loading()) {
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">@for (i of [1, 2, 3, 4]; track i) { <app-skeleton class="h-36 rounded-3xl!" /> }</div>
    } @else if (medecins.error()) {
      <app-error [message]="medecins.error()!" (retry)="medecins.reload()" />
    } @else {
      <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        @for (m of medecins.data(); track m.id; let i = $index) {
          <button [appReveal]="i" appLift class="card card-hover flex flex-col items-start gap-4 p-5 text-left" [class.border-primary]="selected() === m.id" [class.bg-primary-soft]="selected() === m.id" (click)="selected.set(m.id)">
            <div class="flex w-full items-center gap-3">
              <app-avatar [name]="m.prenom + ' ' + m.nom" [size]="48" />
              <div class="min-w-0 flex-1"><p class="truncate text-[17px] text-ink">Dr {{ m.prenom }} {{ m.nom }}</p><p class="truncate text-sm text-ink-3">{{ m.specialite }}</p></div>
            </div>
            <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
              <span><span aria-hidden="true" class="icon mr-1 align-[-4px] text-[16px]! text-ink-3">local_hospital</span>{{ m.service }}</span>
              <span><span aria-hidden="true" class="icon mr-1 align-[-4px] text-[16px]! text-ink-3">call</span>{{ m.telephone }}</span>
            </div>
          </button>
        }
      </div>

      <section class="mt-10">
        <div class="mb-4 flex flex-wrap items-center gap-3">
          <h2 class="mr-auto text-[22px] text-ink">Planning{{ doctor() ? ' — Dr ' + doctor()!.nom : '' }}</h2>
          <button class="btn-icon" aria-label="Jour précédent" (click)="shift(-1)"><span aria-hidden="true" class="icon">chevron_left</span></button>
          <input type="date" class="input h-10! w-44" [value]="date()" (change)="date.set($any($event.target).value)" aria-label="Date" />
          <button class="btn-icon" aria-label="Jour suivant" (click)="shift(1)"><span aria-hidden="true" class="icon">chevron_right</span></button>
          <button class="btn btn-sm btn-outline" (click)="date.set(today)">Aujourd’hui</button>
        </div>
        @if (slots.loading()) {
          <app-skeleton class="h-40" />
        } @else if (slots.error()) {
          <app-error [message]="slots.error()!" (retry)="slots.reload()" />
        } @else {
          @let s = slots.data() ?? [];
          <div class="mb-4 flex flex-wrap gap-4 text-sm text-ink-2">
            <span class="flex items-center gap-2"><span class="size-3 rounded bg-primary-soft"></span>Libre ({{ free() }})</span>
            <span class="flex items-center gap-2"><span class="size-3 rounded bg-surface-3"></span>Réservé ({{ s.length - free() }})</span>
            @if (s.length) { <span class="ml-auto text-ink-3">Taux d’occupation {{ (((s.length - free()) / s.length) * 100).toFixed(0) }} %</span> }
          </div>
          <div class="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
            @for (c of s; track c.id; let i = $index) {
              @if (c.disponible) {
                <a [appReveal]="i" routerLink="/console/rendez-vous/nouveau" [queryParams]="{ medecin: c.medecin.id, date: date() }" class="flex flex-col rounded-2xl bg-primary-soft px-3 py-2.5 text-on-primary-soft transition-shadow hover:shadow-card">
                  <span class="font-mono text-sm">{{ c.debut | date: 'HH:mm' }}</span><span class="text-[11px] opacity-80">Libre{{ c.urgence ? ' · urgence' : '' }}</span>
                </a>
              } @else {
                <div [appReveal]="i" class="flex flex-col rounded-2xl bg-surface-3 px-3 py-2.5 text-ink-3">
                  <span class="font-mono text-sm">{{ c.debut | date: 'HH:mm' }}</span><span class="text-[11px]">Réservé</span>
                </div>
              }
            } @empty {
              <div class="card col-span-full"><app-empty icon="event_busy" title="Pas de consultation ce jour" text="Ce médecin ne consulte pas à cette date." /></div>
            }
          </div>
        }
      </section>
    }`,
})
export class Doctors {
  private api = inject(PortailApi);
  protected today = toIsoDate(new Date());
  protected medecins = loader<Medecin[]>(() => this.api.medecins());
  protected selected = signal<string | null>(null);
  protected date = signal(this.today);
  protected doctor = computed(() => (this.medecins.data() ?? []).find((m) => m.id === this.selected()) ?? null);
  /** Free and booked slots of the chosen doctor and day, merged and sorted. */
  protected slots = loader<Creneau[]>(
    () => {
      const q = { medecinId: this.selected() ?? undefined, date: this.date() };
      return forkJoin([this.api.creneaux({ ...q, disponible: true }), this.api.creneaux({ ...q, disponible: false })]).pipe(
        map(([free, booked]) => [...free, ...booked].sort((a, b) => a.debut.localeCompare(b.debut))),
      );
    },
    { immediate: false },
  );
  protected free = computed(() => (this.slots.data() ?? []).filter((c) => c.disponible).length);

  constructor() {
    effect(() => {
      const list = this.medecins.data();
      if (list?.length && !this.selected()) untracked(() => this.selected.set(list[0].id));
    });
    effect(() => {
      this.selected();
      this.date();
      if (this.selected()) untracked(() => this.slots.reload());
    });
  }

  shift(days: number): void {
    const d = new Date(this.date() + 'T12:00:00');
    d.setDate(d.getDate() + days);
    this.date.set(toIsoDate(d));
  }
}
