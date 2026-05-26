import React from "react";
import { Idea } from "../types";
import { BellRing, Check, Clock, X, Heart, Sparkles } from "lucide-react";

interface ReminderAlertOverlayProps {
  idea: Idea;
  onDismiss: (id: string) => void;
  onComplete: (id: string) => void;
}

export default function ReminderAlertOverlay({ idea, onDismiss, onComplete }: ReminderAlertOverlayProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border-2 border-amber-500 rounded-3xl p-6 max-w-sm w-full shadow-2xl relative overflow-hidden flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Dynamic gradient background glows */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-amber-500/10 rounded-full filter blur-xl pointer-events-none"></div>

        {/* Header Icon Block */}
        <div className="flex flex-col items-center text-center gap-1 mt-2">
          <div className="h-14 w-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-2 animate-bounce">
            <BellRing className="h-7 w-7" />
          </div>
          <span className="text-[10px] font-mono tracking-widest text-amber-400 font-bold uppercase">Idea Reminders Alert</span>
          <h3 className="font-display text-xl font-bold text-slate-100 mt-1 leading-snug">
            {idea.title}
          </h3>
        </div>

        {/* Structured summary info */}
        <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-4 flex flex-col gap-2">
          <p className="text-slate-200 text-sm leading-relaxed text-center">
            "{idea.summary}"
          </p>
          <div className="flex items-center justify-center gap-2 mt-1">
            <span className="text-[10px] uppercase font-mono bg-slate-900/60 px-2 py-0.5 rounded text-amber-400">
              {idea.category}
            </span>
            {idea.tags && idea.tags.length > 0 && (
              <span className="text-[10px] uppercase font-mono bg-slate-900/40 px-2 py-0.5 rounded text-slate-400">
                #{idea.tags[0]}
              </span>
            )}
          </div>
        </div>

        {/* Actions Button Bar */}
        <div className="flex flex-col gap-2 mt-2">
          <button
            onClick={() => onComplete(idea.id)}
            className="w-full bg-gradient-to-r from-teal-500 to-teal-650 hover:from-teal-600 hover:to-teal-700 text-slate-950 font-bold py-3 px-4 rounded-xl flex items-center justify-center gap-2 shadow-lg transition"
          >
            <Check className="h-4 w-4 stroke-[3px]" />
            Mark Task Completed
          </button>
          
          <button
            onClick={() => onDismiss(idea.id)}
            className="w-full bg-slate-800 hover:bg-slate-700 hover:text-slate-200 border border-slate-700 text-slate-350 py-2.5 px-4 rounded-xl font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <X className="h-4 w-4" />
            Dismiss Alert
          </button>
        </div>
      </div>
    </div>
  );
}
