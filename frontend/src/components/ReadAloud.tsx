import { useEffect, useState } from "react";

const supported = typeof window !== "undefined" && "speechSynthesis" in window;

/** Reads text aloud with the browser's built-in speech (no API, works offline). Press again to stop. */
export default function ReadAloud({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);

  // Stop talking if the text changes (new document) or the component goes away.
  useEffect(() => {
    return () => {
      if (supported) window.speechSynthesis.cancel();
    };
  }, [text]);

  if (!supported) return null;

  function stop() {
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }

  function start() {
    const synth = window.speechSynthesis;
    synth.cancel();
    // Chrome silently stops long utterances, so speak one sentence at a time.
    const sentences = text.match(/[^.!?\n]+[.!?]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
    sentences.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence);
      u.lang = "en-IN";
      u.rate = 0.9;
      if (i === sentences.length - 1) u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      synth.speak(u);
    });
    setSpeaking(true);
  }

  return (
    <button className="btn" onClick={speaking ? stop : start} aria-pressed={speaking}>
      {speaking ? "⏹ Stop reading" : "🔊 Listen to this"}
    </button>
  );
}
