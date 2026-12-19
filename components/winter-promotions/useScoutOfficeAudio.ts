"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { acquireRewardCinematicAudio, isMuted, subscribeMuted } from "@/lib/audio";
import { readWinterMixer, winterMixerEvent } from "../winter-eggs/winter-mixer-levels";
import { masterRewardCue } from "./reward-assets";

type Cue = "folder" | "paper" | "stamp" | "draft" | "crowd";
type Options = { active: boolean; enabled?: boolean; volume?: number };

const BASE = "/sounds/winter-immersion";
const SOURCES: Record<Cue, string> = {
  folder: BASE + "/scout-file.ogg",
  paper: BASE + "/scout-paper.ogg",
  stamp: BASE + "/stamp.ogg",
  draft: masterRewardCue("draft"),
  crowd: "/triumph-cinema/audio/master/crowd.ogg",
};
const GAINS = { loop: .85, folder: .62, paper: .52, stamp: .67, draft: .63, crowd: .34 } as const;
const deferredCue = (path: string) => {
  const cue=new Audio();
  cue.preload="none";
  cue.src=path;
  return cue;
};

export function useScoutOfficeAudio({ active, enabled = true, volume = 1 }: Options) {
  const [mix, setMix] = useState({ muted: true, room: 0, foley: 0 });
  useEffect(() => {
    if (!active) return;
    const sync = () => {
      const levels = readWinterMixer();
      let muted = false;
      try { muted = isMuted(); } catch { /* Storage can be blocked independently of media. */ }
      setMix({ muted, room: levels.master * levels.ambience, foley: levels.master * levels.sfx });
    };
    sync();
    const unsubscribe = subscribeMuted(sync);
    window.addEventListener(winterMixerEvent, sync);
    window.addEventListener("storage", sync);
    return () => {
      unsubscribe();
      window.removeEventListener(winterMixerEvent, sync);
      window.removeEventListener("storage", sync);
    };
  }, [active]);
  const scale = enabled && !mix.muted ? Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0)) : 0;
  const roomScale = scale * mix.room;
  const effectScale = scale * mix.foley;
  const room = useRef(roomScale);
  const foley = useRef(effectScale);
  const scene = useRef<{ loop: HTMLAudioElement; cue: Record<Cue, HTMLAudioElement> } | null>(null);
  const start = useRef<null | (() => void)>(null);
  const fade = useRef(0);

  useEffect(() => {
    if (!active) return;
    const releaseMusic = acquireRewardCinematicAudio();
    const loop = new Audio(BASE + "/scout-office.ogg");
    loop.loop = true;
    loop.volume = 0;
    const cue = {
      folder: deferredCue(SOURCES.folder),
      paper: deferredCue(SOURCES.paper),
      stamp: deferredCue(SOURCES.stamp),
      draft: deferredCue(SOURCES.draft),
      crowd: deferredCue(SOURCES.crowd),
    };
    scene.current = { loop, cue };
    let stopped = false;
    let pending = false;
    function play() {
      if (stopped || document.hidden || !room.current || !loop.paused || pending) return;
      pending = true;
      void loop.play().then(() => {
        if (stopped || document.hidden || !room.current) { loop.pause(); return; }
        cancelAnimationFrame(fade.current);
        const t0 = performance.now();
        function ramp(t: number) {
          if (stopped) return;
          const progress = Math.max(0, Math.min(1, (t - t0) / 480));
          loop.volume = GAINS.loop * room.current * progress;
          if (progress < 1) fade.current = requestAnimationFrame(ramp);
        }
        fade.current = requestAnimationFrame(ramp);
      }).catch(() => { /* Wait for the next legitimate browser interaction. */ })
        .finally(() => { pending = false; });
    }
    const handleVisibility = () => {
      if (!document.hidden) {
        play();
        return;
      }
      cancelAnimationFrame(fade.current);
      loop.volume = 0;
      loop.pause();
      for (const clip of Object.values(cue)) clip.pause();
    };
    start.current = play;
    play();
    document.addEventListener("pointerup", play, true);
    document.addEventListener("keydown", play, true);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      stopped = true;
      scene.current = null;
      start.current = null;
      cancelAnimationFrame(fade.current);
      document.removeEventListener("pointerup", play, true);
      document.removeEventListener("keydown", play, true);
      document.removeEventListener("visibilitychange", handleVisibility);
      for (const clip of [loop, ...Object.values(cue)]) {
        clip.pause();
        clip.removeAttribute("src");
        clip.load();
      }
      releaseMusic();
    };
  }, [active]);

  useEffect(() => {
    room.current = roomScale;
    foley.current = effectScale;
    const audio = scene.current;
    if (!audio) return;
    if (!roomScale) {
      cancelAnimationFrame(fade.current);
      audio.loop.volume = 0;
      audio.loop.pause();
    } else {
      if (!audio.loop.paused) audio.loop.volume = GAINS.loop * roomScale;
      start.current?.();
    }
    for (const cue of Object.keys(audio.cue) as Cue[]) {
      audio.cue[cue].volume = GAINS[cue] * effectScale;
      if (!effectScale) audio.cue[cue].pause();
    }
  }, [roomScale, effectScale]);

  return useCallback((cue: Cue) => {
    const clip = scene.current?.cue[cue];
    if (!clip || document.hidden || !foley.current) return;
    clip.volume = GAINS[cue] * foley.current;
    clip.currentTime = 0;
    void clip.play().catch(() => { /* Authentication and playback remain independent. */ });
  }, []);
}
