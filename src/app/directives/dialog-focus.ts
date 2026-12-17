import { afterNextRender, Directive, ElementRef, inject, OnDestroy } from '@angular/core';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * À poser sur une fenêtre modale (`role="dialog"`). Règle d'accessibilité d'une fenêtre modale :
 * - à l'ouverture, le focus clavier entre dans la fenêtre (premier champ, sinon premier bouton) ;
 * - Tab tourne à l'intérieur au lieu de partir sur la page cachée derrière ;
 * - à la fermeture, le focus revient là où il était (souvent le bouton qui l'a ouverte).
 */
@Directive({
  selector: '[appDialogFocus]',
  host: { '(keydown.tab)': 'loop($event)', '(keydown.shift.tab)': 'loop($event)' },
})
export class DialogFocus implements OnDestroy {
  private host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Élément qui avait le focus avant l'ouverture */
  private previous = document.activeElement as HTMLElement | null;

  constructor() {
    afterNextRender(() => {
      const field = this.host.querySelector<HTMLElement>(
        'input:checked, input:not([type=radio]):not([type=checkbox]):not([disabled]), select:not([disabled]), textarea:not([disabled])',
      );
      (field ?? this.focusable()[0] ?? this.host).focus();
    });
  }

  private focusable(): HTMLElement[] {
    // checkVisibility() écarte ce qui est masqué (display: none) ; absent de l'environnement de test, on garde tout
    return [...this.host.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.checkVisibility?.() ?? true);
  }

  loop(event: Event): void {
    const all = this.focusable();
    if (!all.length) return;
    const first = all[0];
    const last = all[all.length - 1];
    const back = (event as KeyboardEvent).shiftKey;
    if (back && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!back && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  ngOnDestroy(): void {
    // Si l'élément d'origine a disparu entre-temps (menu refermé), le navigateur garde le focus sur la page
    if (this.previous?.isConnected) this.previous.focus();
  }
}
