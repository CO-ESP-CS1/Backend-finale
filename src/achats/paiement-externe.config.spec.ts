import { ConfigService } from '@nestjs/config';
import { coordonneesBancairesFromEnv } from './paiement-externe.config';

const config = (env: Record<string, string>) =>
  ({ get: (cle: string, defaut?: string) => env[cle] ?? defaut }) as unknown as ConfigService;

describe('coordonneesBancairesFromEnv', () => {
  it('refuse d’afficher l’IBAN fictif en production', () => {
    expect(() => coordonneesBancairesFromEnv(config({ PAWAPAY_MODE: 'live' }))).toThrow(
      'virement international',
    );
  });

  it('renvoie les vraies coordonnées sans compléter avec des valeurs fictives', () => {
    const res = coordonneesBancairesFromEnv(
      config({ PAWAPAY_MODE: 'live', BANK_BENEFICIAIRE: 'Éditeur', BANK_IBAN: 'CG00 TEST' }),
    );
    expect(res).toMatchObject({ iban: 'CG00 TEST', bicSwift: '', modeDemo: false });
  });

  it('garde les valeurs de démonstration en développement', () => {
    expect(coordonneesBancairesFromEnv(config({ PAWAPAY_MODE: 'simulate' })).modeDemo).toBe(true);
  });
});
