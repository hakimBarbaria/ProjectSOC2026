import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastService } from './core/ui.service';
import { ConfirmHost } from './shared/ui';
import { Reveal } from './shared/motion';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ConfirmHost, Reveal],
  template: `
    <router-outlet />
    <app-confirm-host />
    <div class="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex flex-col items-center gap-2 p-4 sm:items-start sm:p-6" aria-live="polite">
      @for (t of toast.toasts(); track t.id) {
        <div appReveal [revealY]="24" class="pointer-events-auto flex max-w-[min(560px,100%)] min-w-[280px] items-center gap-3 rounded-xl bg-[#303030] py-3 pr-2 pl-4 text-sm text-[#f2f2f2] shadow-2xl dark:bg-[#e3e3e3] dark:text-[#1f1f1f]">
          <span aria-hidden="true" class="icon text-[20px]!" [class.text-[#6dd58c]]="t.tone === 'success'" [class.text-[#f2b8b5]]="t.tone === 'error'">{{ t.tone === 'success' ? 'check_circle' : t.tone === 'error' ? 'error' : 'info' }}</span>
          <span class="min-w-0 flex-1">{{ t.message }}</span>
          @if (t.action) {
            <button class="btn btn-sm text-[#a8c7fa]! hover:bg-white/10 dark:text-[#0b57d0]!" (click)="t.action.run(); toast.dismiss(t.id)">{{ t.action.label }}</button>
          }
          <button class="btn-icon size-8! text-current!" aria-label="Fermer" (click)="toast.dismiss(t.id)"><span aria-hidden="true" class="icon text-[18px]!">close</span></button>
        </div>
      }
    </div>
  `,
})
export class App {
  protected toast = inject(ToastService);
}
