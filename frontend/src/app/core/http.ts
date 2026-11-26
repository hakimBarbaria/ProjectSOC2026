import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { PROTECTED_PREFIXES } from './config';
import { Role } from './models';

/** Adds the Keycloak bearer token to gateway calls; a 401 ends the session. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!PROTECTED_PREFIXES.some((p) => req.url.startsWith(p))) return next(req);
  const auth = inject(AuthService);
  const router = inject(Router);
  return from(auth.validToken()).pipe(
    switchMap((token) => next(token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req)),
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        void auth.logout().then(() => router.navigate(['/connexion'], { queryParams: { expire: 1 } }));
      }
      return throwError(() => err);
    }),
  );
};

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? true : inject(Router).createUrlTree(['/connexion'], { queryParams: { retour: state.url } });
};

export const roleGuard =
  (...roles: Role[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    if (!auth.isAuthenticated()) return inject(Router).createUrlTree(['/connexion']);
    return auth.hasAnyRole(...roles) ? true : inject(Router).createUrlTree([auth.homePath()]);
  };

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree([auth.homePath()]) : true;
};

/** Human-readable message from any backend error (RFC 7807, GraphQL, network...). */
export function errorMessage(err: unknown, fallback = 'Une erreur est survenue.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Service injoignable. Vérifiez que la passerelle est démarrée.';
    if (err.status === 403) return "Accès refusé : votre rôle ne permet pas cette action.";
    const body = err.error;
    if (body && typeof body === 'object') {
      const errs = (body as { erreurs?: Record<string, string> }).erreurs;
      if (errs && Object.keys(errs).length) return Object.entries(errs).map(([k, v]) => `${k} : ${v}`).join(' · ');
      const d = (body as { detail?: string; erreur?: string; message?: string }).detail ?? (body as { erreur?: string }).erreur ?? (body as { message?: string }).message;
      if (d) return d;
    }
    if (err.status === 502 || err.status === 503 || err.status === 504) return 'Service temporairement indisponible.';
    return `${fallback} (HTTP ${err.status})`;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

/** Field-level validation errors from a 400 ProblemDetail. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object') {
    return (err.error as { erreurs?: Record<string, string> }).erreurs ?? {};
  }
  return {};
}
