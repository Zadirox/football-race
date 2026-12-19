// The service calls this hook only after the actual visible question/board is rendered.
export function markPresented(s,key){
 if(!key||s.result)return false;
 const seen=s.presented??=[];
 if(seen.includes(key))return false;
 seen.push(key);return true;
}
