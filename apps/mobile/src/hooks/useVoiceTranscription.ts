import { useCallback, useEffect, useState } from 'react';
import { useIsFocused } from 'expo-router';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';

function recognitionErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
      return 'Microphone or speech recognition permission was not granted.';
    case 'no-speech':
    case 'speech-timeout':
      return 'No speech was detected. Try speaking a little closer to the microphone.';
    case 'network':
      return 'Your speech service could not complete transcription. Check its availability and try again.';
    case 'language-not-supported':
      return 'English (India) speech recognition is not available on this device.';
    case 'service-not-allowed':
      return 'Speech recognition is not available on this device.';
    default:
      return 'Speech could not be transcribed. Try again or type instead.';
  }
}

export function useVoiceTranscription(
  onTranscript: (transcript: string) => void,
) {
  const isFocused = useIsFocused();
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFocused && isListening) {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch (error) {
        console.warn('Speech recognition could not stop after navigation.', error);
      }
      setIsListening(false);
    }
  }, [isFocused, isListening]);

  useSpeechRecognitionEvent(
    'start',
    useCallback(() => {
      if (isFocused) {
        setIsListening(true);
      }
    }, [isFocused]),
  );
  useSpeechRecognitionEvent(
    'result',
    useCallback(
      (event) => {
        if (!isFocused || !event.isFinal) {
          return;
        }
        const transcript = event.results[0]?.transcript?.trim();
        if (transcript) {
          onTranscript(transcript);
          setVoiceError(null);
        }
      },
      [isFocused, onTranscript],
    ),
  );
  useSpeechRecognitionEvent(
    'error',
    useCallback(
      (event) => {
        if (isFocused) {
          setIsListening(false);
          setVoiceError(recognitionErrorMessage(event.error));
        }
      },
      [isFocused],
    ),
  );
  useSpeechRecognitionEvent(
    'end',
    useCallback(() => {
      if (isFocused) {
        setIsListening(false);
      }
    }, [isFocused]),
  );

  const startListening = useCallback(async () => {
    if (!isFocused || isListening) {
      return;
    }
    setVoiceError(null);
    try {
      const currentPermission =
        await ExpoSpeechRecognitionModule.getPermissionsAsync();
      const permission = currentPermission.granted
        ? currentPermission
        : await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!permission.granted) {
        setVoiceError(
          'Microphone or speech recognition permission was not granted. You can still type instead.',
        );
        return;
      }
      ExpoSpeechRecognitionModule.start({
        lang: 'en-IN',
        interimResults: false,
        maxAlternatives: 1,
        continuous: false,
        addsPunctuation: true,
      });
    } catch (error) {
      setVoiceError(
        error instanceof Error
          ? error.message
          : 'Speech recognition could not start on this build.',
      );
    }
  }, [isFocused, isListening]);

  const stopListening = useCallback(() => {
    if (!isListening) {
      return;
    }
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch (error) {
      setIsListening(false);
      setVoiceError(
        error instanceof Error
          ? error.message
          : 'Speech recognition could not stop cleanly.',
      );
    }
  }, [isListening]);

  return { isListening, voiceError, startListening, stopListening };
}
