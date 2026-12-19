import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { actif } from '../../common/soft-delete';
import { empreinteMotDePasse, JwtPayload } from '../auth.types';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    config: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    const user = await this.prisma.utilisateur.findFirst({
      where: { id: payload.sub, ...actif },
    });
    if (!user) throw new UnauthorizedException('Session invalide');
    // Session ouverte avant un changement de mot de passe (ou ancien jeton sans empreinte).
    if (payload.pwv !== empreinteMotDePasse(user.motDePasseHash)) {
      throw new UnauthorizedException('Session expirée — reconnectez-vous');
    }
    return {
      sub: user.id,
      email: user.email,
      role: user.role,
    };
  }
}
