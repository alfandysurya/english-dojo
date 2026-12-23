// Every number and switch the learning rules use, in one place.
// PROPOSED rules come from the technical spec and are waiting for Alfandy's yes or no: change them here.
export const RULES = {
  points: { perStage: 100, max: 400, reviewRight: 100, miss: 30, forgot: 50, extraRight: 10, extraPerDay: 30 },
  /** Days until the next check, by the stage a right review leads to. */
  waitDays: [0, 1, 3, 7, 30],
  /** Waits of 7 days or more vary by up to this share, so one big day doesn't all come due together. */
  jitter: 0.1,
  jitterFromDays: 7,
  goodFactor: 1.5,

  reviewRound: 20,
  lessonQuestions: 12,
  /** New lessons pause above this many due reviews. */
  pauseAboveDue: 100,

  /** PROPOSED: a right Recall answer on a Mastered item moves its Recognize check to this many days after Recall's. */
  masteredRecallPostponesRecognize: true,
  recognizeDaysAfterRecall: 3,
  /** PROPOSED: new items average `pace` over three days, with at most 1.5 times the pace in one day. */
  paceDayFactor: 1.5,
  paceDays: 3,
  /** PROPOSED: a typed synonym gets one retry with the first letter shown (false: it is simply wrong). */
  synonymRetry: true,
  /** PROPOSED: items known in the placement check start at Familiar, first reviews spread over this many days. */
  placement: { startStage: 2, spreadDays: 30, unitsPerBlock: 5, questions: 4, pass: 3 },

  xp: { lesson: 10, perfect: 5, game: 5, review: 1, reviewPerDay: 20 },
  /** The last days before the exam stay free of new items. */
  examBufferDays: 14,
} as const;
