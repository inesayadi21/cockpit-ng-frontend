import { connect } from './app/services/api';
import { loadLanguage } from './app/services/i18n';
import { applyTheme } from './app/services/theme';

applyTheme();

// Les textes (et les données du serveur, s'il y en a un) doivent être prêts avant que les composants ne soient chargés.
Promise.all([loadLanguage(), connect()])
  .then(() => import('./bootstrap'))
  .catch((err) => console.error(err));
