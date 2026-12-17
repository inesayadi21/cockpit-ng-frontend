import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DialogFocus } from './dialog-focus';

@Component({
  imports: [DialogFocus],
  template: `
    <button id="ouvrir" (click)="open.set(true)">Ouvrir</button>
    @if (open()) {
      <div appDialogFocus role="dialog">
        <button id="fermer">✕</button>
        <input id="nom" />
        <button id="valider">Valider</button>
      </div>
    }
  `,
})
class Host {
  open = signal(false);
}

describe('DialogFocus', () => {
  it('entre dans la fenêtre, y fait tourner Tab, puis rend le focus', async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const $ = (id: string) => fixture.nativeElement.querySelector('#' + id) as HTMLElement;

    $('ouvrir').focus();
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('nom'); // le premier champ, pas la croix

    const tab = (shiftKey = false) =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));
    $('valider').focus();
    tab();
    expect(document.activeElement?.id).toBe('fermer'); // après le dernier, on revient au premier
    tab(true);
    expect(document.activeElement?.id).toBe('valider'); // et dans l'autre sens

    fixture.componentInstance.open.set(false);
    await fixture.whenStable();
    expect(document.activeElement?.id).toBe('ouvrir');
    fixture.nativeElement.remove();
  });
});
