// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen, keyed by the
// action `key` declared in the manifest `actions` field. The resolved
// multi-language message is shown under the button; a thrown error too.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { UhooAuthError, UhooMissingKeyError } from './uhoo.js';

const logger = createLogger({ name: 'actions' });

export const MANIFEST_ACTIONS = {
  // Log in with the saved API key and count the monitors of the account.
  async test_connection(service) {
    logger.info('Action test_connection -> uHoo cloud');
    try {
      const count = await service.testConnection();
      return {
        en: `Connected to uHoo: ${count} monitor(s) found.`,
        fr: `Connecté à uHoo : ${count} capteur(s) trouvé(s).`,
        de: `Mit uHoo verbunden: ${count} Messgerät(e) gefunden.`,
        es: `Conectado a uHoo: ${count} monitor(es) encontrado(s).`,
      };
    } catch (err) {
      if (err instanceof UhooMissingKeyError) {
        return {
          en: 'Enter your uHoo API key and save before testing.',
          fr: 'Saisissez votre clé d’API uHoo et enregistrez avant de tester.',
          de: 'Geben Sie Ihren uHoo-API-Schlüssel ein und speichern Sie vor dem Test.',
          es: 'Introduzca su clave de API de uHoo y guarde antes de probar.',
        };
      }
      if (err instanceof UhooAuthError) {
        return {
          en: 'uHoo refused the API key: check it, save, then try again.',
          fr: 'uHoo a refusé la clé d’API : vérifiez-la, enregistrez, puis réessayez.',
          de: 'uHoo hat den API-Schlüssel abgelehnt: Prüfen, speichern, erneut versuchen.',
          es: 'uHoo rechazó la clave de API: compruébela, guarde y vuelva a intentarlo.',
        };
      }
      return {
        en: 'The uHoo cloud cannot be reached, try again later.',
        fr: 'Le cloud uHoo est injoignable, réessayez plus tard.',
        de: 'Die uHoo-Cloud ist nicht erreichbar, versuchen Sie es später erneut.',
        es: 'No se puede acceder a la nube de uHoo, inténtelo más tarde.',
      };
    }
  },
};
