import { createHash } from 'crypto';
import { Role } from '@prisma/client';

export interface JwtPayload {
  sub: string;
  email: string;
  role: Role;
  /**
   * Empreinte du hash de mot de passe au moment de la connexion.
   * Si le mot de passe change, l’empreinte ne correspond plus et toutes
   * les anciennes sessions sont refusées.
   */
  pwv?: string;
}

/** Empreinte courte et non réversible du hash bcrypt (jamais le hash lui-même). */
export function empreinteMotDePasse(motDePasseHash: string): string {
  return createHash('sha256').update(motDePasseHash).digest('base64url').slice(0, 16);
}
