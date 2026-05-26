import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";
import { initializeApp } from "firebase/app";
import { getFirestore, collection, doc, getDocs, getDoc, setDoc, deleteDoc, getDocFromServer, query, where } from "firebase/firestore";

dotenv.config();

const app = express();
const PORT = 3000;
const DB_FILE = path.join(process.cwd(), "ideas-db.json");

enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: null,
      tenantId: null,
      providerInfo: []
    },
    operationType,
    path
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

interface Occurrence {
  timestamp: string;
  text: string;
}

// Helper structures for back compatibility
interface Idea {
  id: string;
  userId?: string;
  rawText: string;
  createdAt: string; // ISO string
  title: string;
  summary: string;
  category: string;
  tags: string[];
  hasReminder: boolean;
  deadlineText: string;
  predictedReminderTime: string | null; // ISO string (UTC)
  isCompleted: boolean;
  reminded: boolean;
  weight?: number;
  occurrences?: Occurrence[];
}

function readDB(): Idea[] {
  try {
    if (!fs.existsSync(DB_FILE)) {
      return [];
    }
    const data = fs.readFileSync(DB_FILE, "utf-8");
    const parsed = JSON.parse(data);
    if (Array.isArray(parsed)) {
      const seen = new Set<string>();
      return parsed.filter((item) => {
        if (!item || !item.id) return false;
        if (seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      });
    }
    return [];
  } catch (error) {
    console.error("Error reading database:", error);
    return [];
  }
}

function writeDB(ideas: Idea[]) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(ideas, null, 2), "utf-8");
  } catch (error) {
    console.error("Error writing database:", error);
  }
}

// Read Firebase Config
const CONFIG_PATH = path.join(process.cwd(), "firebase-applet-config.json");
let firebaseAppConfig: any = null;
try {
  if (fs.existsSync(CONFIG_PATH)) {
    firebaseAppConfig = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf-8"));
  }
} catch (err) {
  console.error("Error reading firebase-applet-config.json:", err);
}

let db: any = null;
// We delegate secure reads and writes to the client-side using their authenticated Google credential token.
// The backend-server acts strictly as a lightweight utility for Gemini parsing, keeping Firestore free of unauthenticated token errors.

async function testFirebaseConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
    console.log("[Firebase] Connection test succeeded");
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    } else {
      console.log("[Firebase] Connection test finished", error instanceof Error ? error.message : "");
    }
  }
}

app.use(express.json());

// Initialize Gemini Client
let ai: GoogleGenAI | null = null;
const API_KEY = process.env.GEMINI_API_KEY;
if (API_KEY) {
  ai = new GoogleGenAI({
    apiKey: API_KEY,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
} else {
  console.warn("WARNING: GEMINI_API_KEY is not defined. AI features will fallback to deterministic rules.");
}

// REST API
app.get("/api/ideas", async (req, res) => {
  const userId = (req.query.userId || req.headers["x-user-id"]) as string | undefined;
  try {
    if (db) {
      const colRef = collection(db, "ideas");
      let snap;
      try {
        if (userId) {
          snap = await getDocs(query(colRef, where("userId", "==", userId)));
        } else {
          // For backward compatibility / anonymous users: fetch where userId does not exist or matches "unauthenticated"
          snap = await getDocs(query(colRef, where("userId", "==", "unauthenticated")));
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, "ideas");
      }
      const ideas: Idea[] = [];
      snap.forEach((docSnap) => {
        ideas.push(docSnap.data() as Idea);
      });
      ideas.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      return res.json({ success: true, ideas });
    } else {
      const rawIdeas = readDB();
      const ideas = userId 
        ? rawIdeas.filter(i => i.userId === userId)
        : rawIdeas.filter(i => !i.userId || i.userId === "unauthenticated");
      return res.json({ success: true, ideas });
    }
  } catch (error) {
    console.error("GET /api/ideas failed:", error);
    const rawIdeas = readDB();
    const ideas = userId 
      ? rawIdeas.filter(i => i.userId === userId)
      : rawIdeas.filter(i => !i.userId || i.userId === "unauthenticated");
    res.json({ success: true, ideas });
  }
});

app.post("/api/ideas/parse", async (req, res) => {
  const { rawText, clientTime, history } = req.body;
  if (!rawText || typeof rawText !== "string") {
    return res.status(400).json({ success: false, error: "rawText is required" });
  }

  const nowStr = new Date().toISOString();
  let title = "Captured Thought";
  let summary = rawText;
  let category = "Other";
  let tags: string[] = ["Idea"];
  let hasReminder = true;
  let deadlineText = "Smart Automatic Recall";
  const oneDayLater = new Date();
  oneDayLater.setHours(oneDayLater.getHours() + 24);
  let predictedReminderTime: string | null = oneDayLater.toISOString();

  if (ai) {
    try {
      const compactHistory = history || [];
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `Analyze the user's idea text and structure it into JSON.
Current Context Time Reference (use this to calculate relative deadlines like 'tomorrow', 'next week', 'in 3 hours'): ${clientTime || nowStr}

Below is a list of ALL existing ideas. Compare the new input with these existing ideas:
${JSON.stringify(compactHistory)}

User Input: "${rawText}"`,
        config: {
          systemInstruction: "You are an intelligent scheduling, semantic understanding, and de-duplication engine. Parse the user input text, extract the core concept, categorize it, and calculate any absolute reminder/deadline timestamp in UTC in relation to the Context Time Reference. ATTENTION: EVERY SINGLE IDEA MUST HAVE A REMINDER SCHEDULED (so hasReminder must be true).\n\nLANGUAGE RULE: You MUST return all user-facing fields ('title', 'summary', 'tags', 'deadlineText') in the SAME language as the User Input. For example, if the User Input is in Chinese, you must write 'title', 'summary', 'tags', and 'deadlineText' in Chinese. Do NOT translate them to English.\n\nDE-DUPLICATION TASK: Determine if this incoming input represents the exact same idea, task, topic, intention, or chore as an existing idea listed in the history. If it is conceptually duplicate or substantially similar, set 'isDuplicate' to true and 'duplicateOfId' to the EXACT id string of the matched parent idea. Otherwise, set 'isDuplicate' to false and 'duplicateOfId' to ''. Keep summary refined to capture any new inputs.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "A short, engaging title (maximum 6 words) representing the idea, written in the same language as the User Input."
              },
              summary: {
                type: Type.STRING,
                description: "A summary of the idea (1 or 2 concise sentences), written in the same language as the User Input."
              },
              category: {
                type: Type.STRING,
                description: "One of the following categories: 'Work', 'Personal Project', 'Financial', 'Lifestyle', 'Creative Writing', 'Productivity', 'Gift Idea', 'Other'."
              },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "2 to 4 keywords extracted as tags for categorization, written in the same language as the User Input."
              },
              hasReminder: {
                type: Type.BOOLEAN,
                description: "True."
              },
              deadlineText: {
                type: Type.STRING,
                description: "Human description of reminder time, written in the same language as the User Input."
              },
              predictedReminderTime: {
                type: Type.STRING,
                description: "ISO-8601 UTC timestamp computed for when this reminder should trigger."
              },
              isDuplicate: {
                type: Type.BOOLEAN,
                description: "True if this text represents a task or topic that is substantially similar to an existing idea ID given in history."
              },
              duplicateOfId: {
                type: Type.STRING,
                description: "The matched duplicate id string, or empty string if no similarity is found."
              }
            },
            required: ["title", "summary", "category", "tags", "hasReminder", "deadlineText", "predictedReminderTime", "isDuplicate", "duplicateOfId"]
          }
        }
      });

      const text = response.text;
      if (text) {
        const parsed = JSON.parse(text.trim());
        return res.json({ success: true, parsed });
      }
    } catch (error) {
      console.error("Error running parser in server:", error);
    }
  }

  return res.json({
    success: true,
    parsed: {
      title,
      summary,
      category,
      tags,
      hasReminder,
      deadlineText,
      predictedReminderTime,
      isDuplicate: false,
      duplicateOfId: ""
    }
  });
});

app.post("/api/ideas", async (req, res) => {
  const { rawText, clientTime, userId } = req.body;
  const activeUserId = userId || (req.headers["x-user-id"] as string) || "unauthenticated";
  
  if (!rawText || typeof rawText !== "string") {
    return res.status(400).json({ success: false, error: "rawText is required" });
  }

  const nowStr = new Date().toISOString();
  
  // Retrieve ideas for de-duplication comparison scoped to current user
  let ideas: Idea[] = [];
  try {
    if (db) {
      const colRef = collection(db, "ideas");
      let snap;
      try {
        snap = await getDocs(query(colRef, where("userId", "==", activeUserId)));
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, "ideas");
      }
      snap.forEach((docSnap) => {
        ideas.push(docSnap.data() as Idea);
      });
      ideas.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    } else {
      const rawIdeas = readDB();
      ideas = rawIdeas.filter(i => i.userId === activeUserId);
    }
  } catch (err) {
    console.error("Error reading ideas:", err);
    ideas = [];
  }

  // Default values
  let title = "Captured Thought";
  let summary = rawText;
  let category = "Other";
  let tags: string[] = ["Idea"];
  let hasReminder = true;
  let deadlineText = "Smart Automatic Recall";
  // Default reminder time: 1 day later
  const oneDayLater = new Date();
  oneDayLater.setHours(oneDayLater.getHours() + 24);
  let predictedReminderTime: string | null = oneDayLater.toISOString();

  if (ai) {
    try {
      const compactHistory = ideas.map(i => ({
        id: i.id,
        title: i.title,
        summary: i.summary,
        category: i.category
      }));

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: `Analyze the user's idea text and structure it into JSON.
Current Context Time Reference (use this to calculate relative deadlines like 'tomorrow', 'next week', 'in 3 hours'): ${clientTime || nowStr}

Below is a list of ALL existing ideas. Compare the new input with these existing ideas:
${JSON.stringify(compactHistory)}

User Input: "${rawText}"`,
        config: {
          systemInstruction: "You are an intelligent scheduling, semantic understanding, and de-duplication engine. Parse the user input text, extract the core concept, categorize it, and calculate any absolute reminder/deadline timestamp in UTC in relation to the Context Time Reference. ATTENTION: EVERY SINGLE IDEA MUST HAVE A REMINDER SCHEDULED (so hasReminder must be true).\n\nLANGUAGE RULE: You MUST return all user-facing fields ('title', 'summary', 'tags', 'deadlineText') in the SAME language as the User Input. For example, if the User Input is in Chinese, you must write 'title', 'summary', 'tags', and 'deadlineText' in Chinese. Do NOT translate them to English.\n\nDE-DUPLICATION TASK: Determine if this incoming input represents the exact same idea, task, topic, intention, or chore as an existing idea listed in the history. If it is conceptually duplicate or substantially similar, set 'isDuplicate' to true and 'duplicateOfId' to the EXACT id string of the matched parent idea. Otherwise, set 'isDuplicate' to false and 'duplicateOfId' to ''. Keep summary refined to capture any new inputs.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: {
                type: Type.STRING,
                description: "A short, engaging title (maximum 6 words) representing the idea, written in the same language as the User Input."
              },
              summary: {
                type: Type.STRING,
                description: "A summary of the idea (1 or 2 concise sentences), written in the same language as the User Input."
              },
              category: {
                type: Type.STRING,
                description: "One of the following categories: 'Work', 'Personal Project', 'Financial', 'Lifestyle', 'Creative Writing', 'Productivity', 'Gift Idea', 'Other'."
              },
              tags: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "2 to 4 keywords extracted as tags for categorization, written in the same language as the User Input."
              },
              hasReminder: {
                type: Type.BOOLEAN,
                description: "True."
              },
              deadlineText: {
                type: Type.STRING,
                description: "Human description of reminder time, written in the same language as the User Input."
              },
              predictedReminderTime: {
                type: Type.STRING,
                description: "ISO-8601 UTC timestamp computed for when this reminder should trigger."
              },
              isDuplicate: {
                type: Type.BOOLEAN,
                description: "True if this text represents a task or topic that is substantially similar to an existing idea ID given in history."
              },
              duplicateOfId: {
                type: Type.STRING,
                description: "The matched duplicate id string, or empty string if no similarity is found."
              }
            },
            required: ["title", "summary", "category", "tags", "hasReminder", "deadlineText", "predictedReminderTime", "isDuplicate", "duplicateOfId"]
          }
        }
      });

      const text = response.text;
      if (text) {
        const parsed = JSON.parse(text.trim());
        const isDuplicate = !!parsed.isDuplicate;
        const duplicateOfId = parsed.duplicateOfId;

        if (isDuplicate && duplicateOfId) {
          const index = ideas.findIndex(i => i.id === duplicateOfId);
          if (index !== -1) {
            const existing = ideas[index];
            existing.weight = (existing.weight || 1) + 1;
            
            if (!existing.occurrences) {
              existing.occurrences = [
                { timestamp: existing.createdAt, text: existing.rawText }
              ];
            }
            existing.occurrences.push({
              timestamp: clientTime || nowStr,
              text: rawText
            });

            // Merge or keep existing
            existing.summary = parsed.summary || existing.summary;
            existing.isCompleted = false; // reset completion to make it active again
            existing.reminded = false; // schedule for rerun alerts
            
            if (parsed.predictedReminderTime) {
              const d = new Date(parsed.predictedReminderTime);
              if (!isNaN(d.getTime())) {
                existing.predictedReminderTime = d.toISOString();
                existing.deadlineText = parsed.deadlineText || "Rescheduled Reminder";
              }
            }

            if (db) {
              try {
                await setDoc(doc(db, "ideas", existing.id), existing);
              } catch (err) {
                handleFirestoreError(err, OperationType.WRITE, `ideas/${existing.id}`);
              }
            } else {
              const rawIdeas = readDB();
              const idx = rawIdeas.findIndex(i => i.id === existing.id);
              if (idx !== -1) {
                rawIdeas[idx] = existing;
              }
              writeDB(rawIdeas);
            }
            return res.json({ success: true, idea: existing, isDuplicate: true });
          }
        }

        title = parsed.title || title;
        summary = parsed.summary || summary;
        category = parsed.category || category;
        tags = parsed.tags || tags;
        hasReminder = true; // systematically force true
        deadlineText = parsed.deadlineText || "Intelligently Planned";
        if (parsed.predictedReminderTime) {
          try {
            const d = new Date(parsed.predictedReminderTime);
            if (!isNaN(d.getTime())) {
              predictedReminderTime = d.toISOString();
            }
          } catch (err) {
            console.error("Invalid dynamic date parsed:", parsed.predictedReminderTime);
          }
        }
      }
    } catch (error) {
      console.error("Error invoking Gemini model, using graceful falling back:", error);
      hasReminder = true;
      deadlineText = "Smart Backup Reminder";
      const tomorrow = new Date();
      tomorrow.setHours(tomorrow.getHours() + 24);
      predictedReminderTime = tomorrow.toISOString();
    }
  } else {
    // Graceful fallback when no key is present
    hasReminder = true;
    deadlineText = "Automatic 24h Reminder";
    const tomorrow = new Date();
    tomorrow.setHours(tomorrow.getHours() + 24);
    predictedReminderTime = tomorrow.toISOString();
  }

  const newIdea: Idea = {
    id: "_" + Math.random().toString(36).substr(2, 9),
    userId: activeUserId,
    rawText,
    createdAt: clientTime || nowStr,
    title,
    summary,
    category,
    tags,
    hasReminder,
    deadlineText,
    predictedReminderTime,
    isCompleted: false,
    reminded: false,
    weight: 1,
    occurrences: [{ timestamp: clientTime || nowStr, text: rawText }]
  };

  if (db) {
    try {
      await setDoc(doc(db, "ideas", newIdea.id), newIdea);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `ideas/${newIdea.id}`);
    }
  } else {
    const rawIdeas = readDB();
    rawIdeas.push(newIdea);
    writeDB(rawIdeas);
  }

  res.json({ success: true, idea: newIdea, isDuplicate: false });
});

app.put("/api/ideas/:id", async (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  const userId = (req.query.userId || req.headers["x-user-id"]) as string | undefined;
  try {
    if (db) {
      const docRef = doc(db, "ideas", id);
      let docSnap;
      try {
        docSnap = await getDoc(docRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `ideas/${id}`);
      }
      if (!docSnap.exists()) {
        return res.status(404).json({ success: false, error: "Idea not found" });
      }
      const existingData = docSnap.data();
      if (existingData.userId && existingData.userId !== (userId || "unauthenticated")) {
        return res.status(403).json({ success: false, error: "Permission denied" });
      }
      const updatedIdea = { ...existingData, ...updates } as Idea;
      try {
        await setDoc(docRef, updatedIdea);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `ideas/${id}`);
      }
      res.json({ success: true, idea: updatedIdea });
    } else {
      const ideas = readDB();
      const index = ideas.findIndex(i => i.id === id);
      if (index === -1) {
        return res.status(404).json({ success: false, error: "Idea not found" });
      }

      const existingData = ideas[index];
      if (existingData.userId && existingData.userId !== (userId || "unauthenticated")) {
        return res.status(403).json({ success: false, error: "Permission denied" });
      }

      ideas[index] = { ...existingData, ...updates };
      writeDB(ideas);
      res.json({ success: true, idea: ideas[index] });
    }
  } catch (error) {
    console.error("Firestore update failed:", error);
    res.status(500).json({ success: false, error: "Cloud database update failed" });
  }
});

app.delete("/api/ideas/:id", async (req, res) => {
  const { id } = req.params;
  const userId = (req.query.userId || req.headers["x-user-id"]) as string | undefined;
  try {
    if (db) {
      const docRef = doc(db, "ideas", id);
      let docSnap;
      try {
        docSnap = await getDoc(docRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `ideas/${id}`);
      }
      if (docSnap.exists()) {
        const existingData = docSnap.data();
        if (existingData.userId && existingData.userId !== (userId || "unauthenticated")) {
          return res.status(403).json({ success: false, error: "Permission denied" });
        }
      }
      try {
        await deleteDoc(docRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `ideas/${id}`);
      }
      res.json({ success: true });
    } else {
      const ideas = readDB();
      const index = ideas.findIndex(i => i.id === id);
      if (index !== -1) {
        const existingData = ideas[index];
        if (existingData.userId && existingData.userId !== (userId || "unauthenticated")) {
          return res.status(403).json({ success: false, error: "Permission denied" });
        }
      }
      const filtered = ideas.filter(i => i.id !== id);
      writeDB(filtered);
      res.json({ success: true });
    }
  } catch (error) {
    console.error("Firestore delete failed:", error);
    res.status(500).json({ success: false, error: "Cloud database delete failed" });
  }
});

async function startServer() {
  // Test Firestore Connection on startup in background
  testFirebaseConnection();

  // Vite integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);

    // Serve index.html transformed by Vite in development
    app.get("*", async (req, res, next) => {
      const url = req.originalUrl;
      try {
        let template = fs.readFileSync(path.resolve(process.cwd(), "index.html"), "utf-8");
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ "Content-Type": "text/html" }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Idea Tracker] Server running on http://localhost:${PORT}`);
  });
}

startServer();
