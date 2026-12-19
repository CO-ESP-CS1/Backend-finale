import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosError, AxiosInstance } from 'axios';
import {
  PawapayCheckStatusResponse,
  PawapayDepositCallback,
  PawapayDepositInitResponse,
  PawapayDepositStatut,
} from './pawapay.types';

@Injectable()
export class PawapayService {
  private readonly logger = new Logger(PawapayService.name);
  private readonly client: AxiosInstance;
  private readonly mode: string;

  constructor(private config: ConfigService) {
    this.mode = config.get<string>('PAWAPAY_MODE', 'simulate');
    const baseURL = config.get<string>(
      'PAWAPAY_API_URL',
      'https://api.sandbox.pawapay.io',
    );
    const token = config.get<string>('PAWAPAY_API_TOKEN', '');

    this.client = axios.create({
      baseURL,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      timeout: 30000,
    });

    // Une erreur Axios brute contient la config de la requête, donc l'en-tête
    // Authorization (clé API Pawapay) : on ne la laisse JAMAIS remonter dans les logs.
    this.client.interceptors.response.use(undefined, (err: unknown) => {
      const e = err as AxiosError<{
        failureReason?: { failureCode?: string; failureMessage?: string };
      }>;
      const code = e.response?.data?.failureReason?.failureCode ?? e.code;
      this.logger.error(
        `Pawapay ${e.config?.method?.toUpperCase() ?? ''} ${e.config?.url ?? ''} → HTTP ${e.response?.status ?? '-'} (${code ?? 'erreur réseau'})`,
      );
      return Promise.reject(
        new ServiceUnavailableException(
          'Service de paiement Mobile Money momentanément indisponible. Réessayez plus tard.',
        ),
      );
    });
  }

  isSimulate(): boolean {
    return this.mode === 'simulate';
  }

  isSandbox(): boolean {
    return this.mode === 'sandbox' || this.mode === 'live';
  }

  private ensureToken(): void {
    if (this.isSandbox() && !this.config.get<string>('PAWAPAY_API_TOKEN')) {
      this.logger.error('PAWAPAY_API_TOKEN manquant dans la configuration');
      throw new ServiceUnavailableException(
        'Service de paiement Mobile Money momentanément indisponible. Réessayez plus tard.',
      );
    }
  }

  /**
   * Initie un dépôt Pawapay. depositId = id de l'achat (UUID).
   * @see https://docs.pawapay.io/v2/api-reference/deposits/initiate-deposit
   */
  async initierDepot(params: {
    depositId: string;
    amount: string;
    currency: string;
    phoneNumber: string;
    provider: string;
  }): Promise<PawapayDepositInitResponse> {
    if (this.isSimulate()) {
      this.logger.log(`[SIMULATE] Dépôt ${params.depositId} accepté`);
      return {
        depositId: params.depositId,
        status: 'ACCEPTED',
        created: new Date().toISOString(),
      };
    }

    this.ensureToken();

    const { data } = await this.client.post<PawapayDepositInitResponse>(
      '/v2/deposits',
      {
        depositId: params.depositId,
        amount: params.amount,
        currency: params.currency,
        payer: {
          type: 'MMO',
          accountDetails: {
            phoneNumber: params.phoneNumber,
            provider: params.provider,
          },
        },
      },
    );
    return data;
  }

  /**
   * Statut réel d'un dépôt, lu directement chez Pawapay (source de vérité).
   * Réponse v2 : `{ status: "FOUND" | "NOT_FOUND", data: { status: "COMPLETED", amount, currency, ... } }`.
   * @see https://docs.pawapay.io/v2/api-reference/deposits/check-deposit-status
   */
  async verifierStatut(depositId: string): Promise<PawapayDepositStatut> {
    if (this.isSimulate()) {
      return { depositId, status: 'COMPLETED' };
    }
    this.ensureToken();
    const { data: reponse } = await this.client.get<PawapayCheckStatusResponse>(
      `/v2/deposits/${encodeURIComponent(depositId)}`,
    );
    if (reponse?.status !== 'FOUND' || !reponse.data) {
      return { depositId, status: 'NOT_FOUND' };
    }
    const depot = reponse.data;
    return {
      depositId: depot.depositId ?? depositId,
      status: depot.status,
      amount: depot.amount,
      currency: depot.currency,
      providerTransactionId: depot.providerTransactionId,
      failureReason: depot.failureReason,
    };
  }

  /** Simule le callback Pawapay (sandbox ou mode simulate). */
  callbackSimule(depositId: string): PawapayDepositCallback {
    return {
      depositId,
      status: 'COMPLETED',
      amount: undefined,
      currency: this.config.get('PAWAPAY_DEFAULT_CURRENCY', 'XAF'),
      providerTransactionId: `sim-${depositId.slice(0, 8)}`,
    };
  }
}
