export type FieldType = 'text' | 'number' | 'date';

export interface CatalogField { key: string; label: string; type: FieldType; }
export interface CatalogSource {
  name: string;
  provider: 'ProgesCode' | 'HealthPilot';
  description: string;
  fields: CatalogField[];
}

export const CATALOG: CatalogSource[] = [
  { name: 'Factures', provider: 'ProgesCode', description: 'Factures clients émises', fields: [
    { key: 'numero', label: 'Numéro', type: 'text' },
    { key: 'client', label: 'Client', type: 'text' },
    { key: 'date', label: 'Date facture', type: 'date' },
    { key: 'ht', label: 'Montant HT', type: 'number' },
    { key: 'tva', label: 'TVA', type: 'number' },
    { key: 'ttc', label: 'Montant TTC', type: 'number' },
    { key: 'statut', label: 'Statut', type: 'text' },
    { key: 'echeance', label: 'Échéance', type: 'date' },
  ] },
  { name: 'Clients', provider: 'ProgesCode', description: 'Référentiel clients', fields: [
    { key: 'client', label: 'Raison sociale', type: 'text' },
    { key: 'secteur', label: 'Secteur', type: 'text' },
    { key: 'ville', label: 'Ville', type: 'text' },
    { key: 'encours', label: 'Encours', type: 'number' },
    { key: 'creation', label: 'Date de création', type: 'date' },
    { key: 'statut', label: 'Statut', type: 'text' },
  ] },
  { name: 'Paiements', provider: 'ProgesCode', description: 'Encaissements et règlements', fields: [
    { key: 'reference', label: 'Référence', type: 'text' },
    { key: 'client', label: 'Client', type: 'text' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'montant', label: 'Montant', type: 'number' },
    { key: 'mode', label: 'Mode de règlement', type: 'text' },
    { key: 'numero', label: 'Facture liée', type: 'text' },
    { key: 'statut', label: 'Statut', type: 'text' },
  ] },
  { name: 'Rendez-vous', provider: 'HealthPilot', description: 'Planning des rendez-vous', fields: [
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'patient', label: 'Patient', type: 'text' },
    { key: 'praticien', label: 'Praticien', type: 'text' },
    { key: 'acte', label: 'Acte', type: 'text' },
    { key: 'montant', label: 'Montant', type: 'number' },
    { key: 'statut', label: 'Statut', type: 'text' },
  ] },
];

const POOLS: Record<string, string[]> = {
  client: ['STEG Services', 'Clinique Les Oliviers', 'Délice Holding', 'Tunisie Telecom', 'Poulina', 'Ooredoo', 'Vermeg', 'Monoprix'],
  secteur: ['Énergie', 'Santé', 'Agroalimentaire', 'Télécoms', 'Services', 'Distribution'],
  ville: ['Tunis', 'Sfax', 'Sousse', 'Bizerte', 'Nabeul'],
  statut: ['Validée', 'En attente', 'Annulée', 'Payée'],
  mode: ['Virement', 'Chèque', 'Espèces', 'Carte'],
  patient: ['Sami Trabelsi', 'Leila Mansour', 'Omar Jebali', 'Rim Gharbi', 'Hatem Dridi'],
  praticien: ['Dr Karim Jelassi', 'Dr Nour Ben Salah', 'Dr Hela Mejri'],
  acte: ['Détartrage', 'Extraction', 'Consultation', 'Dévitalisation', 'Radiographie'],
};

/** Valeur factice et déterministe pour l'aperçu. */
export function sampleValue(f: CatalogField, i: number): string | number {
  if (f.type === 'number') return 200 + ((i * 7919 + f.key.length * 331) % 9000);
  if (f.type === 'date') {
    return `${String(1 + ((i * 3) % 28)).padStart(2, '0')}/${String(1 + (i % 12)).padStart(2, '0')}/2026`;
  }
  if (f.key === 'numero') return `FAC-2026-${100 + i}`;
  if (f.key === 'reference') return `PAY-${500 + i}`;
  const pool = POOLS[f.key];
  return pool ? pool[i % pool.length] : `${f.label} ${i + 1}`;
}