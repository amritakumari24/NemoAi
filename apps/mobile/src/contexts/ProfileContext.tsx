import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  OnboardingProgressRequest,
  ProfilePatch,
  ProfileResponse,
} from '@nemo/shared';
import { useAuth } from './AuthContext';
import {
  authErrorMessage,
  fetchProfile,
  patchProfile,
  saveOnboardingProgress,
} from '../services/api';

interface ProfileContextValue {
  profile: ProfileResponse | null;
  isLoading: boolean;
  error: string | null;
  refreshProfile(): Promise<void>;
  saveProgress(input: OnboardingProgressRequest): Promise<ProfileResponse>;
  updateProfile(input: ProfilePatch): Promise<ProfileResponse>;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

interface ProfileProviderProps {
  children: ReactNode;
}

export function ProfileProvider({ children }: ProfileProviderProps) {
  const { session } = useAuth();
  const accessToken = session?.access_token ?? null;
  const [profile, setProfile] = useState<ProfileResponse | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(accessToken));
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const [resolvedAccessToken, setResolvedAccessToken] = useState<string | null>(
    null,
  );

  const refreshProfile = useCallback(async () => {
    if (!accessToken) {
      setProfile(null);
      setError(null);
      setResolvedAccessToken(null);
      setIsLoading(false);
      return;
    }

    const currentRequestId = ++requestId.current;
    setIsLoading(true);
    setError(null);
    try {
      const nextProfile = await fetchProfile(accessToken);
      if (requestId.current === currentRequestId) {
        setProfile(nextProfile);
        setResolvedAccessToken(accessToken);
      }
    } catch (requestError) {
      if (requestId.current === currentRequestId) {
        setResolvedAccessToken(accessToken);
        setError(
          authErrorMessage(requestError),
        );
      }
      throw requestError;
    } finally {
      if (requestId.current === currentRequestId) {
        setIsLoading(false);
      }
    }
  }, [accessToken]);

  useEffect(() => {
    if (!accessToken) {
      requestId.current += 1;
      setProfile(null);
      setError(null);
      setResolvedAccessToken(null);
      setIsLoading(false);
      return;
    }
    setProfile(null);
    setResolvedAccessToken(null);
    void refreshProfile().catch(() => undefined);
  }, [accessToken, refreshProfile]);

  const saveProgress = useCallback(
    async (input: OnboardingProgressRequest) => {
      if (!accessToken) {
        throw new Error('Sign in before saving your financial profile.');
      }
      const nextProfile = await saveOnboardingProgress(accessToken, input);
      setProfile(nextProfile);
      setResolvedAccessToken(accessToken);
      setError(null);
      return nextProfile;
    },
    [accessToken],
  );

  const updateProfile = useCallback(
    async (input: ProfilePatch) => {
      if (!accessToken) {
        throw new Error('Sign in before updating your profile.');
      }
      const nextProfile = await patchProfile(accessToken, input);
      setProfile(nextProfile);
      setResolvedAccessToken(accessToken);
      setError(null);
      return nextProfile;
    },
    [accessToken],
  );

  return (
    <ProfileContext.Provider
      value={{
        profile,
        isLoading:
          isLoading ||
          Boolean(accessToken && resolvedAccessToken !== accessToken),
        error,
        refreshProfile,
        saveProgress,
        updateProfile,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileContextValue {
  const context = useContext(ProfileContext);
  if (!context) {
    throw new Error('useProfile must be used within ProfileProvider.');
  }
  return context;
}
