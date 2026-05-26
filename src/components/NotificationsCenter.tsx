import React, { useState, useEffect } from "react";
import { Idea } from "../types";
import { Bell, BellOff, Info, Check, Sparkles, Volume2, ShieldCheck } from "lucide-react";

interface NotificationsCenterProps {
  ideas: Idea[];
  onPlayChimeTest: () => void;
}

export default function NotificationsCenter({ ideas, onPlayChimeTest }: NotificationsCenterProps) {
  const [permission, setPermission] = useState<NotificationPermission>("default");

  useEffect(() => {
    if ("Notification" in window) {
      setPermission(Notification.permission);
    }
  }, []);

  const requestPermission = async () => {
    if (!("Notification" in window)) {
      alert("This browser does not support desktop push notifications.");
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
    } catch (err) {
      console.error("Error demanding notify permission:", err);
    }
  };

  // Extract pending reminders and history
  const pendingReminders = ideas.filter(i => i.hasReminder && !i.isCompleted && !i.reminded);
  const firedReminders = ideas.filter(i => i.hasReminder && i.reminded);

  const formatTime = (isoStr: string) => {
    try {
      return new Date(isoStr).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoStr;
    }
  };

  return (
    <div className="flex flex-col gap-5 py-2">
      <div className="text-center mb-1">
        <h2 className="font-display text-2xl font-bold tracking-tight text-slate-100 flex items-center justify-center gap-2">
          <Bell className="h-5 w-5 text-teal-400" />
          Alerts & Reminders
        </h2>
        <p className="text-slate-400 text-sm mt-1 max-w-sm mx-auto">
          Manage how ThoughtStream schedules, checks, and fires browser voice timers or push updates.
        </p>
      </div>

      {/* Push status module */}
      <div className="bg-slate-800/25 border border-slate-700/40 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between">
          <div className="flex items-start gap-2.5">
            {permission === "granted" ? (
              <div className="h-9 w-9 rounded-xl bg-teal-500/10 flex items-center justify-center border border-teal-500/20 text-teal-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
            ) : (
              <div className="h-9 w-9 rounded-xl bg-slate-800 flex items-center justify-center border border-slate-700 text-slate-400">
                <BellOff className="h-5 w-5" />
              </div>
            )}
            <div>
              <h3 className="text-sm font-semibold text-slate-250">
                {permission === "granted" ? "Browser Push Enabled" : "Browser Push Disabled"}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {permission === "granted"
                  ? "Alerts will pop up on your system lockscreen or dock bar when due!"
                  : "Enable push to fire native system desktop banner cards instantly."}
              </p>
            </div>
          </div>

          <span className="text-[10px] font-mono border uppercase tracking-wide px-2 py-0.5 rounded font-semibold bg-slate-900/60 text-slate-400 border-slate-800">
            {permission}
          </span>
        </div>

        {permission !== "granted" && (
          <button
            onClick={requestPermission}
            className="w-full mt-1 bg-gradient-to-r from-teal-500 to-teal-650 hover:from-teal-600 hover:to-teal-700 text-slate-950 text-xs font-semibold py-2.5 rounded-xl transition shadow"
          >
            Allow Native Audio & Banner Alerts
          </button>
        )}

        <div className="flex items-center justify-between mt-1 pt-3 border-t border-slate-800/60">
          <span className="text-xs text-slate-400">Sound system chime test:</span>
          <button
            onClick={onPlayChimeTest}
            className="flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-350 bg-amber-500/5 hover:bg-amber-500/10 border border-amber-500/15 px-3 py-1.5 rounded-lg transition"
          >
            <Volume2 className="h-3.5 w-3.5" />
            <span>Play Test Tone</span>
          </button>
        </div>
      </div>

      {/* Pending lists */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-mono text-slate-500 uppercase px-1">
          Upcoming Smart Reminders ({pendingReminders.length})
        </h3>
        {pendingReminders.length === 0 ? (
          <p className="text-slate-400 text-xs italic bg-slate-800/10 p-3 rounded-xl border border-slate-800/20 text-center">
            No upcoming/active reminders scheduled. Write an idea stating "remind me next Monday" or "tomorrow morning".
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {pendingReminders.map((r) => (
              <div key={r.id} className="bg-slate-800/15 border border-slate-800/80 p-3 rounded-xl flex items-center justify-between text-xs font-mono">
                <div className="truncate pr-4">
                  <span className="text-slate-200 font-bold block truncate">{r.title}</span>
                  <span className="text-slate-400 text-[10px] block truncate mt-0.5">📅 {formatTime(r.predictedReminderTime!)}</span>
                </div>
                <span className="shrink-0 text-[10px] border border-teal-500/15 bg-teal-500/5 text-teal-450 px-2 py-0.5 rounded-md uppercase font-semibold">
                  Scheduled
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trigger history */}
      <div className="flex flex-col gap-3">
        <h3 className="text-xs font-mono text-slate-500 uppercase px-1">
          Trigger History ({firedReminders.length})
        </h3>
        {firedReminders.length === 0 ? (
          <p className="text-slate-450 text-xs italic text-center p-3">
            None have completed trigger cycle yet.
          </p>
        ) : (
          <div className="flex flex-col gap-2">
            {firedReminders.map((r) => (
              <div key={r.id} className="bg-slate-900/30 border border-slate-900/50 p-3 rounded-xl flex items-center justify-between text-xs font-mono opacity-65">
                <div className="truncate pr-4">
                  <span className="text-slate-400 font-bold block truncate line-through">{r.title}</span>
                  <span className="text-slate-500 text-[10px] block truncate mt-0.5">💥 Fired on: {formatTime(r.predictedReminderTime!)}</span>
                </div>
                <span className="shrink-0 text-[10px] border border-slate-800 bg-slate-800 text-slate-500 px-2 py-0.5 rounded-md uppercase">
                  Fired
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Guide widget box */}
      <div className="bg-slate-900/40 rounded-xl p-3 border border-slate-800/50 flex gap-2.5">
        <Info className="h-5 w-5 text-teal-400/80 shrink-0 mt-0.5" />
        <div className="flex flex-col gap-1 text-[11px] leading-relaxed text-slate-400">
          <h4 className="font-semibold text-slate-300">Intelligent Scheduling Engine:</h4>
          <p>
            When you state reminders naturally (e.g. "next Friday noon"), the embedded Gemini model interprets instructions and plots precise times.
          </p>
          <p className="mt-1">
            Ensure this tab remains opened in the background or mobile viewport - we check current timelines every few seconds to sound custom alert chimes.
          </p>
        </div>
      </div>
    </div>
  );
}
