import { ChangeDetectorRef, Component, computed, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { catchError, of } from 'rxjs';
import { PortailApi } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { ACTES_CNAM, toIsoDate } from '../../core/labels';
import { ActeCNAM, DroitsCNAM, FeuilleDeSoins, Medecin, Patient } from '../../core/models';
import { CnamApi } from '../../core/services';
import { Avatar, Badge, Empty, ErrorState, PageHeader, Skeleton, Spinner, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';

@Component({
  selector: 'app-cnam',
  imports: [DatePipe, DecimalPipe, FormsModule, Avatar, Badge, Empty, ErrorState, PageHeader, Skeleton, Spinner, Reveal],
  template: `<app-page-header title="Assurance CNAM" subtitle="Vérification des droits, feuilles de soins et historique des remboursements (service SOAP)." />

    <!-- patient picker -->
    <section appReveal class="card-soft mb-8 p-5">
      <p class="mb-3 text-xs font-medium tracking-wide text-ink-3 uppercase">Patient</p>
      @if (patients.loading()) { <app-skeleton class="h-12" /> } @else {
        <div class="flex flex-wrap gap-2">
          @for (p of patients.data() ?? []; track p.id) {
            <button class="flex h-12 items-center gap-2.5 rounded-full border pr-4 pl-1.5 text-sm transition-colors"
              [class]="patientId() === p.id ? 'border-transparent bg-primary text-on-primary' : 'border-line-strong bg-surface text-ink-2 hover:bg-surface-3 dark:bg-transparent'" (click)="choose(p)">
              <app-avatar [name]="p.prenom + ' ' + p.nom" [size]="34" />{{ p.prenom }} {{ p.nom }}<span class="font-mono text-xs opacity-70">{{ p.id }}</span>
            </button>
          }
        </div>
      }
    </section>

    @if (patient(); as p) {
      <div class="grid gap-6 lg:grid-cols-2">
        <!-- rights -->
        <section [appReveal]="1" class="card flex flex-col gap-4 p-6">
          <h2 class="flex items-center gap-2 text-lg text-ink"><span aria-hidden="true" class="icon text-primary">fact_check</span>Vérifier les droits</h2>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="field">
              <label class="label" for="vig">N° de vignette</label>
              <input id="vig" name="vig" class="input font-mono" [(ngModel)]="vignette" />
            </div>
            <div class="field">
              <label class="label" for="acte1">Code acte</label>
              <select id="acte1" name="acte1" class="input" [(ngModel)]="acteDroits">
                @for (a of actes; track a.code) { <option [value]="a.code">{{ a.code }} · {{ a.label }}</option> }
              </select>
            </div>
          </div>
          @if (droits(); as d) {
            <div appReveal class="flex items-start gap-3 rounded-2xl p-4" [class]="d.droitsValides ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger'">
              <span aria-hidden="true" class="icon text-[28px]!">{{ d.droitsValides ? 'verified' : 'gpp_bad' }}</span>
              <div><p class="text-lg">{{ d.droitsValides ? 'Droits valides' : 'Droits non valides' }}</p><p class="text-sm opacity-90">{{ d.message }} · taux {{ d.tauxRemboursement }} %</p></div>
            </div>
          }
          @if (droitsError()) { <p class="text-sm text-danger">{{ droitsError() }}</p> }
          <button class="btn btn-filled mt-auto self-start" [disabled]="busy() === 'droits'" (click)="verifier()">
            @if (busy() === 'droits') { <app-spinner [size]="18" /> }Vérifier
          </button>
        </section>

        <!-- care sheet -->
        <section [appReveal]="2" class="card flex flex-col gap-4 p-6">
          <h2 class="flex items-center gap-2 text-lg text-ink"><span aria-hidden="true" class="icon text-primary">receipt_long</span>Émettre une feuille de soins</h2>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="field">
              <label class="label" for="med">Médecin</label>
              <select id="med" name="med" class="input" [(ngModel)]="feuille.medecinId">
                @for (m of medecins.data() ?? []; track m.id) { <option [value]="m.id">Dr {{ m.nom }} · {{ m.specialite }}</option> }
              </select>
            </div>
            <div class="field">
              <label class="label" for="acte2">Acte</label>
              <select id="acte2" name="acte2" class="input" [(ngModel)]="feuille.codeActe">
                @for (a of actes; track a.code) { <option [value]="a.code">{{ a.code }} · {{ a.label }} ({{ a.taux }} %)</option> }
              </select>
            </div>
            <div class="field">
              <label class="label" for="dt">Date de l’acte</label>
              <input id="dt" name="dt" type="date" class="input" [(ngModel)]="feuille.dateActe" />
            </div>
            <div class="field">
              <label class="label" for="mt">Montant (DT)</label>
              <input id="mt" name="mt" type="number" min="0" step="0.001" class="input" [(ngModel)]="feuille.montant" />
            </div>
          </div>
          <p class="text-sm text-ink-3">Remboursement estimé : <span class="text-ink">{{ estimate() | number: '1.3-3' }} DT</span></p>
          @if (emise(); as e) {
            <div appReveal class="flex items-start gap-3 rounded-2xl bg-success-soft p-4 text-success">
              <span aria-hidden="true" class="icon text-[28px]!">task</span>
              <div><p class="text-lg">Feuille <span class="font-mono">{{ e.numeroFeuille }}</span> · {{ e.statut }}</p><p class="text-sm opacity-90">Remboursé {{ e.montantRembourse | number: '1.3-3' }} DT ({{ e.tauxRemboursement }} %)</p></div>
            </div>
          }
          @if (feuilleError()) { <p class="text-sm text-danger">{{ feuilleError() }}</p> }
          <button class="btn btn-filled mt-auto self-start" [disabled]="busy() === 'feuille' || !feuille.medecinId || !(feuille.montant > 0)" (click)="emettre()">
            @if (busy() === 'feuille') { <app-spinner [size]="18" /> }Émettre
          </button>
        </section>
      </div>

      <!-- history -->
      <section [appReveal]="3" class="card mt-6 overflow-x-auto">
        <div class="flex items-center justify-between px-6 pt-5">
          <h2 class="text-lg text-ink">Historique des actes · {{ p.prenom }} {{ p.nom }}</h2>
          <button class="btn btn-sm btn-text" (click)="historique.reload()"><span aria-hidden="true" class="icon text-[18px]!">refresh</span>Actualiser</button>
        </div>
        @if (historique.loading()) { <app-skeleton class="m-6 h-24" /> } @else if (historique.error()) { <app-error class="m-6" title="Service SOAP indisponible" [message]="historique.error()!" (retry)="historique.reload()" /> } @else {
          <table class="table mt-3">
            <thead><tr><th>Feuille</th><th>Acte</th><th>Date</th><th>Médecin</th><th class="text-right">Montant</th><th class="text-right">Taux</th><th class="text-right">Remboursé</th></tr></thead>
            <tbody>
              @for (a of historique.data(); track a.numeroFeuille) {
                <tr>
                  <td class="font-mono text-ink">{{ a.numeroFeuille }}</td><td><app-badge>{{ a.codeActe }}</app-badge></td><td>{{ a.dateActe | date: 'd MMM y' }}</td><td>{{ a.medecinId }}</td>
                  <td class="text-right">{{ a.montant | number: '1.3-3' }}</td><td class="text-right">{{ a.tauxRemboursement }} %</td><td class="text-right text-ink">{{ (a.montant * a.tauxRemboursement) / 100 | number: '1.3-3' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="7"><app-empty icon="receipt_long" title="Aucun acte" text="Les feuilles de soins émises apparaîtront ici." /></td></tr>
              }
            </tbody>
          </table>
        }
      </section>
    } @else if (!patients.loading()) {
      <div class="card"><app-empty icon="touch_app" title="Choisissez un patient" text="Sélectionnez un patient pour consulter ses droits et ses remboursements." /></div>
    }`,
})
export class Cnam {
  private api = inject(CnamApi);
  private rest = inject(PortailApi);
  protected actes = ACTES_CNAM;

  protected patients = loader<Patient[]>(() => this.rest.patients());
  protected medecins = loader<Medecin[]>(() => this.rest.medecins().pipe(catchError(() => of([] as Medecin[]))));
  protected patientId = signal<string | null>(inject(ActivatedRoute).snapshot.queryParamMap.get('patient'));
  protected patient = computed(() => (this.patients.data() ?? []).find((p) => p.id === this.patientId()) ?? null);
  protected historique = loader<ActeCNAM[]>(() => this.api.historique(this.patientId() ?? ''), { immediate: false });

  protected vignette = '';
  protected acteDroits = 'C';
  protected droits = signal<DroitsCNAM | null>(null);
  protected droitsError = signal<string | null>(null);
  protected feuille = { medecinId: '', codeActe: 'C', dateActe: toIsoDate(new Date()), montant: 45 };
  protected emise = signal<FeuilleDeSoins | null>(null);
  protected feuilleError = signal<string | null>(null);
  protected busy = signal<'droits' | 'feuille' | null>(null);

  constructor() {
    // Plain (non-signal) form fields filled asynchronously: ask for a render.
    const cdr = inject(ChangeDetectorRef);
    if (this.patientId()) {
      this.historique.reload();
      this.rest.patient(this.patientId()!).subscribe({
        next: (p) => {
          this.vignette = p.numeroVignetteCNAM ?? '';
          cdr.markForCheck();
        },
        error: () => undefined,
      });
    }
    this.rest.medecins().subscribe({
      next: (m) => {
        this.feuille.medecinId ||= m[0]?.id ?? '';
        cdr.markForCheck();
      },
      error: () => undefined,
    });
  }

  choose(p: Patient): void {
    this.patientId.set(p.id);
    this.vignette = p.numeroVignetteCNAM ?? '';
    this.droits.set(null);
    this.emise.set(null);
    this.droitsError.set(null);
    this.feuilleError.set(null);
    this.historique.reload();
  }

  estimate(): number {
    const t = ACTES_CNAM.find((a) => a.code === this.feuille.codeActe)?.taux ?? 0;
    return ((Number(this.feuille.montant) || 0) * t) / 100;
  }

  verifier(): void {
    const id = this.patientId();
    if (!id) return;
    this.busy.set('droits');
    this.droitsError.set(null);
    this.api.verifierDroits(id, this.vignette.trim(), this.acteDroits).subscribe({
      next: (d) => {
        this.droits.set(d);
        this.busy.set(null);
      },
      error: (e) => {
        this.droitsError.set(errorMessage(e));
        this.busy.set(null);
      },
    });
  }

  emettre(): void {
    const id = this.patientId();
    if (!id) return;
    this.busy.set('feuille');
    this.feuilleError.set(null);
    this.api.emettreFeuille({ patientId: id, ...this.feuille, montant: Number(this.feuille.montant) }).subscribe({
      next: (f) => {
        this.emise.set(f);
        this.busy.set(null);
        this.historique.reload();
      },
      error: (e) => {
        this.feuilleError.set(errorMessage(e));
        this.busy.set(null);
      },
    });
  }
}
