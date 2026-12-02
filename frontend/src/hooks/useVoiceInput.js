import { useEffect, useRef, useState } from "react";

export function useVoiceInput(onTranscript, language = "hi-IN") {
  const recognitionRef = useRef(null);
  const callbackRef = useRef(onTranscript);

  const [isListening, setIsListening] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    callbackRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError("Speech recognition is not supported.");
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = language;

    recognitionRef.current = recognition;

    recognition.onstart = () => {
      setIsListening(true);
      setError("");
    };

    recognition.onresult = (event) => {
      const transcript =
        event.results[event.results.length - 1][0].transcript;

      if (transcript.trim()) {
        callbackRef.current(transcript.trim());
      }
    };

    recognition.onerror = (event) => {
      if (
        event.error !== "no-speech" &&
        event.error !== "aborted"
      ) {
        setError(event.error);
      }

      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    return () => {
      recognition.abort();
      recognitionRef.current = null;
    };
  }, [language]);

  function startListening() {
    if (!recognitionRef.current) {
      setError("Speech recognition is unavailable.");
      return;
    }

    try {
      recognitionRef.current.start();
    } catch {
      setError("Voice input is already active.");
    }
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setIsListening(false);
  }

  return {
    isListening,
    error,
    startListening,
    stopListening,
  };
}