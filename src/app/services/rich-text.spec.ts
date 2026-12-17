import { parseRichText, TEXT_COLORS } from './rich-text';

describe('Texte enrichi', () => {
  it('reconnaît titre, gras, italique, couleur et liste', () => {
    expect(parseRichText('# Titre\nTexte **gras** et *italique*\n- {rouge:un}\n- deux')).toEqual([
      { type: 'title', lines: [[{ text: 'Titre' }]] },
      {
        type: 'paragraph',
        lines: [[{ text: 'Texte ' }, { text: 'gras', bold: true }, { text: ' et ' }, { text: 'italique', italic: true }]],
      },
      { type: 'list', lines: [[{ text: 'un', color: TEXT_COLORS['rouge'] }], [{ text: 'deux' }]] },
    ]);
  });

  it('n’accepte que les liens http(s)', () => {
    expect(parseRichText('[site](https://exemple.tn)')[0].lines[0]).toEqual([{ text: 'site', href: 'https://exemple.tn' }]);
    expect(parseRichText('[piège](javascript:alert(1))')[0].lines[0].some((s) => s.href)).toBe(false);
  });

  it('laisse un texte ordinaire intact, y compris le HTML', () => {
    expect(parseRichText('<b>2 * 3</b>')[0].lines[0]).toEqual([{ text: '<b>2 * 3</b>' }]);
  });
});
