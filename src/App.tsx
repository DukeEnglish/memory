import React, { useState, useEffect } from "react";
import { ActiveTab, Idea } from "./types";
import CaptureTab from "./components/CaptureTab";
import LedgerTab from "./components/LedgerTab";
import NotificationsCenter from "./components/NotificationsCenter";
import ReminderAlertOverlay from "./components/ReminderAlertOverlay";
import GraphTab from "./components/GraphTab";
import { 
  auth, 
  googleProvider, 
  signInWithPopup, 
  signOut,
  db
} from "./lib/firebase";
import { 
  collection, 
  doc, 
  setDoc, 
  getDocs, 
  query, 
  where, 
  deleteDoc 
} from "firebase/firestore";
import { onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { 
  Mic, 
  BookOpen, 
  Bell, 
  Sparkles, 
  AlertCircle, 
  RefreshCw, 
  Layers, 
  LogIn, 
  LogOut, 
  ShieldCheck, 
  User, 
  CloudLightning 
} from "lucide-react";

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("capture");
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState<Idea | null>(null);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Authentication States
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isGuestMode, setIsGuestMode] = useState<boolean>(() => {
    return localStorage.getItem("ts_guest_mode") === "true";
  });

  // Track Auth State changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthLoading(false);
      if (firebaseUser) {
        setIsGuestMode(false);
        localStorage.setItem("ts_guest_mode", "false");
      }
    });
    return () => unsubscribe();
  }, []);

  // 1. Fetch ideas from real fullstack database, scoped by User UID if logged in
  const fetchIdeas = async () => {
    try {
      if (user) {
        // Direct Firestore query securely carried by browser's user token
        const colRef = collection(db, "ideas");
        const q = query(colRef, where("userId", "==", user.uid));
        const snap = await getDocs(q);
        const fetchedIdeas: Idea[] = [];
        snap.forEach((docSnap) => {
          fetchedIdeas.push(docSnap.data() as Idea);
        });
        fetchedIdeas.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setIdeas(fetchedIdeas);
        setErrorMessage(null);
      } else {
        // Guest mode fallback
        const res = await fetch(`/api/ideas?userId=unauthenticated`);
        if (!res.ok) throw new Error("Failed to fetch ideas list");
        const data = await res.json();
        if (data.success && Array.isArray(data.ideas)) {
          setIdeas(data.ideas);
          setErrorMessage(null);
        }
      }
    } catch (err: any) {
      console.error("Fetch ideas error:", err);
      setErrorMessage("Error communicating with full-stack server. Fallback is active.");
    }
  };

  // Re-fetch when user/auth state shifts
  useEffect(() => {
    if (user || isGuestMode) {
      fetchIdeas();
    }
  }, [user, isGuestMode]);

  // 2. Real-time clock ticking and checking for reminder alarms
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);

      // Check for active alerts due
      ideas.forEach((idea) => {
        if (
          idea.hasReminder &&
          idea.predictedReminderTime &&
          !idea.reminded &&
          !idea.isCompleted
        ) {
          const reminderTime = new Date(idea.predictedReminderTime);
          if (now.getTime() >= reminderTime.getTime()) {
            triggerAlarm(idea);
          }
        }
      });
    }, 2000); // Check every 2 seconds

    return () => clearInterval(timer);
  }, [ideas]);

  // Google Login handling
  const handleGoogleLogin = async () => {
    try {
      setErrorMessage(null);
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      console.error("Google authentication failed:", err);
      setErrorMessage("登录失败/Authentication failed. Please verify popup permissions.");
    }
  };

  // Log out handling
  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setIdeas([]);
      setIsGuestMode(false);
      localStorage.removeItem("ts_guest_mode");
    } catch (err) {
      console.error("SignOut failed:", err);
    }
  };

  const handleEnterAsGuest = () => {
    setIsGuestMode(true);
    localStorage.setItem("ts_guest_mode", "true");
  };

  // Try creating procedural sound alert
  const playChimeSound = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(440.00, ctx.currentTime); // A4
      osc.frequency.setValueAtTime(554.37, ctx.currentTime + 0.15); // C#5
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.3); // E5
      osc.frequency.setValueAtTime(880.00, ctx.currentTime + 0.45); // A5

      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.75);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.8);
    } catch (err) {
      console.warn("Chime playback failed gracefully:", err);
    }
  };

  // Triggering the alert alarm visually & with audio & push notifications
  const triggerAlarm = async (idea: Idea) => {
    playChimeSound();

    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(`⏰ Reminder: ${idea.title}`, {
          body: idea.summary,
          icon: "/favicon.ico",
        });
      } catch (err) {
        console.warn("Could not display browser Notification:", err);
      }
    }

    setActiveAlarm(idea);

    setIdeas((prev) =>
      prev.map((i) => (i.id === idea.id ? { ...i, reminded: true } : i))
    );

    try {
      if (user) {
        await setDoc(doc(db, "ideas", idea.id), { reminded: true }, { merge: true });
      } else {
        await fetch(`/api/ideas/${idea.id}?userId=unauthenticated`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reminded: true }),
        });
      }
    } catch (err) {
      console.error("Could not record fired status to backend database:", err);
    }
  };

  // 3. Save new idea text thought
  const handleSaveIdea = async (rawText: string) => {
    setIsSaving(true);
    try {
      const clientTimeISO = new Date().toISOString();
      
      if (user) {
        // Authenticated user: Parse idea text via server-side Gemini, then save direct to Firestore
        const compactHistory = ideas.map(i => ({
          id: i.id,
          title: i.title,
          summary: i.summary,
          category: i.category
        }));

        const res = await fetch("/api/ideas/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            rawText,
            clientTime: clientTimeISO,
            history: compactHistory
          })
        });

        if (!res.ok) throw new Error("Failed to parse idea");
        const data = await res.json();

        if (data.success && data.parsed) {
          const parsed = data.parsed;

          if (parsed.isDuplicate && parsed.duplicateOfId) {
            // Find duplicate and perform atomic merge/update
            const existingIdx = ideas.findIndex(i => i.id === parsed.duplicateOfId);
            if (existingIdx !== -1) {
              const existing = { ...ideas[existingIdx] };
              existing.weight = (existing.weight || 1) + 1;
              if (!existing.occurrences) {
                existing.occurrences = [
                  { timestamp: existing.createdAt, text: existing.rawText }
                ];
              }
              existing.occurrences.push({
                timestamp: clientTimeISO,
                text: rawText
              });

              existing.summary = parsed.summary || existing.summary;
              existing.isCompleted = false;
              existing.reminded = false;
              if (parsed.predictedReminderTime) {
                existing.predictedReminderTime = parsed.predictedReminderTime;
                existing.deadlineText = parsed.deadlineText || "Rescheduled";
              }

              // Save direct to Firestore
              await setDoc(doc(db, "ideas", existing.id), existing);

              setIdeas((prev) => {
                const updated = [...prev];
                updated[existingIdx] = existing;
                return updated;
              });
              setErrorMessage(null);
              setActiveTab("ledger");
              setIsSaving(false);
              return;
            }
          }

          // New formatted idea creation
          const newId = "_" + Math.random().toString(36).substr(2, 9);
          const newIdea: Idea = {
            id: newId,
            userId: user.uid,
            rawText,
            createdAt: clientTimeISO,
            title: parsed.title || "My Thought",
            summary: parsed.summary || rawText,
            category: parsed.category || "Other",
            tags: parsed.tags || ["Idea"],
            hasReminder: true,
            deadlineText: parsed.deadlineText || "Automatic Recall",
            predictedReminderTime: parsed.predictedReminderTime,
            isCompleted: false,
            reminded: false,
            weight: 1,
            occurrences: [{ timestamp: clientTimeISO, text: rawText }]
          };

          // Save direct to Firestore securely
          await setDoc(doc(db, "ideas", newId), newIdea);

          setIdeas((prev) => [newIdea, ...prev]);
          setErrorMessage(null);
          setActiveTab("ledger");
        }
      } else {
        // Guest mode fallback: POST directly to server to parse & save in local JSON
        const res = await fetch("/api/ideas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            rawText, 
            clientTime: clientTimeISO,
            userId: "unauthenticated"
          }),
        });

        if (!res.ok) throw new Error("Server rejected request");
        const data = await res.json();

        if (data.success && data.idea) {
          setIdeas((prev) => {
            const filtered = prev.filter((i) => i.id !== data.idea.id);
            return [data.idea, ...filtered];
          });
          setErrorMessage(null);
          setActiveTab("ledger");
        }
      }
    } catch (err: any) {
      console.error("Save idea error:", err);
      setErrorMessage("Capture failed. Saving backup idea in session memory instead.");
      
      const fallbackIdea: Idea = {
        id: "_" + Math.random().toString(36).substr(2, 9),
        userId: user ? user.uid : "unauthenticated",
        rawText,
        createdAt: new Date().toISOString(),
        title: "My Idea Plan",
        summary: rawText,
        category: "Other",
        tags: ["Idea"],
        hasReminder: true,
        deadlineText: "Backup",
        predictedReminderTime: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        isCompleted: false,
        reminded: false,
      };
      setIdeas((prev) => [fallbackIdea, ...prev]);
    } finally {
      setIsSaving(false);
    }
  };

  // 4. Permanently delete an idea
  const handleDeleteIdea = async (id: string) => {
    setIdeas((prev) => prev.filter((i) => i.id !== id));
    if (activeAlarm?.id === id) {
      setActiveAlarm(null);
    }

    try {
      if (user) {
        await deleteDoc(doc(db, "ideas", id));
      } else {
        const res = await fetch(`/api/ideas/${id}?userId=unauthenticated`, { 
          method: "DELETE" 
        });
        if (!res.ok) throw new Error("Conflict during delete");
      }
    } catch (err) {
      console.error("Error deleting id:", err);
    }
  };

  // 5. Toggle completion checkbox
  const handleToggleComplete = async (id: string, isCompleted: boolean) => {
    setIdeas((prev) =>
      prev.map((i) => (i.id === id ? { ...i, isCompleted } : i))
    );

    if (activeAlarm?.id === id && isCompleted) {
      setActiveAlarm(null);
    }

    try {
      if (user) {
        await setDoc(doc(db, "ideas", id), { isCompleted }, { merge: true });
      } else {
        await fetch(`/api/ideas/${id}?userId=unauthenticated`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isCompleted }),
        });
      }
    } catch (err) {
      console.error("Error toggling completion:", err);
    }
  };

  // 6. Generic update Idea handler
  const handleUpdateIdea = async (id: string, updates: Partial<Idea>) => {
    setIdeas((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...updates } : i))
    );

    try {
      if (user) {
        await setDoc(doc(db, "ideas", id), updates, { merge: true });
      } else {
        const res = await fetch(`/api/ideas/${id}?userId=unauthenticated`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        });
        if (!res.ok) throw new Error("Server denied update request");
      }
    } catch (err) {
      console.error("Error updating idea attributes:", err);
    }
  };

  // Loading Screen
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex justify-center items-center p-4">
        <div className="w-full sm:max-w-md h-[400px] bg-slate-900 border border-slate-800 rounded-[30px] flex flex-col justify-center items-center gap-4 text-slate-400">
          <div className="h-10 w-10 border-4 border-teal-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="font-mono text-xs uppercase tracking-widest">ThoughtStream Initializing</span>
        </div>
      </div>
    );
  }

  // Welcome / Login Gate Page
  if (!user && !isGuestMode) {
    return (
      <div className="min-h-screen bg-slate-950 flex justify-center items-center p-0 sm:p-4">
        <div className="w-full sm:max-w-md h-screen sm:h-[820px] bg-slate-900 sm:rounded-[40px] shadow-2xl overflow-hidden flex flex-col border border-slate-800 justify-between p-8 relative">
          
          {/* Top visual accents */}
          <div className="flex flex-col items-center text-center mt-12 gap-5 z-10">
            <div className="h-16 w-16 rounded-3xl bg-teal-500/10 border border-teal-500/20 flex items-center justify-center shadow-lg shadow-teal-500/5">
              <Sparkles className="h-8 w-8 text-teal-400 animate-pulse" />
            </div>
            
            <div>
              <h1 className="font-display font-black text-3xl text-slate-100 uppercase tracking-widest leading-none">
                ThoughtStream
              </h1>
              <span className="text-[10px] text-teal-400 font-mono tracking-widest uppercase mt-2 block">
                Smart Idea Capture with Gemini
              </span>
            </div>

            <p className="text-slate-400 text-sm max-w-xs mt-3 leading-relaxed">
              随时记录、智能分类。连接 Google 账号即可在不同设备间实现极速同步与数据隔离，保障您的想法安全私密。
            </p>
          </div>

          {/* Login actions CTA box */}
          <div className="flex flex-col gap-4 mb-16 z-10">
            {errorMessage && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-2xl px-4 py-3 text-xs text-red-400 text-center flex items-center justify-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Google Sign-In Accent Button */}
            <button
              onClick={handleGoogleLogin}
              className="w-full py-4 bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-500 hover:to-emerald-500 text-slate-950 font-semibold rounded-2xl flex items-center justify-center gap-3 shadow-lg shadow-teal-500/10 hover:shadow-teal-500/20 active:scale-[0.99] transition"
            >
              <LogIn className="h-5 w-5 stroke-[2.5px]" />
              <span className="font-mono text-sm tracking-wide uppercase">使用 Google 账号登录</span>
            </button>

            {/* Unauthenticated / Guest Mode fallback trigger */}
            <button
              onClick={handleEnterAsGuest}
              className="w-full py-3.5 bg-slate-800/40 hover:bg-slate-800/80 border border-slate-700/60 text-slate-350 hover:text-slate-200 text-xs font-semibold rounded-2xl flex items-center justify-center gap-2 transition"
            >
              <span>以游客身份先体验 (数据仅存本地)</span>
            </button>
          </div>

          {/* Minimal visual background grids */}
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] bg-[size:32px_32px] opacity-20 pointer-events-none"></div>
        </div>
      </div>
    );
  }

  // Authenticated Main Viewport
  return (
    <div className="min-h-screen bg-slate-950 flex justify-center items-center p-0 sm:p-4">
      
      {/* Immersive centered viewport card replicating native mobile */}
      <div className="w-full sm:max-w-md h-screen sm:h-[820px] bg-slate-900 sm:rounded-[40px] shadow-2xl overflow-hidden flex flex-col border border-slate-800 relative">
        
        {/* Top Header Panel */}
        <header className="px-6 pt-6 pb-4 bg-slate-900 border-b border-slate-850 flex flex-col gap-1 shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1">
              <Sparkles className="h-5 w-5 text-teal-400 fill-teal-400/10" />
              <h1 className="font-display font-bold text-lg text-slate-100 uppercase tracking-wider">
                ThoughtStream
              </h1>
            </div>

            {/* JetBrains Mono live timezone timer */}
            <div className="text-[11px] font-mono text-slate-400 bg-slate-950/40 border border-slate-800 px-2 py-0.5 rounded">
              {currentTime.toLocaleTimeString("en-US", { hour12: false })}
            </div>
          </div>

          <div className="text-[10px] text-slate-500 font-mono tracking-normal flex items-center justify-between mt-1">
            <span>{currentTime.toLocaleDateString("en", { weekday: "short", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })} (UTC)</span>
            
            {/* Scoped Status / Authentication info bar */}
            <div className="flex items-center gap-3">
              {user ? (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[9px] font-mono font-bold">
                    <ShieldCheck className="h-2.5 w-2.5" />
                    <span>SECURE</span>
                  </div>
                  <button
                    onClick={handleSignOut}
                    className="p-1 text-slate-400 hover:text-rose-450 hover:bg-slate-800/60 rounded"
                    title={`Log out ${user.email}`}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-mono text-amber-400 bg-amber-500/10 border border-amber-500/30 px-1.5 py-0.5 rounded">GUEST</span>
                  <button
                    onClick={() => {
                      setIsGuestMode(false);
                      localStorage.setItem("ts_guest_mode", "false");
                    }}
                    className="text-[9px] text-teal-400 bg-teal-500/10 px-1.5 py-0.5 rounded font-bold hover:bg-teal-500/20"
                  >
                    SIGN IN
                  </button>
                </div>
              )}

              <button
                onClick={fetchIdeas}
                className="p-1 rounded hover:bg-slate-800 text-slate-500 hover:text-slate-350 transition"
                title="Refresh database records"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>
          </div>
        </header>

        {/* Global failure notification banners */}
        {errorMessage && (
          <div className="bg-red-500/10 border-b border-red-500/20 px-5 py-2.5 flex items-start gap-2 text-xs text-red-400">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Scrollable View Content Section */}
        <main className="flex-1 overflow-y-auto px-5 py-3.5 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
          {activeTab === "capture" && (
            <CaptureTab onSaveIdea={handleSaveIdea} isSaving={isSaving} />
          )}

          {activeTab === "ledger" && (
            <LedgerTab
              ideas={ideas}
              onDeleteIdea={handleDeleteIdea}
              onToggleComplete={handleToggleComplete}
              onUpdateIdea={handleUpdateIdea}
            />
          )}

          {activeTab === "notifications" && (
            <NotificationsCenter ideas={ideas} onPlayChimeTest={playChimeSound} />
          )}

          {activeTab === "graph" && (
            <GraphTab ideas={ideas} onSelectIdea={(id) => { setActiveTab("ledger"); }} />
          )}
        </main>

        {/* Interactive Bottom Control Tab Bar */}
        <nav className="h-20 bg-slate-950/80 backdrop-blur-md px-6 border-t border-slate-850 flex items-center justify-around shrink-0 pb-2">
          
          <button
            onClick={() => setActiveTab("capture")}
            className={`flex flex-col items-center gap-1.5 py-1.5 transition ${
              activeTab === "capture"
                ? "text-teal-400 font-semibold"
                : "text-slate-500 hover:text-slate-350"
            }`}
          >
            <Mic className={`h-5 w-5 ${activeTab === "capture" ? "stroke-[2.5px]" : ""}`} />
            <span className="text-[10px] font-mono uppercase tracking-wide">Capture</span>
          </button>

          <button
            onClick={() => setActiveTab("ledger")}
            className={`flex flex-col items-center gap-1.5 py-1.5 transition ${
              activeTab === "ledger"
                ? "text-teal-400 font-semibold"
                : "text-slate-500 hover:text-slate-350"
            }`}
          >
            <div className="relative">
              <BookOpen className={`h-5 w-5 ${activeTab === "ledger" ? "stroke-[2.5px]" : ""}`} />
              {ideas.length > 0 && (
                <span className="absolute -top-1.5 -right-2 bg-teal-500 text-slate-950 text-[9px] font-bold h-4 w-4 rounded-full flex items-center justify-center font-mono">
                  {ideas.length}
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wide">Ledger</span>
          </button>

          <button
            onClick={() => setActiveTab("notifications")}
            className={`flex flex-col items-center gap-1.5 py-1.5 transition ${
              activeTab === "notifications"
                ? "text-teal-400 font-semibold"
                : "text-slate-500 hover:text-slate-350"
            }`}
          >
            <div className="relative">
              <Bell className={`h-5 w-5 ${activeTab === "notifications" ? "stroke-[2.5px]" : ""}`} />
              {ideas.some((i) => i.hasReminder && !i.reminded && !i.isCompleted) && (
                <span className="absolute -top-1 -right-1 bg-amber-500 h-2.5 w-2.5 rounded-full animate-ping"></span>
              )}
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wide">Alerts</span>
          </button>

          <button
            onClick={() => setActiveTab("graph")}
            className={`flex flex-col items-center gap-1.5 py-1.5 transition ${
              activeTab === "graph"
                ? "text-teal-400 font-semibold"
                : "text-slate-500 hover:text-slate-350"
            }`}
          >
            <Layers className={`h-5 w-5 ${activeTab === "graph" ? "stroke-[2.5px]" : ""}`} />
            <span className="text-[10px] font-mono uppercase tracking-wide">Graph</span>
          </button>

        </nav>

        {/* Global Active reminder alarms modal */}
        {activeAlarm && (
          <ReminderAlertOverlay
            idea={activeAlarm}
            onDismiss={() => setActiveAlarm(null)}
            onComplete={(id) => handleToggleComplete(id, true)}
          />
        )}

      </div>
    </div>
  );
}
