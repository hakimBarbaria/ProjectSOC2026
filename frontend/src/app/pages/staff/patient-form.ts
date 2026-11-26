import { Component, effect, inject, input, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PortailApi } from '../../core/api.service';
import { errorMessage, fieldErrors } from '../../core/http';
import { Patient, PatientRequest } from '../../core/models';
import { ToastService } from '../../core/ui.service';
import { Dialog, Spinner } from '../../shared/ui';

const empty = (): PatientRequest & { id: string } => ({
  id: '',
  nom: '',
  prenom: '',
  dateNaissance: '',
  sexe: 'M',
  cin: '',
  numeroVignetteCNAM: '',
  groupeSanguin: '',
  allergies: '',
  coordonnees: { email: '', telephone: '', adresse: '', ville: '', codePostal: '' },
  contactUrgence: { nom: '', telephone: '' },
});

/** Create (POST) or fully update (PUT) a patient record. */
@Component({
  selector: 'app-patient-form',
  imports: [FormsModule, Dialog, Spinner],
  template: `<app-dialog [(open)]="open" [title]="patient() ? 'Modifier le dossier' : 'Nouveau patient'" [icon]="patient() ? 'edit' : 'person_add'" [width]="720"
      [subtitle]="patient() ? patient()!.prenom + ' ' + patient()!.nom + ' · ' + patient()!.id : 'Les champs marqués * sont obligatoires.'">
    <form id="patient-form" class="flex flex-col gap-6 pb-2" (ngSubmit)="save()">
      <fieldset class="grid gap-4 sm:grid-cols-2">
        <legend class="mb-3 text-sm font-medium text-primary">Identité</legend>
        @if (!patient()) {
          <div class="field">
            <label class="label" for="pf-id">N° de dossier *</label>
            <input id="pf-id" name="id" class="input font-mono" placeholder="P005" [class.is-invalid]="err('id')" [(ngModel)]="f.id" />
            @if (err('id'); as e) { <span class="error-text">{{ e }}</span> } @else { <span class="hint">Format P001</span> }
          </div>
        }
        <div class="field">
          <label class="label" for="pf-sexe">Sexe *</label>
          <div class="flex gap-2">
            @for (s of [{ v: 'M', l: 'Homme' }, { v: 'F', l: 'Femme' }]; track s.v) {
              <button type="button" class="chip h-12! flex-1 justify-center rounded-xl!" [attr.aria-pressed]="f.sexe === s.v" (click)="f.sexe = $any(s.v)">{{ s.l }}</button>
            }
          </div>
        </div>
        <div class="field">
          <label class="label" for="pf-prenom">Prénom *</label>
          <input id="pf-prenom" name="prenom" class="input" [class.is-invalid]="err('prenom')" [(ngModel)]="f.prenom" />
          @if (err('prenom'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
        <div class="field">
          <label class="label" for="pf-nom">Nom *</label>
          <input id="pf-nom" name="nom" class="input" [class.is-invalid]="err('nom')" [(ngModel)]="f.nom" />
          @if (err('nom'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
        <div class="field">
          <label class="label" for="pf-dn">Date de naissance *</label>
          <input id="pf-dn" name="dn" type="date" class="input" [class.is-invalid]="err('dateNaissance')" [(ngModel)]="f.dateNaissance" />
          @if (err('dateNaissance'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
        <div class="field">
          <label class="label" for="pf-cin">CIN</label>
          <input id="pf-cin" name="cin" class="input font-mono" maxlength="8" inputmode="numeric" placeholder="8 chiffres" [class.is-invalid]="err('cin')" [(ngModel)]="f.cin" />
          @if (err('cin'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
      </fieldset>

      <fieldset class="grid gap-4 sm:grid-cols-3">
        <legend class="mb-3 text-sm font-medium text-primary">Médical</legend>
        <div class="field">
          <label class="label" for="pf-cnam">Vignette CNAM</label>
          <input id="pf-cnam" name="cnam" class="input font-mono" placeholder="CNAM-123456" [class.is-invalid]="err('numeroVignetteCNAM')" [(ngModel)]="f.numeroVignetteCNAM" />
          @if (err('numeroVignetteCNAM'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
        <div class="field">
          <label class="label" for="pf-gs">Groupe sanguin</label>
          <select id="pf-gs" name="gs" class="input" [(ngModel)]="f.groupeSanguin">
            <option value="">—</option>
            @for (g of groupes; track g) { <option [value]="g">{{ g }}</option> }
          </select>
        </div>
        <div class="field">
          <label class="label" for="pf-al">Allergies</label>
          <input id="pf-al" name="al" class="input" [(ngModel)]="f.allergies" />
        </div>
      </fieldset>

      <fieldset class="grid gap-4 sm:grid-cols-2">
        <legend class="mb-3 text-sm font-medium text-primary">Coordonnées</legend>
        <div class="field">
          <label class="label" for="pf-em">E-mail</label>
          <input id="pf-em" name="em" type="email" class="input" [class.is-invalid]="err('coordonnees.email')" [(ngModel)]="f.coordonnees!.email" />
          @if (err('coordonnees.email'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
        <div class="field">
          <label class="label" for="pf-tel">Téléphone</label>
          <input id="pf-tel" name="tel" class="input" placeholder="+21698123456" [class.is-invalid]="err('coordonnees.telephone')" [(ngModel)]="f.coordonnees!.telephone" />
          @if (err('coordonnees.telephone'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
        <div class="field sm:col-span-2">
          <label class="label" for="pf-adr">Adresse</label>
          <input id="pf-adr" name="adr" class="input" [(ngModel)]="f.coordonnees!.adresse" />
        </div>
        <div class="field">
          <label class="label" for="pf-v">Ville</label>
          <input id="pf-v" name="v" class="input" [(ngModel)]="f.coordonnees!.ville" />
        </div>
        <div class="field">
          <label class="label" for="pf-cp">Code postal</label>
          <input id="pf-cp" name="cp" class="input" maxlength="4" [class.is-invalid]="err('coordonnees.codePostal')" [(ngModel)]="f.coordonnees!.codePostal" />
          @if (err('coordonnees.codePostal'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
        <div class="field">
          <label class="label" for="pf-cun">Contact d’urgence</label>
          <input id="pf-cun" name="cun" class="input" placeholder="Nom complet" [(ngModel)]="f.contactUrgence!.nom" />
        </div>
        <div class="field">
          <label class="label" for="pf-cut">Téléphone du contact</label>
          <input id="pf-cut" name="cut" class="input" [class.is-invalid]="err('contactUrgence.telephone')" [(ngModel)]="f.contactUrgence!.telephone" />
          @if (err('contactUrgence.telephone'); as e) { <span class="error-text">{{ e }}</span> }
        </div>
      </fieldset>
      @if (message()) { <p class="flex items-center gap-2 text-sm text-danger" role="alert"><span aria-hidden="true" class="icon text-[18px]!">error</span>{{ message() }}</p> }
    </form>
    <ng-container actions>
      <button class="btn btn-text" (click)="open.set(false)">Annuler</button>
      <button class="btn btn-filled" type="submit" form="patient-form" [disabled]="saving()">
        @if (saving()) { <app-spinner [size]="18" /> }{{ patient() ? 'Enregistrer' : 'Créer le dossier' }}
      </button>
    </ng-container>
  </app-dialog>`,
})
export class PatientForm {
  readonly open = model(false);
  readonly patient = input<Patient | null>(null);
  readonly saved = output<Patient>();
  private api = inject(PortailApi);
  private toast = inject(ToastService);

  protected groupes = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
  protected f = empty();
  protected saving = signal(false);
  protected errors = signal<Record<string, string>>({});
  protected message = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (!this.open()) return;
      const p = this.patient();
      this.errors.set({});
      this.message.set(null);
      this.f = p
        ? {
            ...empty(),
            ...p,
            id: p.id,
            dateNaissance: p.dateNaissance ?? '',
            sexe: p.sexe ?? 'M',
            coordonnees: { ...empty().coordonnees, ...(p.coordonnees ?? {}) },
            contactUrgence: { ...empty().contactUrgence, ...(p.contactUrgence ?? {}) },
          }
        : empty();
    });
  }

  err(k: string): string | undefined {
    return this.errors()[k];
  }

  save(): void {
    const t = (v?: string | null) => (v ?? '').trim() || null;
    const body: PatientRequest = {
      nom: this.f.nom.trim(),
      prenom: this.f.prenom.trim(),
      dateNaissance: this.f.dateNaissance,
      sexe: this.f.sexe,
      cin: t(this.f.cin),
      numeroVignetteCNAM: t(this.f.numeroVignetteCNAM),
      groupeSanguin: t(this.f.groupeSanguin),
      allergies: t(this.f.allergies),
      coordonnees: Object.fromEntries(Object.entries(this.f.coordonnees ?? {}).map(([k, v]) => [k, t(v as string)])),
      contactUrgence: Object.fromEntries(Object.entries(this.f.contactUrgence ?? {}).map(([k, v]) => [k, t(v as string)])),
    };
    const p = this.patient();
    if (!p) body.id = this.f.id.trim().toUpperCase();
    this.saving.set(true);
    this.errors.set({});
    this.message.set(null);
    (p ? this.api.modifierPatient(p.id, body) : this.api.creerPatient(body)).subscribe({
      next: (r) => {
        this.saving.set(false);
        this.open.set(false);
        this.toast.success(p ? 'Dossier mis à jour' : `Dossier ${r.id} créé`);
        this.saved.emit(r);
      },
      error: (e) => {
        this.saving.set(false);
        this.errors.set(fieldErrors(e));
        this.message.set(errorMessage(e));
      },
    });
  }
}
