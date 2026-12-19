/** Original low-energy material Foley. Synthesized one-shots; no samples or external keys. */
const bank={
 'dossier-page':[.22,4200,.10,202,.13,.033,.081,.22],
 'snow-throw':[.26,1450,.56,230,-.43,.040,.154,.18],
 'snow-hit':[.20,1570,.42,154,-.30,.020,.069,.29],
 'snow-miss':[.17,680,.57,107,-.28,.031,.083,.15],
 'snow-damage':[.23,890,.40,108,-.14,.015,.096,.31],
 'claw-soft':[.23,810,.25,139,-.10,.020,.091,.22],
 'claw-metal':[.35,1890,.10,353,-.015,.026,.148,.27],
 'wh-belt':[.34,960,.16,158,-.17,.071,.172,.12],
 'wh-scan':[.17,1830,.08,502,.02,.037,.082,.14],
 'wh-pack':[.22,1510,.39,191,-.15,.019,.082,.23],
 'wh-ship':[.24,1140,.28,238,.18,.029,.083,.20],
 'wh-defect':[.24,1150,.27,132,-.22,.028,.100,.20],
 'wh-return':[.22,910,.31,174,.13,.026,.093,.19],
 'wh-urgent':[.30,1450,.08,293,.12,.050,.164,.21],
 'santa-brick':[.26,920,.53,106,-.16,.033,.094,.22],
 'santa-gift':[.18,2370,.35,180,-.065,.029,.091,.19],
 'santa-slide':[.22,1020,.60,134,-.16,.048,.095,.16],
 'sport-question':[.23,2240,.11,324,.19,.037,.118,.15],
 'sport-pick':[.12,1260,.20,187,.06,.021,.063,.17],
 'sport-pair':[.14,1460,.14,264,.085,.026,.076,.17],
}
export const materialIds=Object.freeze(Object.keys(bank))
export const materialSampleRate=32000
export function renderMaterial(role,variant){
 const recipe=bank[role];if(!Object.hasOwn(bank,role))return null
 const [duration,cut,noisy,base,glide,attack,tail,peak]=recipe
 const count=Math.floor(duration*materialSampleRate),out=new Float32Array(count)
 const n=(Number(variant)||0)%3, spread=1+(n-1)*.057
 let seed=(0x15497159+materialIds.indexOf(role)*104981+n*193939)>>>0
 let smooth=0,previous=0, largest=.001
 for(let i=0;i<count;i++){
  const t=i/materialSampleRate,x=t/duration
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const raw=seed/2147483648-1
  smooth+=(raw-smooth)*Math.min(.78,2*Math.PI*cut/materialSampleRate)
  // Two-pole softened texture with a deliberate leak for paper and cloth.
  previous+=(smooth-previous)*.31
  const phase=2*Math.PI*base*spread*t*(1+.5*x*glide)
  const resonate=Math.sin(phase)+.23*Math.sin(1.48*phase)*Math.exp(-t*14)+.13*Math.sin(2.19*phase)*Math.exp(-t*19)
  const grain=(previous+.17*smooth)*(1+.22*Math.sin(2*Math.PI*(23+4*n)*t))
  const aperture=Math.min(1,t/attack)**2*Math.exp(-t/tail)*Math.min(1,(duration-t)/.027)**2
  const taps=role==='wh-belt'||role==='dossier-page'?(.78+.22*Math.sin(32*t+1)**4):1
  out[i]=(resonate*(1-noisy)*.58+grain*noisy*1.65)*aperture*taps
  largest=Math.max(largest,Math.abs(out[i]))
 }
 for(let i=0;i<count;i++)out[i]*=peak/largest
 return out
}
