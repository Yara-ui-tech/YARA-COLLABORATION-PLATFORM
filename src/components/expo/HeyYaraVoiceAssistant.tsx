import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Sparkles,
  Send,
  X,
  MessageCircle,
  Loader2,
  Radio
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { answerYaraVoiceQuestion } from '../../services/yaraVoiceKnowledgeService';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface Props {
  onNavigateSlide?: (slideIndex: number) => void;
  onNextSlide?: () => void;
  onPrevSlide?: () => void;
}

type VoiceStatus =
  | 'unsupported'
  | 'needs_permission'
  | 'standby'
  | 'awake_listening'
  | 'thinking'
  | 'speaking'
  | 'paused';

// Matches "Hey YARA" and common phonetic transcriptions by browser speech engines
const WAKE_WORD_REGEX =
  /\b(?:hey|hi|hello|hay|ok|okay|yo|excuse me)\s+(?:yara|yaria|yahra|yaro|yarra|yala|yalla|zara|sara|tiara|era|your\s+a)\b/i;

const QUICK_PROMPTS = [
  'What is YARA?',
  'What are YARA’s future goals?',
  'How do online certificates work?',
  'Advantages of a YARA chapter?',
  'How can we partner or fund YARA?'
];

function getSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

function selectPreferredVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const preferredNames = [
    'Google UK English Female',
    'Google US English',
    'Microsoft Aria',
    'Microsoft Jenny',
    'Microsoft Zira',
    'Samantha',
    'Karen',
    'Moira'
  ];

  for (const name of preferredNames) {
    const match = voices.find(v => v.name.toLowerCase().includes(name.toLowerCase()));
    if (match) return match;
  }

  return voices.find(v => v.lang?.toLowerCase().startsWith('en')) || voices[0];
}

export const HeyYaraVoiceAssistant: React.FC<Props> = ({
  onNavigateSlide,
  onNextSlide,
  onPrevSlide
}) => {
  const [status, setStatus] = useState<VoiceStatus>(() =>
    getSpeechRecognitionCtor() ? 'standby' : 'unsupported'
  );
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [soundMuted, setSoundMuted] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-tip',
      role: 'assistant',
      text: 'Say "Hey YARA" anytime — I will greet you and answer any question about YARA, our chapters, online courses, impact, and future goals!'
    }
  ]);

  const recognitionRef = useRef<any>(null);
  const isSpeakingRef = useRef(false);
  const isAwakeRef = useRef(false);
  const voiceEnabledRef = useRef(voiceEnabled);
  const soundMutedRef = useRef(soundMuted);
  const awakeTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const lastHandledRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });
  const messagesRef = useRef<ChatMessage[]>(messages);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const unmountedRef = useRef(false);

  useEffect(() => {
    voiceEnabledRef.current = voiceEnabled;
  }, [voiceEnabled]);

  useEffect(() => {
    soundMutedRef.current = soundMuted;
  }, [soundMuted]);

  useEffect(() => {
    messagesRef.current = messages;
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Preload speech synthesis voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.getVoices();
    const onVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = onVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const clearAwakeTimer = useCallback(() => {
    if (awakeTimerRef.current) {
      window.clearTimeout(awakeTimerRef.current);
      awakeTimerRef.current = null;
    }
  }, []);

  const scheduleReturnToStandby = useCallback(() => {
    clearAwakeTimer();
    awakeTimerRef.current = window.setTimeout(() => {
      if (unmountedRef.current) return;
      isAwakeRef.current = false;
      if (voiceEnabledRef.current && !isSpeakingRef.current) {
        setStatus('standby');
      }
    }, 30000);
  }, [clearAwakeTimer]);

  const startRecognitionSafe = useCallback(() => {
    if (unmountedRef.current || !voiceEnabledRef.current || isSpeakingRef.current) return;
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.start();
    } catch {
      // Already started or busy — ignore safely
    }
  }, []);

  const stopRecognitionSafe = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    try {
      rec.abort();
    } catch {
      try {
        rec.stop();
      } catch {}
    }
  }, []);

  const speakText = useCallback(
    (text: string, onComplete?: () => void) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || soundMutedRef.current) {
        onComplete?.();
        return;
      }

      try {
        window.speechSynthesis.cancel();
      } catch {}

      // Pause mic recognition while speaking so booth speakers never trigger an echo loop
      isSpeakingRef.current = true;
      stopRecognitionSafe();
      setStatus('speaking');

      const utterance = new SpeechSynthesisUtterance(text);
      const voice = selectPreferredVoice();
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || 'en-US';
      utterance.rate = 1.02;
      utterance.pitch = 1.02;
      utterance.volume = 1.0;

      let finished = false;
      let watchdogId: number | null = null;

      const finishSpeech = () => {
        if (finished) return;
        finished = true;
        if (watchdogId !== null) {
          window.clearTimeout(watchdogId);
          watchdogId = null;
        }
        if (unmountedRef.current) return;
        isSpeakingRef.current = false;
        if (onComplete) {
          onComplete();
        } else if (voiceEnabledRef.current) {
          setStatus(isAwakeRef.current ? 'awake_listening' : 'standby');
          window.setTimeout(() => {
            startRecognitionSafe();
          }, 350);
        } else {
          setStatus('paused');
        }
      };

      utterance.onend = finishSpeech;
      utterance.onerror = finishSpeech;

      // Safety watchdog: Chrome SpeechSynthesis occasionally skips onend on long replies
      const estimatedMs = Math.max(5000, text.length * 85 + 2500);
      watchdogId = window.setTimeout(() => {
        try {
          window.speechSynthesis.cancel();
        } catch {}
        finishSpeech();
      }, estimatedMs);

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        finishSpeech();
      }
    },
    [startRecognitionSafe, stopRecognitionSafe]
  );

  const appendMessage = useCallback((role: 'user' | 'assistant', text: string) => {
    setMessages(prev => [
      ...prev.slice(-14),
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, role, text }
    ]);
  }, []);

  const handleQuestion = useCallback(
    async (rawQuestion: string, prependGreeting = false) => {
      const cleanQ = rawQuestion.trim();
      if (!cleanQ) return;

      setIsOpen(true);
      isAwakeRef.current = true;
      scheduleReturnToStandby();
      appendMessage('user', cleanQ);

      const lower = cleanQ.toLowerCase();

      // Check direct slide navigation voice commands
      if (/\b(next slide|go next|move forward)\b/.test(lower)) {
        onNextSlide?.();
        const reply = prependGreeting
          ? 'Hello, I am here. Moving to the next slide.'
          : 'Moving to the next slide.';
        appendMessage('assistant', reply);
        speakText(reply);
        return;
      }

      if (/\b(previous slide|prev slide|go back|last slide)\b/.test(lower)) {
        onPrevSlide?.();
        const reply = prependGreeting
          ? 'Hello, I am here. Going back to the previous slide.'
          : 'Going back to the previous slide.';
        appendMessage('assistant', reply);
        speakText(reply);
        return;
      }

      if (/\b(goodbye|bye yara|thank you yara|thanks yara|go to sleep|stop listening)\b/.test(lower)) {
        clearAwakeTimer();
        isAwakeRef.current = false;
        const reply = 'You are welcome! Just say Hey YARA whenever you have another question.';
        appendMessage('assistant', reply);
        speakText(reply, () => {
          setStatus(voiceEnabledRef.current ? 'standby' : 'paused');
          if (voiceEnabledRef.current) {
            window.setTimeout(() => startRecognitionSafe(), 350);
          }
        });
        return;
      }

      setStatus('thinking');
      try {
        const result = await answerYaraVoiceQuestion(
          cleanQ,
          messagesRef.current.map(m => ({ role: m.role, text: m.text }))
        );

        if (typeof result.suggestedSlide === 'number' && onNavigateSlide) {
          onNavigateSlide(result.suggestedSlide);
        }

        const spokenReply = prependGreeting ? `Hello, I am here. ${result.text}` : result.text;
        appendMessage('assistant', spokenReply);
        speakText(spokenReply);
      } catch {
        const fallback = prependGreeting
          ? 'Hello, I am here. YARA is the Young Africans Robotics Association, headquartered at Chinhoyi University of Technology and expanding across Zimbabwe and Africa.'
          : 'YARA is the Young Africans Robotics Association, headquartered at Chinhoyi University of Technology and expanding across Zimbabwe and Africa.';
        appendMessage('assistant', fallback);
        speakText(fallback);
      }
    },
    [
      appendMessage,
      clearAwakeTimer,
      onNavigateSlide,
      onNextSlide,
      onPrevSlide,
      scheduleReturnToStandby,
      speakText,
      startRecognitionSafe
    ]
  );

  const handleWakeGreetingOnly = useCallback(() => {
    setIsOpen(true);
    isAwakeRef.current = true;
    scheduleReturnToStandby();
    appendMessage('user', 'Hey YARA');
    const greeting = 'Hello, I am here.';
    appendMessage('assistant', greeting);
    speakText(greeting, () => {
      if (unmountedRef.current) return;
      isAwakeRef.current = true;
      scheduleReturnToStandby();
      if (voiceEnabledRef.current) {
        setStatus('awake_listening');
        window.setTimeout(() => startRecognitionSafe(), 300);
      }
    });
  }, [appendMessage, scheduleReturnToStandby, speakText, startRecognitionSafe]);

  const processTranscript = useCallback(
    (transcript: string) => {
      const cleaned = transcript.trim();
      if (!cleaned || isSpeakingRef.current) return;

      // Deduplicate rapid repeated final events from browser speech engine
      const now = Date.now();
      if (
        lastHandledRef.current.text.toLowerCase() === cleaned.toLowerCase() &&
        now - lastHandledRef.current.time < 2200
      ) {
        return;
      }

      const wakeMatch = cleaned.match(WAKE_WORD_REGEX);

      if (wakeMatch) {
        lastHandledRef.current = { text: cleaned, time: now };
        const afterWake = cleaned
          .slice((wakeMatch.index || 0) + wakeMatch[0].length)
          .replace(/^[,.\s?!:-]+/, '')
          .trim();

        if (afterWake.length >= 3) {
          // User said "Hey YARA, <question>" in one breath!
          void handleQuestion(afterWake, true);
        } else {
          // User said "Hey YARA" — immediately reply "Hello, I am here." via voice!
          handleWakeGreetingOnly();
        }
        return;
      }

      // If already awake (after saying "Hey YARA"), answer whatever the user asks!
      if (isAwakeRef.current && cleaned.length >= 3) {
        lastHandledRef.current = { text: cleaned, time: now };
        void handleQuestion(cleaned, false);
      }
    },
    [handleQuestion, handleWakeGreetingOnly]
  );

  // Initialize continuous Web Speech API recognition on launch
  useEffect(() => {
    unmountedRef.current = false;
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatus('unsupported');
      return;
    }

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (unmountedRef.current) return;
      if (!isSpeakingRef.current) {
        setStatus(isAwakeRef.current ? 'awake_listening' : 'standby');
      }
    };

    recognition.onresult = (event: any) => {
      if (unmountedRef.current || isSpeakingRef.current) return;
      let interim = '';
      let finalChunk = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          finalChunk += ' ' + txt;
        } else {
          interim += ' ' + txt;
        }
      }

      const trimmedInterim = interim.trim();
      setInterimTranscript(trimmedInterim);

      // Fast wake-word trigger on interim results if user clearly said just "Hey YARA"
      if (finalChunk.trim()) {
        setInterimTranscript('');
        processTranscript(finalChunk.trim());
      }
    };

    recognition.onerror = (event: any) => {
      if (unmountedRef.current) return;
      const errType = event?.error;
      if (errType === 'not-allowed' || errType === 'service-not-allowed') {
        setStatus('needs_permission');
        return;
      }
      // Transient errors like 'no-speech', 'aborted', 'network' are handled by onend restart
    };

    recognition.onend = () => {
      if (unmountedRef.current) return;
      if (voiceEnabledRef.current && !isSpeakingRef.current) {
        if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          if (!unmountedRef.current && voiceEnabledRef.current && !isSpeakingRef.current) {
            startRecognitionSafe();
          }
        }, 450);
      }
    };

    recognitionRef.current = recognition;

    // Attempt auto-start immediately when Expo Deck launches
    if (voiceEnabledRef.current) {
      try {
        recognition.start();
      } catch {
        setStatus('needs_permission');
      }
    }

    // Unlock audio/mic on first user tap/key anywhere on the Expo Deck if browser gated autoplay
    const unlockOnGesture = () => {
      if (!unmountedRef.current && voiceEnabledRef.current && !isSpeakingRef.current) {
        startRecognitionSafe();
      }
    };
    window.addEventListener('pointerdown', unlockOnGesture, { once: true });
    window.addEventListener('keydown', unlockOnGesture, { once: true });

    return () => {
      unmountedRef.current = true;
      clearAwakeTimer();
      if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
      window.removeEventListener('pointerdown', unlockOnGesture);
      window.removeEventListener('keydown', unlockOnGesture);
      try {
        recognition.abort();
      } catch {}
      try {
        window.speechSynthesis?.cancel();
      } catch {}
    };
  }, [clearAwakeTimer, processTranscript, startRecognitionSafe]);

  const toggleVoiceListening = () => {
    if (status === 'unsupported') {
      setIsOpen(true);
      return;
    }
    if (voiceEnabled && status !== 'needs_permission' && status !== 'paused') {
      setVoiceEnabled(false);
      voiceEnabledRef.current = false;
      isAwakeRef.current = false;
      clearAwakeTimer();
      stopRecognitionSafe();
      try {
        window.speechSynthesis?.cancel();
      } catch {}
      isSpeakingRef.current = false;
      setStatus('paused');
    } else {
      setVoiceEnabled(true);
      voiceEnabledRef.current = true;
      setStatus('standby');
      startRecognitionSafe();
    }
  };

  const handleStopSpeaking = () => {
    try {
      window.speechSynthesis?.cancel();
    } catch {}
    isSpeakingRef.current = false;
    if (voiceEnabledRef.current) {
      setStatus(isAwakeRef.current ? 'awake_listening' : 'standby');
      window.setTimeout(() => startRecognitionSafe(), 250);
    } else {
      setStatus('paused');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    const text = manualInput.trim();
    setManualInput('');
    if (WAKE_WORD_REGEX.test(text)) {
      processTranscript(text);
    } else {
      void handleQuestion(text, false);
    }
  };

  const statusLabel = (() => {
    switch (status) {
      case 'speaking':
        return 'YARA Speaking...';
      case 'thinking':
        return 'Thinking...';
      case 'awake_listening':
        return 'Listening — Ask Anything!';
      case 'standby':
        return 'Say "Hey YARA"';
      case 'needs_permission':
        return 'Tap to Enable "Hey YARA" Voice';
      case 'unsupported':
        return 'Ask YARA (Text + Voice)';
      default:
        return 'Voice Paused';
    }
  })();

  return (
    <div className="fixed bottom-16 right-4 sm:right-6 z-40 flex flex-col items-end gap-3 max-w-[calc(100vw-2rem)]">
      {/* Expandable Live Voice Assistant Conversation Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            className="w-[340px] sm:w-[400px] max-w-full rounded-3xl bg-[#06143F]/95 backdrop-blur-xl border-2 border-[#D9A52B]/60 shadow-2xl overflow-hidden text-white"
          >
            {/* Header */}
            <div className="px-4 py-3 bg-gradient-to-r from-[#06143F] via-[#073B91] to-[#06143F] border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center border ${
                    status === 'speaking'
                      ? 'bg-[#D9A52B]/25 border-[#F5D77B] text-[#F5D77B] animate-pulse'
                      : status === 'awake_listening'
                      ? 'bg-cyan-500/25 border-cyan-300 text-cyan-300 animate-pulse'
                      : 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  }`}
                >
                  <Radio className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black tracking-wide flex items-center gap-1.5">
                    <span>HEY YARA VOICE AI</span>
                    <Sparkles className="w-3 h-3 text-[#F5D77B]" />
                  </div>
                  <div className="text-[10px] font-semibold text-cyan-200">{statusLabel}</div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundMuted;
                    setSoundMuted(next);
                    soundMutedRef.current = next;
                    if (next) handleStopSpeaking();
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                  title={soundMuted ? 'Unmute YARA Voice' : 'Mute YARA Voice'}
                >
                  {soundMuted ? <VolumeX className="w-3.5 h-3.5 text-red-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                  title="Minimize Panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Live Transcript Strip */}
            {(interimTranscript || status === 'speaking' || status === 'thinking') && (
              <div className="px-4 py-2 bg-cyan-500/10 border-b border-cyan-400/20 flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 text-cyan-200 truncate">
                  {status === 'thinking' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Preparing YARA voice answer...</span>
                    </>
                  ) : status === 'speaking' ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-[#F5D77B] animate-pulse shrink-0" />
                      <span className="text-[#F5D77B] font-bold">Speaking answer aloud...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-cyan-300 animate-pulse shrink-0" />
                      <span className="italic truncate">Hearing: "{interimTranscript}"</span>
                    </>
                  )}
                </div>
                {status === 'speaking' && (
                  <button
                    type="button"
                    onClick={handleStopSpeaking}
                    className="px-2 py-0.5 rounded-md bg-red-500/20 text-red-200 border border-red-400/30 text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    Stop
                  </button>
                )}
              </div>
            )}

            {/* Conversation Feed */}
            <div className="max-h-60 overflow-y-auto p-3.5 space-y-2.5 text-xs">
              {messages.map(m => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[88%] px-3.5 py-2.5 rounded-2xl leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-cyan-500/20 border border-cyan-400/40 text-white rounded-br-sm'
                        : 'bg-white/10 border border-white/15 text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    <span className="block text-[9px] font-black uppercase tracking-wider mb-0.5 opacity-70">
                      {m.role === 'user' ? 'Visitor' : 'YARA Assistant'}
                    </span>
                    {m.text}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Quick Tap Questions */}
            <div className="px-3.5 pb-2 flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map(prompt => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void handleQuestion(prompt, false)}
                  className="px-2.5 py-1 rounded-full bg-white/5 hover:bg-[#D9A52B]/25 border border-white/15 hover:border-[#F5D77B]/50 text-[10px] font-semibold text-slate-200 transition cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Manual Question Input (backup for loud expo halls) */}
            <form
              onSubmit={handleManualSubmit}
              className="p-3 border-t border-white/10 bg-[#040B24]/80 flex items-center gap-2"
            >
              <input
                type="text"
                value={manualInput}
                onChange={e => setManualInput(e.target.value)}
                placeholder='Ask anything about YARA or type "Hey YARA"...'
                className="flex-1 bg-white/5 border border-white/15 focus:border-cyan-400 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-400 outline-none"
              />
              <button
                type="submit"
                disabled={!manualInput.trim()}
                className="p-2 rounded-xl bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F] disabled:opacity-40 cursor-pointer"
                title="Ask YARA"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Compact Floating Booth Voice Pill */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (status === 'needs_permission' || status === 'paused') {
              toggleVoiceListening();
            } else {
              handleWakeGreetingOnly();
            }
          }}
          className={`px-4 py-2.5 rounded-full font-black text-xs flex items-center gap-2 shadow-2xl border-2 transition cursor-pointer ${
            status === 'speaking'
              ? 'bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F] border-white animate-pulse'
              : status === 'awake_listening'
              ? 'bg-cyan-500 text-slate-950 border-cyan-200 shadow-cyan-500/40'
              : status === 'needs_permission'
              ? 'bg-gradient-to-r from-[#F5D77B] to-[#D9A52B] text-[#06143F] border-amber-200'
              : status === 'standby'
              ? 'bg-[#06143F]/95 text-white border-[#D9A52B]/80 hover:bg-[#073B91]'
              : 'bg-slate-900/90 text-slate-300 border-white/20 hover:bg-slate-800'
          }`}
          title='Say "Hey YARA" or click to talk to YARA'
        >
          <span className="relative flex h-2.5 w-2.5">
            {(status === 'standby' || status === 'awake_listening' || status === 'speaking') && (
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  status === 'speaking'
                    ? 'bg-[#06143F]'
                    : status === 'awake_listening'
                    ? 'bg-slate-950'
                    : 'bg-emerald-400'
                }`}
              />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                status === 'speaking'
                  ? 'bg-[#06143F]'
                  : status === 'awake_listening'
                  ? 'bg-slate-950'
                  : status === 'standby'
                  ? 'bg-emerald-400'
                  : 'bg-amber-400'
              }`}
            />
          </span>
          {status === 'paused' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          <span>{statusLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => setIsOpen(prev => !prev)}
          className="p-2.5 rounded-full bg-[#06143F]/95 hover:bg-[#073B91] text-[#F5D77B] border-2 border-[#D9A52B]/70 shadow-xl cursor-pointer"
          title="Open Hey YARA Voice Panel"
        >
          <MessageCircle className="w-4 h-4" />
        </button>

        {status !== 'unsupported' && (
          <button
            type="button"
            onClick={toggleVoiceListening}
            className="p-2.5 rounded-full bg-[#06143F]/95 hover:bg-white/15 text-slate-200 border border-white/20 shadow-xl cursor-pointer"
            title={voiceEnabled ? 'Pause Microphone' : 'Resume Microphone'}
          >
            {voiceEnabled ? <Mic className="w-4 h-4 text-emerald-400" /> : <MicOff className="w-4 h-4 text-red-400" />}
          </button>
        )}
      </div>
    </div>
  );
};
