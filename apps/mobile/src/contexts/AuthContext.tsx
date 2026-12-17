import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  passwordResetRequestSchema,
  signInSchema,
  signUpSchema,
  type AuthProfile,
  type SignInInput,
  type SignUpInput,
} from '@nemo/shared';
import {
  ApiRequestError,
  authErrorMessage,
  fetchAuthenticatedProfile,
} from '../services/api';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  manageSupabaseAutoRefresh,
} from '../services/supabase';

interface AuthContextValue {
  session: Session | null;
  profile: AuthProfile | null;
  isLoading: boolean;
  authError: string | null;
  isConfigured: boolean;
  signUp(input: SignUpInput): Promise<boolean>;
  signIn(input: SignInInput): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  retryProfileSync(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const profileRequestId = useRef(0);

  const syncProfile = useCallback(async (nextSession: Session) => {
    const requestId = ++profileRequestId.current;
    setIsLoading(true);
    setAuthError(null);

    try {
      let nextProfile: AuthProfile;
      try {
        nextProfile = await fetchAuthenticatedProfile(nextSession.access_token);
      } catch (error) {
        if (!(error instanceof ApiRequestError) || error.status !== 401) {
          throw error;
        }

        const client = getSupabaseClient();
        const { data, error: refreshError } =
          await client.auth.refreshSession();
        if (refreshError || !data.session) {
          const { error: signOutError } = await client.auth.signOut({
            scope: 'local',
          });
          if (signOutError) {
            throw signOutError;
          }
          throw new Error('Your session expired. Please sign in again.');
        }

        setSession(data.session);
        nextProfile = await fetchAuthenticatedProfile(
          data.session.access_token,
        );
      }

      if (profileRequestId.current === requestId) {
        setProfile(nextProfile);
        setAuthError(null);
      }
    } catch (error) {
      if (profileRequestId.current === requestId) {
        setProfile(null);
        setAuthError(authErrorMessage(error));
      }
      throw error;
    } finally {
      if (profileRequestId.current === requestId) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      setAuthError(
        'Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env.',
      );
      return;
    }

    const client = getSupabaseClient();
    const stopManagingAutoRefresh = manageSupabaseAutoRefresh();
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);

      if (event === 'INITIAL_SESSION') {
        if (nextSession) {
          void Promise.resolve()
            .then(() => syncProfile(nextSession))
            .catch(() => undefined);
        } else {
          setProfile(null);
          setIsLoading(false);
        }
        return;
      }

      if (event === 'SIGNED_OUT' || !nextSession) {
        profileRequestId.current += 1;
        setProfile(null);
        setAuthError(null);
        setIsLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
      stopManagingAutoRefresh();
    };
  }, [syncProfile]);

  const signUp = useCallback(
    async (input: SignUpInput): Promise<boolean> => {
      const validatedInput = signUpSchema.parse(input);
      setIsLoading(true);
      setAuthError(null);
      let profileSyncStarted = false;

      try {
        const { data, error } = await getSupabaseClient().auth.signUp({
          email: validatedInput.email,
          password: validatedInput.password,
          options: {
            data: { display_name: validatedInput.displayName },
          },
        });
        if (error) {
          throw error;
        }

        if (data.session) {
          setSession(data.session);
          profileSyncStarted = true;
          await syncProfile(data.session);
        }

        return !data.session;
      } catch (error) {
        setAuthError(authErrorMessage(error));
        throw error;
      } finally {
        if (!profileSyncStarted) {
          setIsLoading(false);
        }
      }
    },
    [syncProfile],
  );

  const signIn = useCallback(
    async (input: SignInInput): Promise<void> => {
      const validatedInput = signInSchema.parse(input);
      setIsLoading(true);
      setAuthError(null);
      let profileSyncStarted = false;

      try {
        const { data, error } =
          await getSupabaseClient().auth.signInWithPassword(validatedInput);
        if (error) {
          throw error;
        }
        if (!data.session) {
          throw new Error(
            'Confirm your email address before signing in.',
          );
        }

        setSession(data.session);
        profileSyncStarted = true;
        await syncProfile(data.session);
      } catch (error) {
        setAuthError(authErrorMessage(error));
        throw error;
      } finally {
        if (!profileSyncStarted) {
          setIsLoading(false);
        }
      }
    },
    [syncProfile],
  );

  const signOut = useCallback(async () => {
    const { error } = await getSupabaseClient().auth.signOut({
      scope: 'local',
    });
    if (error) {
      throw error;
    }

    profileRequestId.current += 1;
    setSession(null);
    setProfile(null);
    setAuthError(null);
    setIsLoading(false);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const validatedInput = passwordResetRequestSchema.parse({ email });
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(
      validatedInput.email,
    );
    if (error) {
      throw error;
    }
  }, []);

  const retryProfileSync = useCallback(async () => {
    if (!session) {
      throw new Error('Sign in before syncing your profile.');
    }
    await syncProfile(session);
  }, [session, syncProfile]);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        isLoading,
        authError,
        isConfigured: isSupabaseConfigured,
        signUp,
        signIn,
        signOut,
        requestPasswordReset,
        retryProfileSync,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.');
  }
  return context;
}
