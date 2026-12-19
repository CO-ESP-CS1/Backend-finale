import { AchatStatut, Prisma, TypePaiement } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { AchatsService } from './achats.service';
import { PawapayService } from '../pawapay/pawapay.service';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PawapayDepositStatut } from '../pawapay/pawapay.types';

/**
 * Sécurité du webhook Pawapay : le corps de la requête n'est jamais cru,
 * seul le statut relu chez Pawapay (montant + devise vérifiés) débloque un livre.
 */
describe('AchatsService — webhook Pawapay', () => {
  const ACHAT_ID = '6f1c0c3e-7d0a-4c55-9a3e-2b8f4b1d9e01';
  let achat: {
    id: string;
    montant: Prisma.Decimal;
    devise: string;
    typePaiement: TypePaiement;
    statut: AchatStatut;
    refTransaction: string | null;
  };
  let simulate: boolean;
  let statutPawapay: PawapayDepositStatut;
  let service: AchatsService;
  const update = jest.fn();
  const verifierStatut = jest.fn();

  beforeEach(() => {
    achat = {
      id: ACHAT_ID,
      montant: new Prisma.Decimal(25000),
      devise: 'XAF',
      typePaiement: TypePaiement.INTERNE,
      statut: AchatStatut.EN_ATTENTE,
      refTransaction: null,
    };
    simulate = false;
    statutPawapay = { depositId: ACHAT_ID, status: 'PROCESSING' };
    update.mockReset().mockImplementation(({ data }: { data: object }) => {
      Object.assign(achat, data);
      return achat;
    });
    verifierStatut.mockReset().mockImplementation(() => Promise.resolve(statutPawapay));

    const prisma = {
      achat: {
        findFirst: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(where.id === ACHAT_ID ? achat : null),
        ),
        update,
      },
    } as unknown as PrismaService;
    const pawapay = {
      isSimulate: () => simulate,
      verifierStatut,
    } as unknown as PawapayService;

    service = new AchatsService(
      prisma,
      pawapay,
      {} as ConfigService,
      {} as CloudinaryService,
      {} as NotificationsService,
    );
  });

  it('ignore un faux « COMPLETED » quand Pawapay dit que le paiement est en cours', async () => {
    const res = await service.traiterNotificationPawapay(ACHAT_ID);
    expect(verifierStatut).toHaveBeenCalledWith(ACHAT_ID);
    expect(achat.statut).toBe(AchatStatut.EN_ATTENTE);
    expect(res).not.toMatchObject({ statut: AchatStatut.SUCCES });
  });

  it('débloque le livre quand Pawapay confirme COMPLETED avec le bon montant', async () => {
    statutPawapay = {
      depositId: ACHAT_ID,
      status: 'COMPLETED',
      amount: '25000',
      currency: 'XAF',
      providerTransactionId: 'MTN-123',
    };
    await service.traiterNotificationPawapay(ACHAT_ID);
    expect(achat.statut).toBe(AchatStatut.SUCCES);
    expect(achat.refTransaction).toBe('MTN-123');
  });

  it('refuse un paiement COMPLETED dont le montant ne correspond pas', async () => {
    statutPawapay = { depositId: ACHAT_ID, status: 'COMPLETED', amount: '100', currency: 'XAF' };
    const res = await service.traiterNotificationPawapay(ACHAT_ID);
    expect(res).toMatchObject({ traite: false, raison: 'montant_ou_devise_incoherent' });
    expect(achat.statut).toBe(AchatStatut.EN_ATTENTE);
  });

  it('refuse un paiement COMPLETED dans une autre devise', async () => {
    statutPawapay = { depositId: ACHAT_ID, status: 'COMPLETED', amount: '25000', currency: 'USD' };
    await service.traiterNotificationPawapay(ACHAT_ID);
    expect(achat.statut).toBe(AchatStatut.EN_ATTENTE);
  });

  it('marque l’achat en échec quand Pawapay dit FAILED', async () => {
    statutPawapay = { depositId: ACHAT_ID, status: 'FAILED' };
    await service.traiterNotificationPawapay(ACHAT_ID);
    expect(achat.statut).toBe(AchatStatut.ECHEC);
  });

  it('ignore complètement le webhook en mode simulation', async () => {
    simulate = true;
    const res = await service.traiterNotificationPawapay(ACHAT_ID);
    expect(res).toMatchObject({ traite: false });
    expect(verifierStatut).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('rejette un depositId qui n’est pas un UUID sans appeler Pawapay', async () => {
    const res = await service.traiterNotificationPawapay("x' OR 1=1");
    expect(res).toMatchObject({ traite: false, raison: 'depositId_invalide' });
    expect(verifierStatut).not.toHaveBeenCalled();
  });
});
