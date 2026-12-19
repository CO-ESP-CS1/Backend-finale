export type PawapayDepositInitStatus =
  | 'ACCEPTED'
  | 'REJECTED'
  | 'DUPLICATE_IGNORED';

export type PawapayDepositFinalStatus =
  | 'COMPLETED'
  | 'FAILED'
  | 'NOT_FOUND'
  | 'ACCEPTED'
  | 'PROCESSING';

export interface PawapayDepositInitResponse {
  depositId: string;
  status: PawapayDepositInitStatus;
  created?: string;
  failureReason?: { failureCode: string; failureMessage: string };
}

/** Statut d'un dépôt tel que lu chez Pawapay (GET /v2/deposits/:id), aplati. */
export interface PawapayDepositStatut {
  depositId: string;
  status: PawapayDepositFinalStatus;
  amount?: string;
  currency?: string;
  providerTransactionId?: string;
  failureReason?: { failureCode: string; failureMessage: string };
}

/** Réponse brute de GET /v2/deposits/:id. */
export interface PawapayCheckStatusResponse {
  status: 'FOUND' | 'NOT_FOUND' | 'REJECTED';
  data?: PawapayDepositStatut;
}

export interface PawapayDepositCallback {
  depositId: string;
  status: PawapayDepositFinalStatus;
  amount?: string;
  currency?: string;
  providerTransactionId?: string;
  failureReason?: { failureCode: string; failureMessage: string };
}
