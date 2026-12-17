import { loadLanguage } from './app/services/i18n';

// Les textes doivent être prêts avant que les composants ne soient chargés.
loadLanguage()
  .then(() => import('./bootstrap'))
  .catch((err) => console.error(err));
