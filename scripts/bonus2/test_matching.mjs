import assert from 'assert';

// inline minimal copies of functions (kept in sync with build_mapping.mjs)
const CHAR_MAP = {'ø':'o','æ':'ae','å':'a','ß':'ss','ð':'d','þ':'th','ł':'l','ı':'i','đ':'d','ħ':'h','œ':'oe'};
function stripDiacritics(s){ let t=String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,''); t=t.replace(/[øæåßðþłıđħœØÆÅÐÞŁİĐĦŒ]/g,ch=>CHAR_MAP[ch.toLowerCase()] || ch); return t; }
const CYR = {'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'};
function translit(s){ return String(s).replace(/[А-Яа-яЁё]/g,ch=>CYR[ch] ?? CYR[ch.toLowerCase()] ?? ch); }
function normName(s){ if(!s) return ''; let t=translit(String(s)); t=stripDiacritics(t).toLowerCase(); t=t.replace(/[^a-z0-9\s'-]/g,' '); t=t.replace(/\s+/g,' ').trim(); return t; }
function tokens(s){ const n=normName(s); return n? n.split(' ').filter(x=>x && !['jr','sr','ii','iii','iv'].includes(x)) : []; }
function sortedKey(s){ return tokens(s).sort().join(' '); }
function lastName(s){ const t=tokens(s); return t.length?t[t.length-1]:''; }
function firstName(s){ const t=tokens(s); return t.length?t[0]:''; }
function lev(a,b){ if(a===b) return 0; if(!a.length) return b.length; if(!b.length) return a.length; const v0=Array.from({length:b.length+1},(_,i)=>i); const v1=Array.from({length:b.length+1},()=>0); for(let i=0;i<a.length;i++){ v1[0]=i+1; for(let j=0;j<b.length;j++){ const cost=a[i]===b[j]?0:1; v1[j+1]=Math.min(v1[j]+1,v0[j+1]+1,v0[j]+cost);} for(let j=0;j<=b.length;j++) v0[j]=v1[j]; } return v0[b.length]; }
function ratio(a,b){ if(!a&&!b) return 100; if(!a||!b) return 0; const m=Math.max(a.length,b.length); return m===0?100:Math.round((1-lev(a,b)/m)*1000)/10; }
function tokenSortRatio(a,b){ return ratio(sortedKey(a),sortedKey(b)); }
function partialTokenRatio(a,b){ const ta=tokens(a), tb=tokens(b); if(!ta.length||!tb.length) return ratio(normName(a),normName(b)); const [shorter,longer]=ta.length<=tb.length?[ta,tb]:[tb,ta]; let best=ratio(shorter.join(' '),longer.join(' ')); for(let i=0;i<=longer.length-shorter.length;i++){ best=Math.max(best, ratio(shorter.join(' '), longer.slice(i,i+shorter.length).join(' '))); } return best; }
function nameScore(a,b){ const na=normName(a), nb=normName(b); if(!na||!nb) return {score:0,exact:false,tokenSort:0,lastNameExact:false}; const exact=na===nb; let score=Math.max(tokenSortRatio(na,nb), partialTokenRatio(na,nb)); const lnA=lastName(na), lnB=lastName(nb); const lastNameExact=!!lnA && lnA===lnB; const fA=firstName(na), fB=firstName(nb); const aInit=fA.length===1, bInit=fB.length===1; if(lastNameExact && (aInit||bInit)){ const longF=aInit?fB:fA; const shortF=aInit?fA:fB; if(longF.startsWith(shortF)) score=Math.max(score,92); }
  if(lastNameExact && fA && fB && fA[0]===fB[0]) score=Math.max(score,86);
  const ta=tokens(na), tb=tokens(nb); const shorter=ta.length<=tb.length?ta:tb; const longerSet=new Set(ta.length<=tb.length?tb:ta); if(shorter.length>=2 && shorter.every(t=>longerSet.has(t))) score=Math.max(score,96);
  if(exact) score=100; return {score,exact,tokenSort:tokenSortRatio(na,nb),lastNameExact}; }
function normDob(s){ if(!s) return null; const m=String(s).match(/(\d{4})-(\d{2})-(\d{2})/); if(m) return `${m[1]}-${m[2]}-${m[3]}`; const d=new Date(String(s)); if(!Number.isNaN(d.getTime())) return d.toISOString().slice(0,10); return null; }
function dobMatch(a,b){ const da=normDob(a), db=normDob(b); if(!da||!db) return 'unknown'; if(da===db) return 'exact'; if(da.slice(0,4)===db.slice(0,4)) return 'year'; return 'none'; }
function roleGroupFromLsRole(role){ const r=(role||'').toLowerCase(); if(r==='goalkeeper') return 'GK'; if(r==='defender') return 'DEF'; if(r==='midfielder') return 'MID'; if(r==='forward' || r==='attacker') return 'FWD'; return null; }
function scorePair(internal, cand, teamScope){
  const bestName = (() => { let best = nameScore(internal.playerName, cand.name); for(const v of [cand.shortName, cand.firstName && cand.lastName ? `${cand.firstName} ${cand.lastName}` : null]){ if(!v) continue; const n=nameScore(internal.playerName, v); if(n.score>best.score) best=n; } return best; })();
  const internalDob = internal.birthDate || null; const providerDob = cand.birthDate || null; const dob = (internalDob && providerDob) ? dobMatch(internalDob, providerDob) : 'unknown'; const providerDobPresent = !!providerDob;
  const rc = (() => { if(!internal.roleGroup) return null; const rg = roleGroupFromLsRole(cand.role); if(!rg) return null; return rg === internal.roleGroup; })();
  const signals=[]; const risks=[];
  if(bestName.exact) signals.push('name_exact'); else if(bestName.score>=96) signals.push('name_very_strong'); else if(bestName.score>=92) signals.push('name_strong'); else if(bestName.score>=85) signals.push('name_possible'); else if(bestName.score>=75) signals.push('name_weak');
  if(bestName.lastNameExact) signals.push('last_name_exact');
  if(internalDob && providerDob){ if(dob==='exact') signals.push('dob_exact'); else if(dob==='year'){signals.push('dob_year_only'); risks.push('dob_not_exact');} else if(dob==='none') risks.push('dob_mismatch'); }
  else { if(providerDobPresent) signals.push('provider_dob_present'); else risks.push('dob_unknown'); }
  if(teamScope==='same_team_roster') signals.push('same_team_roster'); if(teamScope==='same_national_roster') signals.push('same_national_roster');
  if(rc===true) signals.push('role_compatible'); else if(rc===false) risks.push('role_mismatch'); else risks.push('role_unknown');
  let score = Math.min(45, bestName.score*0.45);
  if(dob==='exact') score += 35; else if(dob==='year') score += 10; else if(dob==='none') score -= 50;
  if(teamScope==='same_team_roster' || teamScope==='same_national_roster') score += 18;
  if(rc===true) score += 4; else if(rc===false) score -= 12;
  if(bestName.exact) score += 3;
  if(!internalDob && providerDobPresent && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && bestName.score>=96) score += 8;
  score = Math.max(0, Math.min(100, Math.round(score*10)/10));
  const autoEligible = Boolean((internalDob && dob==='exact' && bestName.score>=92 && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && rc!==false) || (!internalDob && providerDobPresent && bestName.score>=97 && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && rc!==false) || (!internalDob && providerDobPresent && bestName.exact && (teamScope==='same_team_roster'||teamScope==='same_national_roster') && rc!==false));
  return { score, evidence:{nameScore:bestName.score,nameExact:bestName.exact,tokenSort:bestName.tokenSort,lastNameExact:bestName.lastNameExact,dob,providerDobPresent,teamScope,roleCompatible:rc,signals,risks}, autoEligible };
}
function decide(candidates){
  const sorted=[...candidates].sort((a,b)=>b.score-a.score || Number(b.autoEligible)-Number(a.autoEligible));
  if(sorted.length===0) return {status:'unmatched', reason:'no_candidates', selected:null, candidates:[]};
  const top=sorted[0], second=sorted[1];
  const margin = second ? top.score-second.score : 100;
  if(top.evidence.dob==='none') return {status:'unmatched', reason:'top_candidate_dob_mismatch', selected:null, candidates:sorted.slice(0,8)};
  const multipleAuto = sorted.filter(c=>c.autoEligible).length>1;
  const closeSecond = !!second && second.score>=70 && second.evidence.dob!=='none' && margin < 6;
  const closeName = !!second && second.evidence.nameScore>=92 && margin < 10 && top.evidence.nameScore < 98;
  if(top.autoEligible && !multipleAuto && !closeSecond && !closeName){ return {status:'auto_confirmed', reason:'unique_reliable_match', selected:top, candidates:sorted.slice(0,8)}; }
  if(multipleAuto) return {status:'ambiguous', reason:'multiple_auto_eligible_candidates', selected:top, candidates:sorted.slice(0,8)};
  if(top.autoEligible && (closeSecond||closeName)) return {status:'ambiguous', reason:'close_second_candidate', selected:top, candidates:sorted.slice(0,8)};
  if(top.score>=75){ if(closeSecond) return {status:'ambiguous', reason:'multiple_plausible_candidates', selected:top, candidates:sorted.slice(0,8)}; return {status:'candidate', reason:'insufficient_reliable_evidence', selected:top, candidates:sorted.slice(0,8)}; }
  if(top.score>=55) return {status:'candidate', reason:'weak_candidate', selected:top, candidates:sorted.slice(0,8)};
  return {status:'unmatched', reason:'no_plausible_candidate', selected:null, candidates:sorted.slice(0,8)};
}

let pass=0; let fail=0;
function test(name, fn){ try{ fn(); pass++; console.log('OK  ', name); } catch(e){ fail++; console.log('FAIL', name); console.log(' ', e.message); } }

test('exact name same roster + provider dob => auto_confirmed', ()=>{
  const internal={playerName:'Bukayo Saka', roleGroup:'FWD', birthDate:null};
  const cand={name:'Bukayo Saka', shortName:'Saka B.', birthDate:'2001-09-05', role:'Forward'};
  const s=scorePair(internal,cand,'same_team_roster');
  const d=decide([s]);
  assert.equal(d.status,'auto_confirmed');
});

test('abbreviated SA name vs full name same roster + dob => auto_confirmed', ()=>{
  const internal={playerName:'Bukayo Saka', roleGroup:'FWD', birthDate:null};
  const cand={name:'B. Saka', firstName:'Bukayo', lastName:'Saka', birthDate:'2001-09-05'};
  const s=scorePair(internal,cand,'same_team_roster');
  const d=decide([s]);
  assert.equal(d.status,'auto_confirmed');
});

test('diacritics/translit equivalent => strong', ()=>{
  const internal={playerName:'Martin Ødegaard', roleGroup:'MID', birthDate:null};
  const cand={name:'Martin Odegaard', shortName:'Odegaard M.', birthDate:'1998-12-17', role:'Midfielder'};
  const s=scorePair(internal,cand,'same_team_roster');
  const d=decide([s]);
  assert.equal(d.status,'auto_confirmed');
});

test('DOB mismatch blocks auto confirmation', ()=>{
  const internal={playerName:'John Smith', roleGroup:'DEF', birthDate:'1990-01-01'};
  const cand={name:'John Smith', birthDate:'1992-01-01', role:'Defender'};
  const s=scorePair(internal,cand,'same_team_roster');
  const d=decide([s]);
  assert.notEqual(d.status,'auto_confirmed');
  assert.equal(d.status,'unmatched');
});

test('fuzzy name only without reliable anchor => not auto_confirmed', ()=>{
  const internal={playerName:'Gabriel Silva', roleGroup:'DEF', birthDate:null};
  const cand={name:'Gabriel Santos', birthDate:null, role:'Defender'};
  const s=scorePair(internal,cand,'same_team_roster');
  const d=decide([s]);
  assert.notEqual(d.status,'auto_confirmed');
});

test('two plausible same-name candidates => ambiguous', ()=>{
  const internal={playerName:'Joao Silva', roleGroup:'MID', birthDate:null};
  const c1={name:'Joao Silva', shortName:'Silva J.', birthDate:'1999-01-01', role:'Midfielder'};
  const c2={name:'Joao Silva', shortName:'Silva J.', birthDate:'2000-02-02', role:'Midfielder'};
  const d=decide([scorePair(internal,c1,'same_team_roster'), scorePair(internal,c2,'same_team_roster')]);
  assert.equal(d.status,'ambiguous');
});

test('same last name different person (Bernardo Silva vs Gabriel Silva) not auto', ()=>{
  const internal={playerName:'Bernardo Silva', roleGroup:'MID', birthDate:null};
  const cand={name:'Gabriel Silva', shortName:'Silva G.', birthDate:'1991-05-13', role:'Defender'};
  const s=scorePair(internal,cand,'same_team_roster');
  const d=decide([s]);
  assert.notEqual(d.status,'auto_confirmed');
});

test('role mismatch penalty applied', ()=>{
  const internal={playerName:'Someone Example', roleGroup:'GK', birthDate:null};
  const cand={name:'Someone Example', birthDate:'2000-01-01', role:'Forward'};
  const s=scorePair(internal,cand,'same_team_roster');
  assert.equal(s.evidence.roleCompatible,false);
  assert.notEqual(decide([s]).status,'auto_confirmed');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail?1:0);
