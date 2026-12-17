/**
 * Texte enrichi du widget « Texte » : une notation très simple, transformée en morceaux typés.
 * On ne fabrique jamais de HTML à partir du texte saisi : aucun script ne peut donc s'y glisser.
 *
 *   # Titre · **gras** · *italique* · {rouge:texte} · - élément de liste · [libellé](https://…)
 */
export interface TextSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  href?: string;
}
export interface TextBlock {
  type: 'title' | 'paragraph' | 'list';
  lines: TextSpan[][];
}

export const TEXT_COLORS: Record<string, string> = {
  bleu: '#2563eb', vert: '#15803d', orange: '#b45309', rouge: '#dc2626', gris: '#6b7280',
};

const MARK = /\*\*(.+?)\*\*|\*(.+?)\*|\{(bleu|vert|orange|rouge|gris):(.+?)\}|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/;

function parseLine(text: string, style: Omit<TextSpan, 'text'> = {}): TextSpan[] {
  const m = MARK.exec(text);
  if (!m) return text ? [{ text, ...style }] : [];
  const [all, bold, italic, color, colored, label, href] = m;
  const inner =
    bold !== undefined ? parseLine(bold, { ...style, bold: true })
    : italic !== undefined ? parseLine(italic, { ...style, italic: true })
    : color !== undefined ? parseLine(colored, { ...style, color: TEXT_COLORS[color] })
    : [{ text: label, ...style, href }];
  return [
    ...(m.index ? [{ text: text.slice(0, m.index), ...style }] : []),
    ...inner,
    ...parseLine(text.slice(m.index + all.length), style),
  ];
}

export function parseRichText(text: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  for (const line of text.split('\n')) {
    const [, mark, content] = /^(#|-)\s+(.*)$/.exec(line) ?? [null, '', line];
    const type = mark === '#' ? 'title' : mark === '-' ? 'list' : 'paragraph';
    const last = blocks.at(-1);
    if (type === 'list' && last?.type === 'list') last.lines.push(parseLine(content));
    else blocks.push({ type, lines: [parseLine(content)] });
  }
  return blocks;
}
