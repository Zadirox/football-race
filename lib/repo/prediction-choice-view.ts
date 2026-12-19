export type OwnPredictionChoice = { question_id: string; choice: string };

type QuestionWithChoice = { id: string; matchId: string; isBonus: boolean; myChoice: string | null };
type MatchWithChoiceCount = { id: string; myAnswered: number };

/** Overlay one viewer's committed answers without changing cached questions or shared distributions. */
export function projectOwnPredictionChoices<Q extends QuestionWithChoice, M extends MatchWithChoiceCount>(
  questions: readonly Q[],
  matches: readonly M[],
  rows: readonly OwnPredictionChoice[],
) {
  const choices = new Map(rows.map(({ question_id, choice }) => [question_id, choice]));
  const answered = new Map<string, number>();
  const freshQuestions = questions.map((question) => {
    const myChoice = choices.get(question.id) ?? null;
    if (myChoice !== null && !question.isBonus) {
      answered.set(question.matchId, (answered.get(question.matchId) ?? 0) + 1);
    }
    return question.myChoice === myChoice ? question : { ...question, myChoice };
  });
  const freshMatches = matches.map((match) => {
    const myAnswered = answered.get(match.id) ?? 0;
    return match.myAnswered === myAnswered ? match : { ...match, myAnswered };
  });
  return { questions: freshQuestions, matches: freshMatches };
}
