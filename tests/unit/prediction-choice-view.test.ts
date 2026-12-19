import { describe, expect, it } from 'vitest';
import { projectOwnPredictionChoices } from '@/lib/repo/prediction-choice-view';

describe('current viewer prediction readback',()=>{
  it('updates current answers, does not count bonus, and does not mutate the cached questions',()=>{
    const questions=[
      {id:'a',matchId:'m',myChoice:null,isBonus:false},
      {id:'b',matchId:'m',myChoice:'old',isBonus:false},
      {id:'c',matchId:'m',myChoice:null,isBonus:true},
    ];
    const matches=[{id:'m',myAnswered:7},{id:'empty',myAnswered:2}];
    const out=projectOwnPredictionChoices(questions,matches,[{question_id:'a',choice:'home'},{question_id:'c',choice:'2:1'}]);
    expect(out.questions.map(q=>q.myChoice)).toEqual(['home',null,'2:1']);
    expect(out.matches.map(m=>m.myAnswered)).toEqual([1,0]);
    expect(questions.map(q=>q.myChoice)).toEqual([null,'old',null]);
  });
});
