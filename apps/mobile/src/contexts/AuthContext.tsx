import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { z } from 'zod';
import { passwordResetRequestSchema, signInSchema, signUpSchema, type AuthProfile, type SignInInput, type SignUpInput } from '@nemo/shared';
import { authErrorMessage, confirmMongoPasswordReset, createMongoAccount, fetchAuthenticatedProfile, loginMongoAccount, logoutMongoAccount, requestMongoPasswordReset } from '../services/api';

const key = 'nemo.mongo-session.v1';
const store = {
  get: (name: string) => Platform.OS === 'web' ? Promise.resolve(localStorage.getItem(name)) : SecureStore.getItemAsync(name),
  set: (name: string, value: string) => Platform.OS === 'web' ? Promise.resolve(localStorage.setItem(name, value)) : SecureStore.setItemAsync(name, value),
  remove: (name: string) => Platform.OS === 'web' ? Promise.resolve(localStorage.removeItem(name)) : SecureStore.deleteItemAsync(name),
};
const sessionSchema = z.object({
  access_token: z.string().min(1),
  expires_at: z.number().int(),
  user: z.object({ id: z.string().regex(/^[\da-f]{24}$/i), email: z.string().email() }).strict(),
}).strict();
type MongoSession = z.infer<typeof sessionSchema>;

interface AuthContextValue {
  session: MongoSession | null;
  profile: AuthProfile | null;
  isLoading: boolean;
  authError: string | null;
  isConfigured: boolean;
  signUp(input: SignUpInput): Promise<boolean>;
  signIn(input: SignInInput): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  confirmPasswordReset(token: string, password: string): Promise<void>;
  retryProfileSync(): Promise<void>;
}
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<MongoSession | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const saveSession = useCallback(async (result: { accessToken: string; expiresAt: string; user: AuthProfile }) => {
    const next = sessionSchema.parse({
      access_token: result.accessToken,
      expires_at: Math.floor(Date.parse(result.expiresAt) / 1000),
      user: { id: result.user.id, email: result.user.email },
    });
    await store.set(key, JSON.stringify(next));
    setSession(next);
    setProfile(result.user);
    setAuthError(null);
    setIsLoading(false);
  }, []);

  const retryProfileSync = useCallback(async () => {
    if (!session) throw new Error('Sign in before syncing your profile.');
    setIsLoading(true);
    try {
      setProfile(await fetchAuthenticatedProfile(session.access_token));
      setAuthError(null);
    } catch (error) {
      setAuthError(authErrorMessage(error));
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [session]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const raw = await store.get(key);
        if (!raw) return;
        const parsed = sessionSchema.safeParse(JSON.parse(raw));
        if (!parsed.success || parsed.data.expires_at <= Math.floor(Date.now() / 1000)) {
          await store.remove(key);
          return;
        }
        if (!active) return;
        setSession(parsed.data);
        setProfile(await fetchAuthenticatedProfile(parsed.data.access_token));
      } catch (error) {
        if (active) {
          await store.remove(key);
          setSession(null);
          setProfile(null);
          setAuthError(authErrorMessage(error));
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => { active = false; };
  }, []);

  const signUp = useCallback(async (input: SignUpInput) => {
    setIsLoading(true);
    try {
      await saveSession(await createMongoAccount(signUpSchema.parse(input)));
      return false;
    } catch (error) {
      setAuthError(authErrorMessage(error));
      setIsLoading(false);
      throw error;
    }
  }, [saveSession]);

  const signIn = useCallback(async (input: SignInInput) => {
    setIsLoading(true);
    try {
      await saveSession(await loginMongoAccount(signInSchema.parse(input)));
    } catch (error) {
      setAuthError(authErrorMessage(error));
      setIsLoading(false);
      throw error;
    }
  }, [saveSession]);

  const signOut = useCallback(async () => {
    if (session) await logoutMongoAccount(session.access_token);
    await store.remove(key);
    setSession(null);
    setProfile(null);
    setAuthError(null);
    setIsLoading(false);
  }, [session]);

  const requestPasswordReset = useCallback(async (email: string) => {
    await requestMongoPasswordReset(passwordResetRequestSchema.parse({ email }).email);
  }, []);
  const confirmPasswordReset = useCallback(async (token: string, password: string) => {
    await confirmMongoPasswordReset(token, password);
  }, []);

  return <AuthContext.Provider value={{
    session, profile, isLoading, authError,
    isConfigured: true,
    signUp, signIn, signOut, requestPasswordReset, confirmPasswordReset, retryProfileSync,
  }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
