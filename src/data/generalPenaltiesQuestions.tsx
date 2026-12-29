/**
 * `field` is where a general penalty sheet keeps the penalty, and
 * `championshipField` is where a championship sheet keeps it.
 */
export const generalPenaltiesQuestions = [
  {
    id: 1,
    field: "field1",
    championshipField: "field19",
    questionText: "Reflection longer than 1 page",
    pointValue: 5, // confirmed by Melissa, Nov 2026
    penaltyType: "Journal",
    isIncrement: false,
    yesOrNo: "Yes",
    pointText: "-5 points",
    incrementLowerBound: undefined,
    incrementUpperBound: undefined,
  },
  {
    id: 2,
    field: "field2",
    championshipField: "field20",
    // Melissa, Nov 2026: -5 for going over 5 minutes; judges stop it at 6.
    questionText: "Presentation over 5 minutes (stopped at 6 minutes)",
    pointValue: 5,
    penaltyType: "Presentation",
    isIncrement: false,
    yesOrNo: "Yes",
    pointText: "-5 points",
    incrementLowerBound: undefined,
    incrementUpperBound: undefined,
  },
  {
    id: 3,
    field: "field3",
    championshipField: "field21",
    // No longer used (Melissa, Nov 2026: no -10 at 6 minutes). Kept so the
    // fields after it keep their place and old scores still show to organizers.
    retired: true,
    questionText: "Presentation is 6 minutes and cut off",
    pointValue: 10,
    penaltyType: "Presentation",
    isIncrement: false,
    yesOrNo: "Yes",
    pointText: "-10 points",
    incrementLowerBound: undefined,
    incrementUpperBound: undefined,
  },
  {
    id: 4,
    field: "field4",
    championshipField: "field22",
    questionText: "Machine Over Dim. Max. 5’x5’x5’",
    pointValue: 10,
    penaltyType: "Machine Specification",
    isIncrement: false,
    yesOrNo: "Yes",
    pointText: "-10 points",
    incrementLowerBound: undefined,
    incrementUpperBound: undefined,
  },
  {
    id: 5,
    field: "field5",
    championshipField: "field23",
    // 2026 Handbook p.3: too many OR too few steps is one 10-point penalty.
    questionText: "Wrong Number of Steps (Too Many or Too Few) - Sr. 15-20 Steps / Jr. 10-15 Steps",
    pointValue: 10,
    penaltyType: "Machine Specification",
    isIncrement: false,
    yesOrNo: "Yes",
    pointText: "-10 points",
    incrementLowerBound: undefined,
    incrementUpperBound: undefined,
  },
  {
    id: 6,
    field: "field6",
    championshipField: "field24",
    // 2026 Handbook p.3: 10 points in total, however many steps are unlabeled.
    questionText: "Steps Not Labeled (10 points total, any number of steps)",
    pointValue: 10,
    penaltyType: "Machine Specification",
    isIncrement: false,
    yesOrNo: "Yes",
    pointText: "-10 points",
    incrementLowerBound: undefined,
    incrementUpperBound: undefined,
  },
  {
    id: 7,
    field: "field7",
    championshipField: "field25",
    questionText: "SR ONLY: Less Than 4 Adv Components",
    pointValue: 10,
    penaltyType: "Machine Specification",
    incrementLowerBound: 0,
    incrementUpperBound: 4,
    isIncrement: true,
    pointText: "-10 points per missing component",
    yesOrNo: undefined,
  },
  {
    id: 8,
    field: "field8",
    // Not field26: run penalties start there on championship sheets.
    championshipField: "field43",
    // 2026 Handbook: 2 electronic steps are free, each one after that is -10.
    questionText: "Extra Electronic Steps (2 allowed, count only the extra ones)",
    pointValue: 10,
    penaltyType: "Machine Specification",
    incrementLowerBound: 0,
    incrementUpperBound: 1000,
    isIncrement: true,
    pointText: "-10 points per extra step",
    yesOrNo: undefined,
  },
];

/** The penalties judges can still give. */
export const activeGeneralPenalties = generalPenaltiesQuestions.filter(
  (question) => !question.retired
);
