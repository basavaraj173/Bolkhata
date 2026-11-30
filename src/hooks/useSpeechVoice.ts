import { useCallback, useEffect, useRef, useState } from 'react';
import { Language } from '../types/ledger';
import { LANGUAGE_CONFIG } from '../utils/voiceNlu';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface UseSpeechVoiceOptions {
  language: Language;
  muted: boolean;
  onFinalTranscript: (transcript: string, confidence: number) => boolean; // return true to keep listening
}

export function useSpeechVoice({
  language,
  muted,
  onFinalTranscript,
}: UseSpeechVoiceOptions) {
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const recognitionSupported = Boolean(getSpeechRecognitionCtor());
  const synthesisSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const keepListeningRef = useRef(false);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  const speak = useCallback(
    (text: string, overrideLang?: Language) => {
      if (!synthesisSupported || muted || !text.trim()) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const cfg = LANGUAGE_CONFIG[overrideLang ?? language];
        utter.lang = cfg.ttsLang;
        utter.rate = 0.98;
        utter.pitch = 1;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const exact = voices.find((v) =>
            v.lang.toLowerCase().startsWith(cfg.ttsLang.toLowerCase())
          );
          const fallbackIn = voices.find((v) => v.lang.toLowerCase().endsWith('-in'));
          if (exact) utter.voice = exact;
          else if (fallbackIn) utter.voice = fallbackIn;
        }

        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [language, muted, synthesisSupported]
  );

  const stopListening = useCallback(() => {
    keepListeningRef.current = false;
    setIsListening(false);
    setInterimText('');
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
    }
  }, []);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceError(
        'Browser speech recognition is unavailable here. Use the Simulated Input buttons below.'
      );
      return;
    }

    setVoiceError(null);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
    }

    const rec = new Ctor();
    rec.lang = LANGUAGE_CONFIG[language].speechLang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    let gotFinal = false;

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const alt = res[0];
        if (res.isFinal) {
          gotFinal = true;
          setInterimText('');
          const conf = typeof alt.confidence === 'number' && alt.confidence > 0 ? alt.confidence : 0.88;
          const shouldContinue = onFinalRef.current(alt.transcript.trim(), conf);
          keepListeningRef.current = shouldContinue;
        } else {
          interim += alt.transcript;
        }
      }
      if (interim) {
        setInterimText(interim);
      }
    };

    rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
      if (ev.error === 'no-speech') {
        gotFinal = true;
        const shouldContinue = onFinalRef.current('', 0);
        keepListeningRef.current = shouldContinue;
        return;
      }
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setVoiceError('Microphone access denied. Allow mic permission or use Simulated Input.');
      } else if (ev.error !== 'aborted') {
        setVoiceError(`Voice error (${ev.error}). You can tap Simulated Input anytime.`);
      }
      keepListeningRef.current = false;
      setIsListening(false);
    };

    rec.onend = () => {
      setInterimText('');
      if (!gotFinal && keepListeningRef.current) {
        // Silence ended session while active
        onFinalRef.current('', 0);
      }
      if (keepListeningRef.current) {
        window.setTimeout(() => {
          if (!keepListeningRef.current) return;
          try {
            gotFinal = false;
            rec.lang = LANGUAGE_CONFIG[language].speechLang;
            rec.start();
          } catch {
            keepListeningRef.current = false;
            setIsListening(false);
          }
        }, 160);
        return;
      }
      setIsListening(false);
    };

    recognitionRef.current = rec;
    keepListeningRef.current = false;
    try {
      rec.start();
      setIsListening(true);
    } catch {
      setVoiceError('Could not start microphone. Try Simulated Input.');
      setIsListening(false);
    }
  }, [language]);

  // Stop active listening if user switches language chip so next tap uses the new locale
  useEffect(() => {
    if (isListening) {
      stopListening();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  useEffect(() => {
    return () => {
      keepListeningRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  return {
    recognitionSupported,
    synthesisSupported,
    isListening,
    isSpeaking,
    interimText,
    voiceError,
    startListening,
    stopListening,
    speak,
  };
}
