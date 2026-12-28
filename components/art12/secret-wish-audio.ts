'use client';

import {useCallback,useEffect,useRef,useState} from 'react';
import {acquireRewardCinematicAudio,isMuted as globalMuted,subscribeMuted} from '../../lib/audio';
import {isPackAudioHeld,subscribePackAudio} from '../../lib/ui/pack-audio-ownership';
import {readWinterMixer,winterMixerEvent} from '../winter-eggs/winter-mixer-levels';

export const SECRET_WISH_CUES=['paper','seal','transition','recipient','chimes','fireworks','icons','transfer','jackpot','jackpot-major','jackpot-land','jackpot-music-7','jackpot-music-10','jackpot-music-13','gold','collection','miracle','sender','finale','voice-midnight','voice-post','voice-wait','new-year-show','new-year-train'] as const;
export type SecretWishCue=typeof SECRET_WISH_CUES[number];
export function jackpotMusicCue(count:number):'jackpot-music-7'|'jackpot-music-10'|'jackpot-music-13'{return count<=7?'jackpot-music-7':count<=10?'jackpot-music-10':'jackpot-music-13';}
const musicCue=(cue:SecretWishCue)=>cue==='transfer'||cue==='new-year-show'||cue.startsWith('jackpot-music-');
export const SECRET_WISH_AUDIO_ROOT='/audio/secret-wish';
/** Owner-supplied recording; ART-12.2 exact original; private preview/integration package only. */
export const SECRET_WISH_POST_LETTER_TRACK='post-letter-music';
const storageKey='footballrace:secret-wish-sound:v1';
const voice=(cue:SecretWishCue)=>cue.startsWith('voice-');
const theatrical=(cue:SecretWishCue)=>!voice(cue)&&!['paper','seal','transition','jackpot-land'].includes(cue);
const gain:Record<SecretWishCue,number>={paper:.64,seal:.8,transition:.8,recipient:.87,chimes:.95,fireworks:.82,icons:.92,transfer:1,jackpot:.92,'jackpot-major':.96,'jackpot-land':.65,'jackpot-music-7':1,'jackpot-music-10':1,'jackpot-music-13':1,gold:.93,collection:.91,miracle:.91,sender:.9,finale:.96,'voice-midnight':.96,'voice-post':.96,'voice-wait':.96,'new-year-show':1,'new-year-train':.35};
const clipFor=(name:string)=>{
  const clip=new Audio();
  clip.preload='none';clip.loop=false;
  const supportsOgg=clip.canPlayType('audio/ogg; codecs="vorbis"');
  clip.src=`${SECRET_WISH_AUDIO_ROOT}/${name}.${(name===SECRET_WISH_POST_LETTER_TRACK||name==='new-year-train')?'mp3':supportsOgg?'ogg':'m4a'}`;
  return clip;
};
function savedSettings(){
  try {const saved=JSON.parse(localStorage.getItem(storageKey)||'{}') as {muted?:boolean;volume?:number};return {muted:saved.muted===true,volume:typeof saved.volume==='number'&&Number.isFinite(saved.volume)?Math.max(0,Math.min(1,saved.volume)):.78};}catch{return {muted:false,volume:.78};}
}
function readGlobal(){try{return globalMuted();}catch{return false;}}

/** A single local session per mounted event. No permanent context, timeline or audio on the map. */
export class SecretWishAudioSession {
  private loop:HTMLAudioElement|null=null;
  private clips=new Map<SecretWishCue,HTMLAudioElement>();
  private playing=new Set<SecretWishCue>();
  private live=false;
  private wanted=false;
  private postOffice=true;
  private fadingOut=false;
  private muted=false;
  private volume=.78;
  private release: (()=>void)|null=null;
  private frame:number|null=null;
  private musicTarget:number|null=null;
  private stops:(()=>void)[]=[];
  private last=new Map<SecretWishCue,number>();
  private generation=0;
  private cueTokens=new Map<SecretWishCue,number>();
  private cueFades=new Map<SecretWishCue,number>();
  private startedCues=new Set<SecretWishCue>();
  private pendingLoops=new Set<HTMLAudioElement>();
  constructor(private readonly onPlaying:(status:boolean)=>void=()=>{}){}
  mount(){
    if(this.live||typeof document==='undefined')return;
    this.live=true;
    const sync=()=>this.update();
    const visible=()=>{if(document.hidden)this.pause();else this.update();};
    document.addEventListener('visibilitychange',visible);
    window.addEventListener(winterMixerEvent,sync);
    window.addEventListener('storage',sync);
    this.stops.push(()=>document.removeEventListener('visibilitychange',visible),()=>window.removeEventListener(winterMixerEvent,sync),()=>window.removeEventListener('storage',sync),subscribeMuted(sync),subscribePackAudio(sync));
  }
  private audible(){return this.live&&this.wanted&&!this.muted&&!readGlobal()&&!document.hidden&&!isPackAudioHeld()&&this.volume>0;}
  private scales(){const levels=readWinterMixer();const scale=this.volume*levels.master;return {music:scale*levels.cinematics,sfx:scale*levels.sfx,voice:scale*levels.voice};}
  /** Keep one media element and its position across both letter tabs. */
  setPostOffice(active:boolean){if(this.postOffice===active)return;this.postOffice=active;this.update();}
  settings(muted:boolean,volume:number){this.muted=muted;this.volume=Math.max(0,Math.min(1,Number.isFinite(volume)?volume:0));this.update();}
  start(){
    if(!this.live||typeof Audio==='undefined')return;
    this.wanted=true;
    if(!this.release)this.release=acquireRewardCinematicAudio('fade');
    this.update();
  }
  private ensureBeds(){
    if(!this.loop){this.loop=clipFor(SECRET_WISH_POST_LETTER_TRACK);this.loop.loop=true;this.loop.volume=0;}
  }
  private playBed(a:HTMLAudioElement){
    if(!a.paused||this.pendingLoops.has(a))return;
    this.pendingLoops.add(a);
    const generation=this.generation;
    void a.play().then(()=>{if(generation!==this.generation||!this.audible()||!this.postOffice)a.pause();else this.onPlaying(true);}).catch(()=>{}).finally(()=>{this.pendingLoops.delete(a);if(generation!==this.generation&&this.audible()&&this.postOffice)this.playBed(a);});
  }
  private update(){
    if(!this.audible()){this.pause();return;}
    const levels=this.scales();
    const speech=Array.from(this.playing).some(voice), cinematic=Array.from(this.playing).some(theatrical);
    for(const [cue,clip] of this.clips)if(!this.cueFades.has(cue))clip.volume=musicCue(cue)&&!this.playing.has(cue)?0:Math.min(1,(voice(cue)?levels.voice:musicCue(cue)?levels.music:levels.sfx)*gain[cue]*(speech&&!voice(cue) ? musicCue(cue)?.3:.65 : 1)*(this.playing.has('new-year-show')&&['fireworks','chimes','new-year-train'].includes(cue)?.38:1));
    // A single, byte-identical owner MP3 is the only bed in the letter scope.
    // The old post-office bed intentionally contains fireplace pops; mixing it
    // beneath music made the clean recording sound like it was crackling.
    if(!this.postOffice){this.fadePostOfficeOut();return;}
    this.ensureBeds();
    const loop=this.loop!;
    // Equivalent to ART-12.1's -6 dB render and .42 gain, but without transcoding.
    const target=Math.max(0,Math.min(1,levels.music*.21*(speech ? .2 : cinematic ? .33 : 1)));
    if(this.fadingOut||this.musicTarget!==target){
      if(this.frame!==null)cancelAnimationFrame(this.frame);
      this.fadingOut=false;this.musicTarget=target;
      const from=loop.volume,start=performance.now();
      const ramp=(now:number)=>{if(!this.audible()||!this.postOffice){this.frame=null;return;}const t=Math.max(0,Math.min(1,(now-start)/280));loop.volume=Math.max(0,Math.min(1,from+(target-from)*t));if(t<1)this.frame=requestAnimationFrame(ramp);else this.frame=null;};
      this.frame=requestAnimationFrame(ramp);
    }
    this.playBed(loop);
  }
  private fadePostOfficeOut(){
    if(this.fadingOut)return;
    if(this.frame!==null){cancelAnimationFrame(this.frame);this.frame=null;}
    this.musicTarget=null;
    const loop=this.loop;
    if(!loop||loop.paused){if(loop)loop.volume=0;this.onPlaying(false);return;}
    const from=loop.volume,start=performance.now();
    this.fadingOut=true;
    const ramp=(now:number)=>{
      if(!this.live||this.postOffice){this.fadingOut=false;this.frame=null;return;}
      const t=Math.max(0,Math.min(1,(now-start)/180));
      loop.volume=Math.max(0,Math.min(1,from*(1-t)));
      if(t<1){this.frame=requestAnimationFrame(ramp);return;}
      loop.volume=0;loop.pause();
      this.fadingOut=false;this.frame=null;this.onPlaying(false);
    };
    this.frame=requestAnimationFrame(ramp);
  }
  private ensureCue(cue:SecretWishCue){
    let clip=this.clips.get(cue);
    if(!clip){
      clip=clipFor(cue);if(musicCue(cue))clip.volume=0;
      const finished=()=>{this.playing.delete(cue);this.startedCues.delete(cue);const frame=this.cueFades.get(cue);if(frame!==undefined){cancelAnimationFrame(frame);this.cueFades.delete(cue);}if(this.live)this.update();};
      clip.addEventListener('ended',finished);clip.addEventListener('error',finished);
      this.clips.set(cue,clip);
    }
    return clip;
  }
  /** Load the local transfer excerpt ahead of its explicit user-triggered play; no autoplay. */
  prepareCue(cue:SecretWishCue){
    if(!this.live||this.clips.has(cue))return;
    const clip=this.ensureCue(cue);clip.preload='auto';clip.load();
  }
  /** Actual playback clock for optional accent alignment; never extrapolate a muted or paused cue. */
  getCueTime(cue:SecretWishCue):number|null{
    const clip=this.clips.get(cue);return clip&&this.startedCues.has(cue)&&!clip.paused&&!clip.ended&&Number.isFinite(clip.currentTime)?clip.currentTime:null;
  }
  async play(cue:SecretWishCue,offset=0):Promise<boolean>{
    if(!this.live)return false;
    if(!this.wanted)this.start();
    if(!this.audible())return false;
    const now=performance.now();const previous=this.last.get(cue);if(previous!==undefined&&now-previous<(cue==='jackpot-land'?500:160))return false;this.last.set(cue,now);
    // Avoid competing lines and overlapping category score. Chimes + fireworks
    // deliberately coexist; new speech ducks both music and other cues.
    for(const existing of [...this.playing])if((voice(cue)&&voice(existing))||(theatrical(cue)&&theatrical(existing)&&!(['chimes','fireworks','new-year-show','new-year-train'].includes(cue)&&['chimes','fireworks','new-year-show','new-year-train'].includes(existing))))this.stopCue(existing);
    // A different theatrical scene has priority over any outgoing fade.
    for(const existing of [...this.cueFades.keys()])if(cue===existing||theatrical(cue))this.stopCue(existing);
    const current=this.ensureCue(cue);current.loop=false;
    const token=(this.cueTokens.get(cue)??0)+1;this.cueTokens.set(cue,token);
    this.playing.add(cue);this.update();
    const generation=this.generation;
    const seekAt=Number.isFinite(offset)?Math.max(0,offset):0;
    // On an autoplay-rejected media element Safari/Chromium can ignore a seek
    // before metadata has loaded. Keep the pending resume silent, then seek
    // once the original file has actually started.
    if(seekAt>0)current.volume=0;
    try{current.currentTime=seekAt;}catch{}
    try{
      await current.play();
      if(generation!==this.generation||this.cueTokens.get(cue)!==token||!this.playing.has(cue)||!this.audible()){
        // A cancelled pending request must not restart. Never pause a newer
        // legitimate invocation of the same media element.
        if(!this.playing.has(cue))current.pause();
        return false;
      }
      if(seekAt>0&&Math.abs(current.currentTime-seekAt)>.2){try{current.currentTime=seekAt;}catch{}}
      this.startedCues.add(cue);if(seekAt>0)this.update();return true;
    }catch{
      if(generation===this.generation&&this.cueTokens.get(cue)===token){this.playing.delete(cue);this.startedCues.delete(cue);this.update();}
      return false;
    }
  }
  private stopCue(cue:SecretWishCue){
    const frame=this.cueFades.get(cue);if(frame!==undefined)cancelAnimationFrame(frame);
    this.cueFades.delete(cue);this.startedCues.delete(cue);
    this.cueTokens.set(cue,(this.cueTokens.get(cue)??0)+1);
    const clip=this.clips.get(cue);if(clip){if(musicCue(cue))clip.volume=0;clip.pause();try{clip.currentTime=0;}catch{}}
    this.playing.delete(cue);
  }
  cancelCue(cue:SecretWishCue){
    // Owner-supplied scores remain scoped to their cinematic and result gallery. Exit is
    // immediate for UI, with a bounded 300ms declick on already audible music.
    // Pending requests, mute/hidden/pack ownership, and event close stop hard.
    if(this.cueFades.has(cue))return;
    const clip=this.clips.get(cue);
    if(!musicCue(cue)||!clip||clip.paused||!this.startedCues.has(cue)||!this.audible()){
      this.stopCue(cue);if(this.live)this.update();return;
    }
    this.cueTokens.set(cue,(this.cueTokens.get(cue)??0)+1);
    this.startedCues.delete(cue);this.playing.delete(cue);
    const from=clip.volume,start=performance.now();
    const ramp=(now:number)=>{
      if(!this.audible()||clip.paused){this.stopCue(cue);return;}
      const t=Math.max(0,Math.min(1,(now-start)/300));
      clip.volume=Math.max(0,Math.min(this.scales().music,from*(1-t)));
      if(t<1)this.cueFades.set(cue,requestAnimationFrame(ramp));else this.stopCue(cue);
    };
    this.cueFades.set(cue,requestAnimationFrame(ramp));this.update();
  }
  private pause(){
    ++this.generation;
    this.fadingOut=false;this.musicTarget=null;
    if(this.frame!==null){cancelAnimationFrame(this.frame);this.frame=null;}
    if(this.loop){this.loop.volume=0;this.loop.pause();}
    for(const cue of new Set([...this.playing,...this.cueFades.keys()]))this.stopCue(cue);
    this.playing.clear();this.onPlaying(false);
  }
  stop(){this.wanted=false;this.pause();this.release?.();this.release=null;}
  dispose(){
    this.live=false;this.stop();for(const stop of this.stops.splice(0))stop();
    for(const a of [this.loop,...this.clips.values()])if(a){a.pause();a.removeAttribute('src');a.load();}
    this.loop=null;this.clips.clear();this.last.clear();this.cueTokens.clear();this.startedCues.clear();this.cueFades.clear();this.pendingLoops.clear();
  }
}

/** Mount only inside ART-12. Starts from an explicit legitimate user action. */
export function useSecretWishAudio(active=true,postOffice=true){
  const [muted,setMutedState]=useState(false),[volume,setVolumeState]=useState(.78),[playing,setPlaying]=useState(false);
  const settings=useRef({muted:false,volume:.78});const session=useRef<SecretWishAudioSession|null>(null);
  useEffect(()=>{
    const saved=savedSettings();settings.current=saved;setMutedState(saved.muted);setVolumeState(saved.volume);
    if(!active)return;
    const controller=new SecretWishAudioSession(setPlaying);session.current=controller;controller.mount();controller.setPostOffice(postOffice);controller.settings(saved.muted,saved.volume);
    return()=>{session.current=null;controller.dispose();};
  },[active]);
  useEffect(()=>session.current?.setPostOffice(postOffice),[postOffice]);
  const setSettings=useCallback((patch:Partial<typeof settings.current>)=>{settings.current={...settings.current,...patch};const next=settings.current;setMutedState(next.muted);setVolumeState(next.volume);try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{}session.current?.settings(next.muted,next.volume);if(!next.muted&&next.volume>0)session.current?.start();},[]);
  return {muted,volume,playing,setMuted:useCallback((value:boolean)=>setSettings({muted:value}),[setSettings]),setVolume:useCallback((value:number)=>setSettings({volume:Math.max(0,Math.min(1,Number.isFinite(value)?value:0))}),[setSettings]),start:useCallback(()=>session.current?.start(),[]),stop:useCallback(()=>session.current?.stop(),[]),play:useCallback((cue:SecretWishCue,offset=0)=>session.current?.play(cue,offset)??Promise.resolve(false),[]),prepareCue:useCallback((cue:SecretWishCue)=>session.current?.prepareCue(cue),[]),cancelCue:useCallback((cue:SecretWishCue)=>session.current?.cancelCue(cue),[]),getCueTime:useCallback((cue:SecretWishCue)=>session.current?.getCueTime(cue)??null,[])};
}
