import React, { useState, useEffect, useRef } from "react";
import { Mic, MicOff, Send, Sparkles, AlertCircle, Calendar, Tag, Check, HelpCircle, FileText } from "lucide-react";

interface CaptureTabProps {
  onSaveIdea: (text: string) => Promise<void>;
  isSaving: boolean;
}

export default function CaptureTab({ onSaveIdea, isSaving }: CaptureTabProps) {
  const [text, setText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const [interimTranscript, setInterimTranscript] = useState("");
  const recognitionRef = useRef<any>(null);

  // Suggested voice ideas to inspire the user
  const suggestions = [
    "Remind me tomorrow at 9 AM to draft the marketing proposal.",
    "Idea for a mobile app to map local bike trails, with reminders on weekends.",
    "Gift idea: Dad loves gardening, let's remind me in September for his birthday.",
    "Start drafting the sci-fi short story tonight. Remind me at 8 PM.",
  ];

  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSupported(false);
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "zh-CN"; // Prefers Chinese/English default

    rec.onstart = () => {
      setIsListening(true);
      setInterimTranscript("");
    };

    rec.onresult = (event: any) => {
      let interim = "";
      let final = "";

      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          final += event.results[i][0].transcript;
        } else {
          interim += event.results[i][0].transcript;
        }
      }

      if (final) {
        setText((prev) => prev + (prev ? " " : "") + final);
      }
      setInterimTranscript(interim);
    };

    rec.onerror = (event: any) => {
      console.warn("Speech recognition error:", event.error);
      setIsListening(false);
    };

    rec.onend = () => {
      setIsListening(false);
      setInterimTranscript("");
    };

    recognitionRef.current = rec;

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    };
  }, []);

  const toggleListening = () => {
    if (!supported) return;

    if (isListening) {
      recognitionRef.current.stop();
    } else {
      try {
        setInterimTranscript("");
        recognitionRef.current.start();
      } catch (err) {
        console.error("Failed to start speech recognition:", err);
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || isSaving) return;

    // Save
    onSaveIdea(text.trim()).then(() => {
      setText("");
    });
  };

  return (
    <div className="flex flex-col gap-5 py-2">
      <div className="text-center mb-1">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-100 flex items-center justify-center gap-2">
          <Sparkles className="h-5 w-5 text-amber-400 fill-amber-400" />
          Capture Your Vibe
        </h2>
        <p className="text-slate-400 text-sm mt-1 max-w-sm mx-auto">
          Speak naturally or type your thoughts. Tell Gemini who you are and when to remind you!
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {/* Dynamic Wave Visualization */}
        {isListening && (
          <div className="bg-slate-800/60 border border-teal-500/30 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 animate-pulse">
            <div className="flex items-center gap-1.5 h-8">
              <span className="w-1.5 h-4 bg-teal-400 rounded-full animate-wave-pulse" style={{ animationDelay: "0.1s" }}></span>
              <span className="w-1.5 h-6 bg-teal-300 rounded-full animate-wave-pulse" style={{ animationDelay: "0.3s" }}></span>
              <span className="w-1.5 h-8 bg-teal-400 rounded-full animate-wave-pulse" style={{ animationDelay: "0.5s" }}></span>
              <span className="w-1.5 h-5 bg-teal-300 rounded-full animate-wave-pulse" style={{ animationDelay: "0.7s" }}></span>
              <span className="w-1.5 h-2 bg-teal-400 rounded-full animate-wave-pulse" style={{ animationDelay: "0.9s" }}></span>
            </div>
            <p className="text-xs text-teal-400 font-mono tracking-wide">LISTENING ACTUALLY...</p>
            {interimTranscript && (
              <p className="text-slate-300 text-sm max-w-xs text-center italic bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-700/30">
                "{interimTranscript}"
              </p>
            )}
          </div>
        )}

        {/* Thought Input Field */}
        <div className="relative bg-slate-800/40 border border-slate-700/60 hover:border-slate-600/60 focus-within:border-teal-500/60 rounded-2xl p-4 transition-all duration-200">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type your new idea, thought, or scheduled task here... Or click the mic below to speak."
            className="w-full h-36 bg-transparent text-slate-100 placeholder-slate-500 focus:outline-none resize-none text-base leading-relaxed"
            disabled={isSaving}
          />
          
          <div className="absolute bottom-3 right-3 flex items-center gap-2">
            {text.trim() && (
              <button
                type="button"
                onClick={() => setText("")}
                className="text-slate-400 hover:text-slate-200 text-xs px-2.5 py-1 rounded bg-slate-800 border border-slate-700 transition"
              >
                Clear
              </button>
            )}
            <span className="text-xs text-slate-500 font-mono">
              {text.length} chars
            </span>
          </div>
        </div>

        {/* Big dictation or submit triggers */}
        <div className="flex items-center justify-center gap-6 mt-2">
          {supported ? (
            <button
              type="button"
              onClick={toggleListening}
              className={`h-16 w-16 rounded-full flex items-center justify-center transition-all duration-300 shadow-lg ${
                isListening
                  ? "bg-rose-500 hover:bg-rose-600 ring-4 ring-rose-500/30 text-white animate-bounce"
                  : "bg-teal-500 hover:bg-teal-600 text-slate-950 ring-4 ring-teal-500/20 active:scale-95"
              }`}
              title={isListening ? "Stop listening" : "Start speaking"}
            >
              {isListening ? (
                <MicOff className="h-7 w-7" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </button>
          ) : (
            <div className="text-xs text-slate-500 text-center flex items-center gap-1.5 bg-slate-800/40 px-3.5 py-2 rounded-xl border border-slate-700/40">
              <AlertCircle className="h-4 w-4 text-amber-500 shrink-0" />
              <span>Voice dictation is unsupported on this browser, feel free to type!</span>
            </div>
          )}

          {/* Core submit action */}
          <button
            type="submit"
            disabled={!text.trim() || isSaving}
            className={`px-6 py-3.5 rounded-2xl font-semibold flex items-center gap-2.5 transition-all duration-200 shadow-lg ${
              !text.trim() || isSaving
                ? "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                : "bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-500 hover:to-amber-600 text-slate-950 hover:shadow-amber-500/20 transform hover:-translate-y-0.5 active:translate-y-0"
            }`}
          >
            {isSaving ? (
              <>
                <div className="h-4 w-4 border-2 border-slate-950 border-t-transparent rounded-full animate-spin"></div>
                Analyzing with Gemini...
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                Store Structurally
              </>
            )}
          </button>
        </div>
      </form>

      {/* Suggested prompts cards */}
      <div className="mt-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-2.5 font-mono px-1">
          <HelpCircle className="h-4 w-4 text-teal-400" />
          <span>TRY TALKING LIKE THIS:</span>
        </div>
        <div className="grid grid-cols-1 gap-2">
          {suggestions.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setText(s)}
              className="text-left bg-slate-800/30 hover:bg-slate-800/60 border border-slate-800 hover:border-slate-700 rounded-xl p-3 text-sm text-slate-300 transition duration-150 flex items-start gap-2"
            >
              <FileText className="h-4 w-4 text-amber-400/80 mt-0.5 shrink-0" />
              <span>{s}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
