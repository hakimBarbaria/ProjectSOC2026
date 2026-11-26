import { Component, inject, signal } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { SystemApi } from '../../core/api.service';
import { errorMessage } from '../../core/http';
import { Badge, ErrorState, PageHeader, Skeleton, loader } from '../../shared/ui';
import { Reveal } from '../../shared/motion';

interface Check {
  name: string;
  protocol: string;
  port: string;
  icon: string;
  url: string;
  method?: 'POST';
  body?: unknown;
  state: 'pending' | 'up' | 'down';
  ms?: number;
  error?: string;
}

const CHECKS: Omit<Check, 'state'>[] = [
  { name: 'Patients & CNAM', protocol: 'SOAP', port: '8081', icon: 'verified_user', url: '/ws/patients.wsdl' },
  { name: 'Portail patient', protocol: 'REST', port: '8082', icon: 'api', url: '/api/medecins' },
  { name: 'Tableau de bord', protocol: 'GraphQL', port: '8083', icon: 'hub', url: '/graphql', method: 'POST', body: { query: '{ services }' } },
  { name: 'Télémétrie', protocol: 'gRPC + SSE', port: '50051 / 8084', icon: 'sensors', url: '/api/telemetrie/seuils' },
  { name: 'Orchestrateur', protocol: 'Node.js', port: '8085', icon: 'account_tree', url: '/api/interventions' },
];

@Component({
  selector: 'app-system',
  imports: [Badge, ErrorState, PageHeader, Skeleton, Reveal],
  template: `<app-page-header title="État du système" subtitle="Disponibilité des micro-services à travers la passerelle (Spring Cloud Gateway, port 8080).">
      <button class="btn btn-outline" (click)="run()"><span aria-hidden="true" class="icon text-[20px]!">refresh</span>Relancer les tests</button>
    </app-page-header>

    <section appReveal class="card-soft mb-8 flex flex-wrap items-center gap-5 p-6">
      <span class="flex size-14 items-center justify-center rounded-2xl bg-primary text-on-primary"><span aria-hidden="true" class="icon text-[28px]!">router</span></span>
      <div class="min-w-0 flex-1">
        <p class="text-lg text-ink">API Gateway</p>
        <p class="text-sm text-ink-3">Point d’entrée unique · validation JWT Keycloak · CORS</p>
      </div>
      @if (health.loading()) { <app-skeleton class="h-6 w-20" /> } @else {
        <app-badge [tone]="health.data() === 'UP' ? 'success' : 'danger'" [icon]="health.data() === 'UP' ? 'check_circle' : 'error'">{{ health.data() ?? 'DOWN' }}</app-badge>
      }
    </section>

    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      @for (c of checks(); track c.name; let i = $index) {
        <article [appReveal]="i" class="card flex flex-col gap-4 p-5">
          <div class="flex items-center gap-3">
            <span class="flex size-11 items-center justify-center rounded-full bg-surface-2 text-primary"><span aria-hidden="true" class="icon">{{ c.icon }}</span></span>
            <div class="min-w-0 flex-1"><p class="text-[15px] text-ink">{{ c.name }}</p><p class="text-xs text-ink-3">{{ c.protocol }} · port {{ c.port }}</p></div>
            @switch (c.state) {
              @case ('pending') { <app-badge icon="hourglass_top">Test…</app-badge> }
              @case ('up') { <app-badge tone="success" icon="check_circle">{{ c.ms }} ms</app-badge> }
              @case ('down') { <app-badge tone="danger" icon="error">Hors ligne</app-badge> }
            }
          </div>
          <p class="truncate font-mono text-xs text-ink-3">{{ c.method ?? 'GET' }} {{ c.url }}</p>
          @if (c.error) { <p class="text-xs text-danger">{{ c.error }}</p> }
        </article>
      }
    </div>

    <h2 class="mt-10 mb-4 text-lg text-ink">Routes de la passerelle</h2>
    @if (routes.loading()) { <app-skeleton class="h-40" /> } @else if (routes.error()) { <app-error [message]="routes.error()!" (retry)="routes.reload()" /> } @else {
      <div class="card overflow-x-auto">
        <table class="table">
          <thead><tr><th>Route</th><th>Ordre</th><th>Prédicat</th><th>Destination</th></tr></thead>
          <tbody>
            @for (r of routes.data(); track r.route_id) {
              <tr><td class="font-mono text-ink">{{ r.route_id }}</td><td>{{ r.order }}</td><td class="font-mono text-xs">{{ r.predicate }}</td><td class="font-mono text-xs">{{ r.uri }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    }`,
})
export class SystemStatus {
  private api = inject(SystemApi);
  protected health = loader<string>(() => this.api.health().pipe(map((h) => h.status), catchError(() => of('DOWN'))));
  protected routes = loader(() => this.api.routes());
  protected checks = signal<Check[]>(CHECKS.map((c) => ({ ...c, state: 'pending' })));

  constructor() {
    this.run();
  }

  run(): void {
    this.health.reload();
    this.checks.set(CHECKS.map((c) => ({ ...c, state: 'pending' })));
    for (const c of CHECKS) {
      this.api.ping(c.url, c.method ? { method: c.method, body: c.body } : undefined).subscribe({
        next: (ms) => this.patch(c.name, { state: 'up', ms }),
        error: (e) => this.patch(c.name, { state: 'down', error: errorMessage(e) }),
      });
    }
  }

  private patch(name: string, p: Partial<Check>): void {
    this.checks.update((l) => l.map((c) => (c.name === name ? { ...c, ...p } : c)));
  }
}
