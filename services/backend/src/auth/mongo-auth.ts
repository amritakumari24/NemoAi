import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import nodemailer from 'nodemailer';
import { Types } from 'mongoose';
import {
  authSessionResponseSchema,
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  signInSchema,
  signUpSchema,
  type AuthProfile,
} from '@nemo/shared';
import { AppError } from '../errors/app-error.js';
import { AuthSessionModel } from '../models/auth-session.model.js';
import { PasswordResetModel } from '../models/password-reset.model.js';
import { UserModel } from '../models/user.model.js';

const sessionLifetimeSeconds = 7 * 24 * 60 * 60;
const dummySalt = Buffer.alloc(16, 7);

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, 64, {
      N: 1 << 15,
      r: 8,
      p: 3,
      maxmem: 64 * 1024 * 1024,
    }, (error, key) => error ? reject(error) : resolve(key));
  });
}

export interface MongoAuthEnvironment {
  AUTH_JWT_SECRET: string;
  SMTP_HOST?: string | undefined;
  SMTP_PORT: number;
  SMTP_USER?: string | undefined;
  SMTP_PASSWORD?: string | undefined;
  MAIL_FROM?: string | undefined;
  PASSWORD_RESET_URL: string;
}

function hashFormat(salt: Buffer, digest: Buffer): string {
  return `scrypt$${salt.toString('base64url')}$${digest.toString('base64url')}`;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const digest = await derivePasswordKey(password, salt);
  return hashFormat(salt, digest);
}

export async function verifyPassword(password: string, encoded: string | undefined) {
  if (encoded?.startsWith('$2')) {
    return bcrypt.compare(password, encoded);
  }

  const [scheme, saltValue, digestValue] = encoded?.split('$') ?? [];
  const validFormat = scheme === 'scrypt' && saltValue && digestValue;
  const salt = validFormat ? Buffer.from(saltValue, 'base64url') : dummySalt;
  const expected = validFormat
    ? Buffer.from(digestValue, 'base64url')
    : Buffer.alloc(64);
  const actual = await derivePasswordKey(password, salt);
  return (
    Boolean(validFormat) &&
    expected.length === actual.length &&
    timingSafeEqual(expected, actual)
  );
}

function profile(user: { _id: Types.ObjectId; email: string; displayName: string; createdAt?: Date }): AuthProfile {
  if (!user.createdAt) throw new Error('The MongoDB user profile is incomplete.');
  return {
    id: user._id.toString(),
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt.toISOString(),
  };
}

function invalidCredentials(): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
}

export function createMongoAuth(environment: MongoAuthEnvironment) {
  const secret = new TextEncoder().encode(environment.AUTH_JWT_SECRET);

  async function issueSession(user: NonNullable<Awaited<ReturnType<typeof UserModel.findOne>>>) {
    const expiresAt = new Date(Date.now() + sessionLifetimeSeconds * 1000);
    const session = await AuthSessionModel.create({ userId: user._id, expiresAt });
    const accessToken = await new SignJWT({ typ: 'nemo-access', sid: session._id.toString() })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(user._id.toString())
      .setIssuedAt()
      .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
      .sign(secret);
    return authSessionResponseSchema.parse({
      accessToken,
      expiresAt: expiresAt.toISOString(),
      user: profile(user),
    });
  }

  return {
    async signUp(input: unknown) {
      const values = signUpSchema.parse(input);
      if (await UserModel.exists({ email: values.email })) {
        throw new AppError(409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.');
      }
      const user = await UserModel.create({
        email: values.email,
        displayName: values.displayName,
        passwordHash: await hashPassword(values.password),
      });
      return issueSession(user);
    },

    async signIn(input: unknown) {
      const values = signInSchema.parse(input);
      const user = await UserModel.findOne({ email: values.email }).select('+passwordHash').exec();
      const passwordMatches = await verifyPassword(values.password, user?.passwordHash);
      if (!user || !passwordMatches) throw invalidCredentials();
      if (user.passwordHash?.startsWith('$2')) {
        user.passwordHash = await hashPassword(values.password);
        await user.save();
      }
      return issueSession(user);
    },

    async signOut(userId: Types.ObjectId) {
      await AuthSessionModel.updateMany(
        { userId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      ).exec();
    },

    async requestPasswordReset(input: unknown) {
      const { email } = passwordResetRequestSchema.parse(input);
      if (!environment.SMTP_HOST || !environment.MAIL_FROM) {
        throw new AppError(503, 'PASSWORD_RESET_UNAVAILABLE', 'Password reset email is not configured. Contact the Nemo administrator.');
      }
      const user = await UserModel.findOne({ email }).select('_id email').exec();
      if (!user) return;

      const token = randomBytes(32).toString('base64url');
      const tokenHash = createHash('sha256').update(token).digest('hex');
      await PasswordResetModel.create({
        userId: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 60_000),
      });
      const resetUrl = new URL(environment.PASSWORD_RESET_URL);
      resetUrl.searchParams.set('token', token);
      const transport = nodemailer.createTransport({
        host: environment.SMTP_HOST,
        port: environment.SMTP_PORT,
        secure: environment.SMTP_PORT === 465,
        ...(environment.SMTP_USER && environment.SMTP_PASSWORD
          ? { auth: { user: environment.SMTP_USER, pass: environment.SMTP_PASSWORD } }
          : {}),
      });
      try {
        await transport.sendMail({
          from: environment.MAIL_FROM,
          to: user.email,
          subject: 'Reset your Nemo AI password',
          text: `Use this one-time link within 30 minutes to reset your password: ${resetUrl.toString()}`,
        });
      } catch {
        await PasswordResetModel.deleteOne({ tokenHash }).exec();
        throw new AppError(503, 'PASSWORD_RESET_UNAVAILABLE', 'Nemo could not send reset instructions. Please try again later.');
      }
    },

    async resetPassword(input: unknown) {
      const values = passwordResetConfirmSchema.parse(input);
      const tokenHash = createHash('sha256').update(values.token).digest('hex');
      const reset = await PasswordResetModel.findOne({
        tokenHash,
        usedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      }).exec();
      if (!reset) throw new AppError(400, 'PASSWORD_RESET_INVALID', 'This reset link is invalid or expired. Request a new one.');
      const passwordHash = await hashPassword(values.password);
      await UserModel.updateOne({ _id: reset.userId }, { $set: { passwordHash } }).exec();
      reset.usedAt = new Date();
      await reset.save();
      await AuthSessionModel.updateMany(
        { userId: reset.userId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      ).exec();
    },
  };
}

export async function verifyMongoAccessToken(
  token: string,
  environment: Pick<MongoAuthEnvironment, 'AUTH_JWT_SECRET'>,
): Promise<{ id: string }> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(environment.AUTH_JWT_SECRET), {
      algorithms: ['HS256'],
      typ: 'JWT',
    });
    if (
      payload.typ !== 'nemo-access' ||
      typeof payload.sub !== 'string' ||
      !Types.ObjectId.isValid(payload.sub) ||
      typeof payload.sid !== 'string' ||
      !Types.ObjectId.isValid(payload.sid)
    ) throw new Error('Invalid token claims.');

    const session = await AuthSessionModel.findOne({
      _id: payload.sid,
      userId: payload.sub,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    }).select('_id').exec();
    if (!session) throw new Error('Session is no longer active.');
    return { id: payload.sub };
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'The access token is invalid or expired.');
  }
}
