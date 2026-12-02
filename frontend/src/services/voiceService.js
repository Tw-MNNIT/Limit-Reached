
const speechStateListeners = new Set();

function notifySpeechState(isSpeaking) {
  speechStateListeners.forEach((listener) => listener(isSpeaking));
}

export function subscribeToSpeechState(listener) {
  speechStateListeners.add(listener);

  return () => {
    speechStateListeners.delete(listener);
  };
}

export function speakText(text, language = "en-IN", rate = 1) {
  if (!window.speechSynthesis || !text?.trim()) return;

  window.speechSynthesis.cancel();
  notifySpeechState(false);

  const utterance = new SpeechSynthesisUtterance(text);

  utterance.lang = language;
  utterance.rate = Math.min(1.5, Math.max(0.5, Number(rate) || 1));
  utterance.pitch = 1;

  utterance.onstart = () => {
    notifySpeechState(true);
  };

  utterance.onend = () => {
    notifySpeechState(false);
  };

  utterance.onerror = () => {
    notifySpeechState(false);
  };

  window.speechSynthesis.speak(utterance);
}

export function stopSpeaking() {
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }

  notifySpeechState(false);
}

export function getSpeechLanguage(text, preferredLanguage = "English") {
  if (preferredLanguage === "Hindi") return "hi-IN";

  if (preferredLanguage === "Hinglish") {
    return "hi-IN";
  }

  // Automatically handle Hindi text even when English is selected.
  if (/[\u0900-\u097F]/.test(text || "")) {
    return "hi-IN";
  }

  return "en-IN";
}
