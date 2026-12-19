/** Public UI bounds: keep this in sync with the existing server configuration.
 *  No weights, reward selection, or pool identities are used by the UI. */
const limits = {1:[3,1],2:[4,1],3:[5,1],4:[5,2]} as const;
export function scoutDraftShape(level:number, count:number){
  if(!Number.isInteger(level)||level<1||level>4||!Number.isInteger(count))return null;
  const [cap,picks]=limits[level as keyof typeof limits];
  return count>=picks&&count<=cap?{picks}:null;
}
