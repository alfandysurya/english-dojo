// The records the app teaches (content) and the records it keeps about the learner (progress).

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';
export type Skill = 'recognize' | 'recall';
/** 0 New, 1 Learning, 2 Familiar, 3 Strong, 4 Mastered. */
export type Stage = 0 | 1 | 2 | 3 | 4;
export const STAGE_NAMES = ['New', 'Learning', 'Familiar', 'Strong', 'Mastered'] as const;
export const SKILL_NAMES: Record<Skill, string> = { recognize: 'Recognize', recall: 'Recall' };

// ---- content ----
export interface ItemBase {
  id: string; // never changes once published
  level: Level;
  topic: string;
  tags: string[];
  source: string;
  approved: boolean;
}
export interface Word extends ItemBase {
  kind: 'word';
  headword: string;
  type: 'verb' | 'noun' | 'adjective' | 'adverb' | 'preposition' | 'conjunction' | 'phrase';
  meaning: string;
  verb?: { v1: string; v2: string[]; v3: string[]; regular: boolean };
  otherForms?: string[];
  spellings: string[];
  synonyms: { text: string; note?: string }[];
  family: string[];
  examples: string[];
}
export type Pattern = 'verb+noun' | 'adj+noun' | 'adv+adj' | 'verb+adv' | 'noun+prep' | 'verb+prep';
export interface Collocation extends ItemBase {
  kind: 'collocation';
  phrase: string;
  meaning: string;
  gap: string;
  accepted: string[];
  wrongPartners: string[];
  pattern: Pattern;
  linkedWord?: string;
  examples: string[];
}
export interface Grammar extends ItemBase {
  kind: 'grammar';
  title: string;
  rule: string;
  form: string;
  area: string;
  mistake: { wrong: string; right: string; why: string };
  examples: string[];
  practice: string[];
}
export type Item = Word | Collocation | Grammar;
export type Kind = Item['kind'];

export interface Blank { item: string; answer: string; accepted: string[]; cue: string; wrong: string[] }
export interface Sentence { id: string; text: string; grammar?: string; uses: string[]; blanks: Blank[] }
export interface Lesson { id: string; newItems: string[]; sentences: string[] }
export interface Unit { id: string; title: string; level: Level; order: number; topic: string; grammar: string; lessons: Lesson[] }

/** One level's built file. */
export interface LevelContent { level: Level; units: Unit[]; items: Item[]; sentences: Sentence[] }

export const cardId = (itemId: string, skill: Skill): string => `${itemId}#${skill}`;
export const kindOf = (itemId: string): Kind => (itemId.startsWith('w:') ? 'word' : itemId.startsWith('c:') ? 'collocation' : 'grammar');
export const nameOf = (i: Item): string => (i.kind === 'word' ? i.headword : i.kind === 'collocation' ? i.phrase : i.title);
export const meaningOf = (i: Item): string => (i.kind === 'grammar' ? i.rule : i.meaning);

// ---- progress ----
export interface Card {
  id: string;
  itemId: string;
  skill: Skill;
  stage: Stage;
  points: number;
  /** Local study date 'YYYY-MM-DD'. A date, not a moment, so time zones and clock changes can't move it. */
  due: string;
  lapses: number;
  right: number;
  wrong: number;
  lastSeenAt: number | null;
  lastDelta: number;
  lastShield: boolean;
  lastSentence?: string;
  /** Points from lessons and games on `extraDate`, for the daily limit. */
  extraDate?: string;
  extraToday?: number;
  updatedAt: number;
}
export interface LessonRow { id: string; finishedAt: number; accuracy: number; perfect: boolean; placed?: boolean; updatedAt: number }
export type AnswerMode = 'review' | 'lesson' | 'game';
export interface AnswerRow {
  id: string;
  cardId: string;
  at: number;
  mode: AnswerMode;
  right: boolean;
  typed: string;
  sentence?: string;
  stageBefore: Stage;
  delta: number;
  ms: number;
  /** The learner said their answer was right: a case to check in the lesson content. */
  disputed?: boolean;
  updatedAt: number;
}
/** One row per day and device, so two devices never overwrite each other. */
export interface ActivityRow {
  id: string;
  date: string;
  device: string;
  lessonXp: number;
  gameXp: number;
  reviewsRight: number;
  reviewsDone: number;
  newItems: number;
  studyMs: number;
  /** The daily goal on that day, so changing the goal later doesn't rewrite the streak. */
  goal: number;
  updatedAt: number;
}
export interface FreezeRow { week: string; date: string; updatedAt: number }
export interface SettingsRow {
  id: 'me';
  band: number;
  examDate: string | null;
  pace: number;
  dailyGoal: number;
  accent: 'british' | 'american';
  placement: 'open' | 'done';
  /** Best Match pairs time in ms. */
  bestMatch: number | null;
  updatedAt: number;
}
export const DEFAULT_SETTINGS: SettingsRow = {
  id: 'me', band: 6.5, examDate: null, pace: 10, dailyGoal: 20, accent: 'british', placement: 'open', bestMatch: null, updatedAt: 0,
};
/** The tables kept on every device, and what a row in each holds. */
export interface RowOf { cards: Card; lessons: LessonRow; answers: AnswerRow; activity: ActivityRow; freezes: FreezeRow; settings: SettingsRow }
export type SyncedTable = keyof RowOf;
