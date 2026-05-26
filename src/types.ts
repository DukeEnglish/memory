export interface Occurrence {
  timestamp: string;
  text: string;
}

export interface Idea {
  id: string;
  userId?: string; // UID of user owner
  rawText: string;
  createdAt: string; // ISO-8601 string
  title: string;
  summary: string;
  category: string;
  tags: string[];
  hasReminder: boolean;
  deadlineText: string;
  predictedReminderTime: string | null; // ISO-8601 UTC string
  isCompleted: boolean;
  reminded: boolean;
  weight?: number; // frequency weight
  occurrences?: Occurrence[]; // repeat occurrences text & timestamp backlog
}

export type ActiveTab = "capture" | "ledger" | "notifications" | "graph";
