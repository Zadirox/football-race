import {describe,expect,it} from 'vitest';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {SECRET_WISH_CUES} from '../../components/art12/secret-wish-audio';

type Metric={file:string;size:number;sha256:string;duration:number;sample_rate:number;channels:number;codec:string;lufs:number;true_peak:number};
const audioRoot=process.env.ART12_TEST_AUDIO_ROOT;
const metricsRoot=process.env.ART12_TEST_AUDIO_METRICS;
const hasLocalAudio=!!audioRoot&&!!metricsRoot;
const metrics=hasLocalAudio?JSON.parse(readFileSync(resolve(metricsRoot,'metrics.json'),'utf8')) as Metric[]:[];
describe.skipIf(!hasLocalAudio)('ART12 original audio delivery',()=>{
  it('contains both playable formats for every event cue and both beds',()=>{
    const names=['theme','post-office',...SECRET_WISH_CUES.filter(cue=>cue!=='jackpot-land'&&cue!=='transfer'&&cue!=='new-year-show'&&cue!=='new-year-train'&&!cue.startsWith('jackpot-music-'))];
    expect(new Set(names).size).toBe(19);expect(metrics).toHaveLength(38);
    for(const name of names){expect(metrics.some(m=>m.file===`${name}.ogg`&&m.codec==='vorbis')).toBe(true);expect(metrics.some(m=>m.file===`${name}.m4a`&&m.codec==='aac')).toBe(true);}
  });
  it('preserves verified local asset hashes and measured levels',()=>{
    for(const row of metrics){const path=resolve(audioRoot!,row.file);expect(statSync(path).size).toBe(row.size);expect(createHash('sha256').update(readFileSync(path)).digest('hex')).toBe(row.sha256);expect(row.sample_rate).toBe(48000);expect(row.duration).toBeGreaterThan(.5);expect(row.true_peak).toBeLessThanOrEqual(-2);expect(row.lufs).toBeLessThanOrEqual(-18);expect(row.lufs).toBeGreaterThanOrEqual(-25);}
  });
  it('uses the exact owner-provided MP3 and separate non-musical landing clips',()=>{
    const root=resolve(audioRoot!);
    expect(createHash('sha256').update(readFileSync(resolve(root,'post-letter-music.mp3'))).digest('hex')).toBe('a30830d9bfafcaefb6031cf64577bb4dfb5273c0a1436f6ba287792692ba766f');
    expect(SECRET_WISH_CUES).toContain('jackpot-land');
    for(const format of ['ogg','m4a'])expect(statSync(resolve(root,`jackpot-land.${format}`)).size).toBeGreaterThan(1000);
  });
  it('contains both measured private transfer edits',()=>{
    const edits=JSON.parse(readFileSync(resolve(metricsRoot!,'transfer-metrics-art12.5.json'),'utf8'));
    expect(edits.source.sha256).toBe('dbdb97b05e726a5e61cda8eeec6527ec615d0d641df69300217a6bf14ea98e4f');
    expect(edits.visual_drop_seconds).toBe(10);expect(edits.bonus_visual_seconds).toEqual([2.775,5.441]);expect(edits.no_tempo_or_pitch_change).toBe(true);
    for(const row of edits.files){expect(createHash('sha256').update(readFileSync(resolve(audioRoot!,row.file))).digest('hex')).toBe(row.sha256);expect(row.duration).toBe(26.02);expect(row.blackout_rms_dbfs).toBeLessThan(row.prior_rms_dbfs-35);expect(row.true_peak_dbtp).toBeLessThan(-3);expect(Math.abs(row.measured_bass_onset_s-10)).toBeLessThanOrEqual(.05);expect(row.bonus_detected).toHaveLength(2);for(let i=0;i<2;i++)expect(Math.abs(row.bonus_detected[i].seconds-edits.bonus_visual_seconds[i])).toBeLessThanOrEqual(.03);}
  });
  it('contains three authenticated, measured JACKPOT cuts',()=>{
    const cuts=JSON.parse(readFileSync(resolve(metricsRoot!,'jackpot-music-metrics-art12.4.json'),'utf8'));
    expect(cuts.source.sha256).toBe('026687eaf5364e3e4f68afd1ab984afd9a16412ca4d6a22f068c9ff8e4b7bdd5');
    expect(cuts.source_drop_s).toBeCloseTo(98.78,2);expect(cuts.variants.map((v:{items:number})=>v.items)).toEqual([7,10,13]);
    for(const v of cuts.variants){expect(Math.abs(v.drop_s-v.last_hero_ideal_s)).toBeLessThan(.2);expect(v.files).toHaveLength(2);for(const row of v.files){expect(SECRET_WISH_CUES).toContain(v.cue);expect(createHash('sha256').update(readFileSync(resolve(audioRoot!,row.file))).digest('hex')).toBe(row.sha256);expect(row.duration).toBeCloseTo(v.duration_s,2);expect(row.true_peak_dbtp).toBeLessThan(-3);expect(Math.abs(row.measured_bass_onset_s-v.drop_s)).toBeLessThan(.09);}}
  });
  it('keeps quiet music and ambience distinct from short cues',()=>{
    const m=metrics.find(x=>x.file==='theme.ogg')!;const room=metrics.find(x=>x.file==='post-office.ogg')!;expect(m.duration).toBeGreaterThan(40);expect(room.duration).toBeGreaterThan(15);expect(m.channels).toBe(2);expect(room.channels).toBe(2);expect(metrics.find(x=>x.file==='voice-midnight.ogg')?.channels).toBe(1);
  });
});

it.skipIf(!hasLocalAudio)('retains the two exact owner-approved show encodings and original train effect',()=>{
 const root=resolve(audioRoot!);for(const [file,sha] of Object.entries({'new-year-show.ogg':'2ace3094d16790c19c58d4d4925b3ca34c641ce8ae628f43f389c5f1f3a45a55','new-year-show.m4a':'232eefdae1434404c43ef850db3eb3f9eb822d8e9913577df8cd1f439eff4df1','new-year-train.mp3':'a3823a69debf4fea49534bd3dbaaf51ef09c733656ef7b4767a1be0618fa3bcf'}))expect(createHash('sha256').update(readFileSync(resolve(root,file))).digest('hex')).toBe(sha);
});
