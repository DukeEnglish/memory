import React, { useState } from "react";
import { Idea } from "../types";
import { Search, Trash2, Calendar, Tag, CheckSquare, Square, ChevronDown, ChevronUp, Bell, AlertTriangle, Sparkles, Filter, Edit2, Check, X } from "lucide-react";

interface LedgerTabProps {
  ideas: Idea[];
  onDeleteIdea: (id: string) => Promise<void>;
  onToggleComplete: (id: string, isCompleted: boolean) => Promise<void>;
  onUpdateIdea: (id: string, updates: Partial<Idea>) => Promise<void>;
}

export default function LedgerTab({ ideas, onDeleteIdea, onToggleComplete, onUpdateIdea }: LedgerTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);

  // States for dynamic manual reminder time editing
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [tempDateString, setTempDateString] = useState<string>("");

  // Available Categories for filtering
  const categories = ["All", "Work", "Personal Project", "Financial", "Lifestyle", "Creative Writing", "Productivity", "Gift Idea", "Other"];

  // Filter ideas based on search search text or tags
  const filteredIdeas = ideas.filter((idea) => {
    if (!showCompleted && idea.isCompleted) return false;

    const matchesSearch =
      idea.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      idea.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      idea.rawText.toLowerCase().includes(searchQuery.toLowerCase()) ||
      idea.tags.some((tag) => tag.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesCategory = selectedCategory === "All" || idea.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  // Helper to format ISO dates beautifully
  const formatDateTime = (isoStr: string) => {
    try {
      const date = new Date(isoStr);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return isoStr;
    }
  };

  // Helper to format reminder target in relative terms
  const getRelativeTimeText = (isoStr: string | null) => {
    if (!isoStr) return "";
    try {
      const target = new Date(isoStr);
      const now = new Date();
      const diffMs = target.getTime() - now.getTime();
      const diffMinutes = Math.round(diffMs / 60000);
      const diffHours = Math.round(diffMs / 3600000);
      const diffDays = Math.round(diffMs / 86400000);

      if (diffMs < 0) {
        return "Already triggered";
      }

      if (diffMinutes < 60) {
        return `In ${diffMinutes} minute${diffMinutes !== 1 ? "s" : ""}`;
      }
      if (diffHours < 24) {
        return `In ${diffHours} hour${diffHours !== 1 ? "s" : ""}`;
      }
      return `In ${diffDays} day${diffDays !== 1 ? "s" : ""}`;
    } catch {
      return "";
    }
  };

  const startEditing = (idea: Idea) => {
    setEditingReminderId(idea.id);
    if (idea.predictedReminderTime) {
      try {
        const d = new Date(idea.predictedReminderTime);
        const localISO = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setTempDateString(localISO);
      } catch {
        setTempDateString("");
      }
    } else {
      setTempDateString("");
    }
  };

  const saveReminderTime = async (id: string) => {
    if (!tempDateString) return;
    try {
      const updatedDate = new Date(tempDateString);
      if (!isNaN(updatedDate.getTime())) {
        await onUpdateIdea(id, {
          predictedReminderTime: updatedDate.toISOString(),
          reminded: false,
          deadlineText: "Manually Rescheduled"
        });
      }
    } catch (err) {
      console.error("Failed parsing edited date string", err);
    } finally {
      setEditingReminderId(null);
    }
  };

  // Helper for category label coloring rules
  const getCategoryStyles = (cat: string) => {
    switch (cat) {
      case "Work":
        return "bg-blue-500/10 text-blue-400 border border-blue-500/20";
      case "Personal Project":
        return "bg-purple-500/10 text-purple-400 border border-purple-500/20";
      case "Financial":
        return "bg-green-500/10 text-green-400 border border-green-500/20";
      case "Lifestyle":
        return "bg-teal-500/10 text-teal-400 border border-teal-500/20";
      case "Creative Writing":
        return "bg-pink-500/10 text-pink-400 border border-pink-500/20";
      case "Productivity":
        return "bg-amber-500/10 text-amber-400 border border-amber-500/20";
      case "Gift Idea":
        return "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20";
      default:
        return "bg-slate-500/10 text-slate-400 border border-slate-500/20";
    }
  };

  return (
    <div className="flex flex-col gap-4 py-1">
      {/* Search and category filtering row */}
      <div className="flex flex-col gap-2.5">
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search thoughts, ideas, summaries or #tags..."
            className="w-full bg-slate-800/50 border border-slate-700/60 rounded-xl py-2.5 pl-10 pr-4 text-slate-200 placeholder-slate-500 text-sm focus:outline-none focus:border-teal-550/40 focus:ring-1 focus:ring-teal-500/20 transition"
          />
          <Search className="absolute left-3.5 top-3 h-4.5 w-4.5 text-slate-500" />
        </div>

        {/* Category horizontal scrolling bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
          <div className="flex items-center gap-1.5 shrink-0 text-xs text-slate-500 font-mono select-none">
            <Filter className="h-3.5 w-3.5" />
            <span>FILTER:</span>
          </div>
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-medium transition whitespace-nowrap border ${
                selectedCategory === cat
                  ? "bg-teal-500/20 text-teal-350 border-teal-500/50"
                  : "bg-slate-800/40 text-slate-400 border-slate-700/30 hover:border-slate-700/80"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Ideas ledger count info */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-slate-400 font-mono px-0.5">
        <div className="flex items-center gap-2">
          <span>SHOWING {filteredIdeas.length} OF {ideas.length} IDEAS</span>
          <button
            onClick={() => setShowCompleted(!showCompleted)}
            className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wider select-none transition border duration-150 cursor-pointer ${
              showCompleted
                ? "bg-teal-500/10 text-teal-400 border-teal-550/20"
                : "bg-slate-900/40 text-slate-500 border-slate-800 hover:text-slate-400 hover:border-slate-700/50"
            }`}
          >
            {showCompleted ? "Hide Completed" : "Show Completed"}
          </button>
        </div>
        {ideas.some(i => i.hasReminder) && (
          <span className="flex items-center gap-1 text-amber-400/80">
            <Bell className="h-3.5 w-3.5" />
            <span>{ideas.filter(i => i.hasReminder && !i.reminded).length} ACTIVE REMINDERS</span>
          </span>
        )}
      </div>

      {/* Core card list */}
      <div className="flex flex-col gap-3.5">
        {filteredIdeas.length === 0 ? (
          <div className="bg-slate-800/20 border border-slate-800 rounded-3xl p-10 text-center flex flex-col items-center gap-3">
            <Sparkles className="h-8 w-8 text-slate-600 animate-pulse" />
            <h3 className="font-display text-base font-bold text-slate-400">No ideas found</h3>
            <p className="text-slate-500 text-xs max-w-sm">
              {ideas.length === 0
                ? "You haven't added any thoughts yet. Speak or type your ideas in the first tab!"
                : "No items match your active keyword search or category filter criteria."}
            </p>
          </div>
        ) : (
          filteredIdeas.map((idea) => {
            const isExpanded = expandedCard === idea.id;
            const isOverdue = idea.hasReminder && idea.predictedReminderTime && !idea.isCompleted && new Date(idea.predictedReminderTime) <= new Date();

            return (
              <div
                key={idea.id}
                className={`bg-slate-800/30 hover:bg-slate-800/50 border rounded-2xl p-4.5 transition-all duration-150 flex flex-col gap-3 ${
                  isOverdue
                    ? "border-amber-500/20 bg-amber-955/5"
                    : idea.isCompleted
                    ? "border-slate-800/80 opacity-70"
                    : "border-slate-800 hover:border-slate-700/40"
                }`}
              >
                {/* Meta block: Time + Checkbox */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] text-slate-400 font-mono bg-slate-900/45 px-2 py-0.5 rounded border border-slate-800/60 uppercase">
                      {formatDateTime(idea.createdAt)}
                    </span>
                    {idea.weight && idea.weight > 1 && (
                      <span className="flex items-center gap-1 text-[10px] text-amber-400 bg-amber-400/10 border border-amber-400/20 px-2.5 py-0.5 rounded-md font-mono font-bold uppercase tracking-wider">
                        <Sparkles className="h-3 w-3 animate-pulse text-amber-400" />
                        <span>REPEATS × {idea.weight}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Switch Category Pill */}
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide uppercase ${getCategoryStyles(idea.category)}`}>
                      {idea.category}
                    </span>

                    {/* Completion Task Toggle */}
                    <button
                      onClick={() => onToggleComplete(idea.id, !idea.isCompleted)}
                      className="text-slate-400 hover:text-slate-200 transition"
                      title={idea.isCompleted ? "Mark in progress" : "Mark completed"}
                    >
                      {idea.isCompleted ? (
                        <CheckSquare className="h-5 w-5 text-teal-400" />
                      ) : (
                        <Square className="h-5 w-5 hover:text-teal-400" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Core Title and summary */}
                <div>
                  <h4 className={`font-display text-lg font-bold leading-snug tracking-tight text-slate-100 ${
                    idea.isCompleted ? "line-through text-slate-400" : ""
                  }`}>
                    {idea.title}
                  </h4>
                  <p className="text-slate-350 text-sm mt-1 leading-relaxed">
                    {idea.summary}
                  </p>
                </div>

                {/* Tags lists */}
                {idea.tags && idea.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {idea.tags.map((tag, idx) => (
                      <span key={idx} className="flex items-center gap-1 text-[11px] text-slate-400 bg-slate-900/40 border border-slate-800/80 px-2 py-0.5 rounded-md">
                        <Tag className="h-2.5 w-2.5 text-teal-400/70" />
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Reminders section details */}
                {idea.hasReminder && idea.predictedReminderTime && (
                  <div className={`mt-1.5 p-2.5 rounded-xl flex flex-col gap-2 text-xs font-mono border ${
                    isOverdue
                      ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                      : idea.reminded
                      ? "bg-slate-900/30 text-slate-500 border-slate-800/40"
                      : "bg-teal-500/5 text-teal-400 border-teal-500/10"
                  }`}>
                    {editingReminderId === idea.id ? (
                      <div className="flex flex-col gap-1.5 w-full">
                        <label className="text-[10px] text-teal-400 font-sans font-semibold">EDIT REMINDER TIME (LOCAL):</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="datetime-local"
                            value={tempDateString}
                            onChange={(e) => setTempDateString(e.target.value)}
                            className="bg-slate-900 text-slate-200 border border-slate-700/60 rounded px-2 py-1 flex-1 focus:outline-none focus:border-teal-500 text-xs"
                          />
                          <button
                            onClick={() => saveReminderTime(idea.id)}
                            className="p-1.5 bg-teal-500 hover:bg-teal-600 rounded text-slate-950 transition"
                            title="Save custom time"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setEditingReminderId(null)}
                            className="p-1.5 bg-slate-800 border border-slate-700 hover:bg-slate-700 rounded text-slate-400 transition"
                            title="Cancel edit"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 wd-full">
                        <div className="flex items-center gap-1.5 truncate">
                          <Calendar className={`h-4 w-4 shrink-0 ${isOverdue ? "animate-bounce text-amber-400" : "text-teal-400"}`} />
                          <span className="truncate">
                            Remind: {formatDateTime(idea.predictedReminderTime)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[9px] uppercase tracking-wider text-slate-400">
                            {getRelativeTimeText(idea.predictedReminderTime)}
                          </span>
                          <button
                            onClick={() => startEditing(idea)}
                            className="p-1 text-slate-400 hover:text-teal-400 transition"
                            title="Manually reschedule reminder time"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Drawers toggler to view raw voice transcript words */}
                <div className="border-t border-slate-800/45 pt-2 mt-1 flex items-center justify-between">
                  <button
                    onClick={() => setExpandedCard(isExpanded ? null : idea.id)}
                    className="flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-350 transition"
                  >
                    <span>View original text</span>
                    {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                  </button>

                  <button
                    onClick={() => onDeleteIdea(idea.id)}
                    className="text-slate-500 hover:text-rose-400 p-1 rounded hover:bg-rose-500/10 transition"
                    title="Delete item permanently"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {isExpanded && (
                  <div className="flex flex-col gap-3.5 bg-slate-900/40 border border-slate-800/60 rounded-xl p-3 text-xs leading-relaxed">
                    <div>
                      <span className="text-[10px] text-teal-400 font-mono font-bold block mb-1 uppercase tracking-wider">Latest Input Draft:</span>
                      <p className="text-slate-300 italic font-mono">"{idea.rawText}"</p>
                    </div>
                    {idea.occurrences && idea.occurrences.length > 0 && (
                      <div className="border-t border-slate-800/60 pt-2.5 mt-0.5">
                        <span className="text-[10px] text-amber-400 font-mono font-bold block mb-2 uppercase tracking-wider flex items-center gap-1">
                          <Sparkles className="h-3 w-3 text-amber-400 animate-spin-slow" />
                          History of Recurrences ({idea.occurrences.length})
                        </span>
                        <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-1">
                          {[...idea.occurrences].reverse().map((oc, idx, arr) => (
                            <div key={idx} className="bg-slate-950/50 border border-slate-900/90 p-2.5 rounded-lg flex flex-col gap-1 font-mono text-[11px] text-slate-350">
                              <div className="flex items-center justify-between text-[9px] text-slate-500 pb-0.5 border-b border-slate-900/50">
                                <span>OCCURRENCE #{arr.length - idx}</span>
                                <span>{formatDateTime(oc.timestamp)}</span>
                              </div>
                              <span className="leading-normal">"{oc.text}"</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
