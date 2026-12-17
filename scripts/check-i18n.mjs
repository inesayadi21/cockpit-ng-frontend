// Vérifie que chaque texte marqué dans le code existe dans chaque dictionnaire : `npm run i18n`
import { globSync, readFileSync } from 'node:fs';

const unescape = (s) => s.replace(/\\(.)/g, '$1');
const readDictionary = (language) =>
  new Set(
    [...readFileSync(`src/app/services/i18n-${language}.ts`, 'utf8')
      .matchAll(/^ {2}(?:'([^']*)'|"((?:[^"\\]|\\.)*)"): /gm)]
      .map((m) => m[1] ?? unescape(m[2])),
  );

// Exemples de saisie volontairement identiques dans toutes les langues
const same = new Set(['Validée, En attente', '[Montant TTC] - [Montant payé]']);
const patterns = [/'((?:[^'\\\n]|\\.)*)'\s*\|\s*t\b/g, /(?<![\w.$])t\(\s*'((?:[^'\\]|\\.)*)'/g, /plural(?:: |\([^']*)'(\w+)'/g];

const used = new Map();
for (const file of globSync('src/app/**/*.{html,ts}')) {
  if (/i18n|\.spec\./.test(file)) continue;
  const source = readFileSync(file, 'utf8');
  for (const pattern of patterns) {
    for (const [, raw] of source.matchAll(pattern)) {
      const key = unescape(raw);
      if (!same.has(key)) used.set(key, file);
    }
  }
}

const dictionaries = { en: readDictionary('en'), ar: readDictionary('ar') };
// Un texte choisi dynamiquement échappe à la recherche : les dictionnaires doivent aussi se valoir entre eux
for (const dictionary of Object.values(dictionaries)) {
  for (const key of dictionary) if (!used.has(key)) used.set(key, 'autre dictionnaire');
}
for (const [language, dictionary] of Object.entries(dictionaries)) {
  const missing = [...used].filter(([key]) => !dictionary.has(key));
  for (const [key, file] of missing) console.error(`${language} · ${file} : « ${key} »`);
  console.log(`${language} : ${missing.length ? missing.length + ' texte(s) sans traduction' : 'traduction complète'} (${dictionary.size} textes).`);
  if (missing.length) process.exitCode = 1;
}
