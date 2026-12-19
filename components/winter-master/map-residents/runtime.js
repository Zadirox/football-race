import { animationProbe64 } from '../animation-v64/probe';
import { ACTOR_PRIORITY, PersonalityDirector } from '../anime-v63/Director';
import { createShuffleBag } from './friends-schedule';
import { ids, meetingSpots, residents, sceneById, solos } from './catalog';
const walkIn = 1.18;
const leaveTime = 1.76;
const hiddenHold = .18;
const homeFade = .64;
const isScheduled = (id) => /^v(?:5[12]|65|68)-shared-/.test(id);
const isNewDialogue = (id) => id === 'shared-newyear' || id.startsWith('v65-shared-') || id.startsWith('v68-shared-');
const smooth = (n) => { const a = clamp(n); return a * a * (3 - 2 * a); };
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const angular = (a, b, q) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * q;
function pathOf(points) {
    const marks = [0];
    for (let i = 1; i < points.length; i++)
        marks[i] = marks[i - 1] + Math.hypot((points[i][0] - points[i - 1][0]) * 20, (points[i][1] - points[i - 1][1]) * 10);
    return { points, marks, length: marks[marks.length - 1] };
}
const paths = Object.fromEntries(residents.map(r => [r.id, pathOf(r.trail)]));
const inside = (box, a) => !box || a.u >= box[0] && a.u <= box[2] && a.v >= box[1] && a.v <= box[3];
export const isResident = (id) => ids.includes(id);
export class ResidentsRuntime {
    personality = new PersonalityDirector();
    enabled = true;
    reduced = false;
    paused = false;
    frequency = 1;
    time = 0;
    view;
    options;
    actors;
    version = 0;
    listeners = new Set();
    placements = new Set();
    ambientRoute = {};
    pathFlavor = (id) => this.ambientRoute[id];
    justRestored = new Set();
    active = null;
    frame = { serial: 0, active: null, caption: null, enabled: true, phase: 'idle' };
    noise;
    soloBags = new Map();
    soloCount = {};
    rareUsed = {};
    visit = null;
    constructor(options = {}) {
        this.options = options;
        this.noise = (options.seed ?? Math.floor(Math.random() * 2147483647)) || 1312;
        this.actors = Object.fromEntries(residents.map(r => [r.id, { u: r.home[0], v: r.home[1], yaw: r.yaw, walk: false, state: 'Idle', action: r.id === 'malder' ? 'Sit' : 'Idle', progress: 0, direction: 1, next: 2 + this.random() * 7, until: 0, focus: false, variant: -1, entry: 0, visibility: 1, afterStand: false }]));
    }
    random() { this.noise = (Math.imul(this.noise, 1664525) + 1013904223) | 0; return (this.noise >>> 0) / 4294967296; }
    getSnapshot = () => this.frame;
    subscribe = (f) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
    subscribePositions = (f) => { this.placements.add(f); return () => { this.placements.delete(f); }; };
    syncPositions = () => { for (const f of this.placements)
        f(); };
    report() {
        this.frame = { serial: ++this.version, active: this.active?.script.id ?? null, caption: this.active?.caption ?? null, enabled: this.enabled, phase: this.active || this.visit ? 'running' : 'idle' };
        for (const f of this.listeners)
            f();
    }
    beyond([u, v]) {
        const b = this.view;
        return !!b && (u < b[0] - .022 || u > b[2] + .022 || v < b[1] - .036 || v > b[3] + .036);
    }
    canMoveMeeting() {
        return !this.visit && residents.every(r => {
            const a = this.actors[r.id], spot = meetingSpots[r.id];
            return this.beyond([a.u, a.v]) && this.beyond(spot.at) && this.beyond(spot.entry);
        });
    }
    visiting = () => this.visit !== null;
    inScene = () => this.active !== null || this.visit !== null;
    setFrequency = (v) => { this.frequency = Number.isFinite(v) ? clamp(v, 0, 3) : 1; };
    hover = (id, on) => { if (this.actors[id]) {
        this.actors[id].focus = on;
        this.personality.focus(id, on);
    } };
    playPersonality = (id, clip) => this.enabled && !this.paused && !this.options.locked?.() && this.personality.queue(id, clip, this.inScene() ? 6 : ACTOR_PRIORITY[this.actors[id].state], this.reduced);
    cueData(phase, s, id, beat, entry, reason) {
        const a = this.actors[id];
        return { id, scene: s.id, phase, u: a.u, v: a.v, beat, text: entry?.text, sound: entry?.sound, automatic: this.active?.automatic === true, reason };
    }
    cue(phase, s, id, beat, entry, reason) {
        try {
            const output = this.options.onCue?.(this.cueData(phase, s, id, beat, entry, reason));
            if (output && typeof output.catch === 'function')
                void output.catch(() => { });
        }
        catch { /* Audio is optional; the scene FSM must always finish. */ }
    }
    setCaption(a, id, text, at, duration = 2.3) {
        a.caption = { id, title: a.script.title, text, kind: a.script.kind, serial: this.version + 1, automatic: a.automatic };
        a.captionUntil = at + duration;
        this.report();
    }
    sceneProp = () => this.active?.prop && this.active.prop.until >= this.time ? this.active.prop : null;
    play = (id, options) => {
        const force = options?.force === true;
        const newMeeting = isScheduled(id) || id === 'shared-newyear' && options?.automatic === true;
        const staged = !this.visit && (newMeeting || id === 'shared-newyear' && (force || this.canMoveMeeting()));
        if (!this.enabled || this.paused || this.visit || !force && (this.options.locked?.() || this.active))
            return false;
        let script = sceneById[id];
        if (isResident(id)) {
            const a = this.actors[id], choices = solos[id];
            if (!force && (a.state === 'Cooldown' || a.state === 'Returning'))
                return false;
            const count = this.soloCount[id] ?? 0;
            const rare = { malder: 'malder-guitar', klyk: 'klyk-consult', fazzy: 'fazzy-tarragon', proxy: 'proxy-workout', serge: 'serge-business' }[id];
            if (!force && count > 0 && count % choices.length === 0 && this.rareUsed[id] !== count && this.random() < .17) {
                script = sceneById[rare];
                this.rareUsed[id] = count;
            }
            else {
                let bag = this.soloBags.get(id);
                if (!bag) {
                    bag = createShuffleBag(choices.map(x => x.id), () => this.random());
                    this.soloBags.set(id, bag);
                }
                const selected = bag.next();
                script = selected ? sceneById[selected] : undefined;
                if (script)
                    this.soloCount[id] = count + 1;
            }
        }
        if (!script || !force && script.cast.some(p => ['Cooldown', 'Returning'].includes(this.actors[p].state)))
            return false;
        if (this.active)
            this.stop();
        if (this.personality.enabled) {
            for (const id of staged ? ids : script.cast) {
                this.personality.clear(id);
                delete this.ambientRoute[id];
            }
        }
        if (staged) {
            const people = Object.fromEntries(residents.map(r => { const a = this.actors[r.id]; return [r.id, { saved: { ...a }, leaveU: a.u, leaveV: a.v, completed: false }]; }));
            this.visit = { start: this.time, returnAt: null, people };
            for (const r of residents) {
                const a = this.actors[r.id], spot = meetingSpots[r.id];
                a.u = spot.entry[0];
                a.v = spot.entry[1];
                a.yaw = spot.yaw;
                if (newMeeting)
                    a.visibility = 0;
            }
        }
        const origin = script.cast.find(p => inside(this.view, this.actors[p])) ?? script.cast[0];
        this.active = { script, time: this.time + (staged ? walkIn : 0), nextBeat: 0, caption: null, captionUntil: 0, final: false, origin, meeting: staged, automatic: options?.automatic === true };
        for (const id of script.cast) {
            const a = this.actors[id];
            a.state = script.kind === 'individual' ? 'Interaction' : 'SharedScene';
            a.action = id === 'malder' && !staged && a.progress < .012 ? 'Sit' : 'Idle';
            a.walk = false;
        }
        const current = this.active, speech = this.options.speech;
        if (speech) {
            const initial = speech.now?.() ?? this.time;
            const director = { ready: false, initial, origin: initial + (staged ? walkIn : 0), shift: 0, notBefore: -Infinity };
            current.director = director;
            const begin = () => { if (this.active !== current || director.ready)
                return; director.shift = Math.max(0, (speech.now?.() ?? this.time) - director.origin); director.ready = true; };
            try {
                void speech.prepare(script.id, current.automatic).then(begin, begin);
            }
            catch {
                begin();
            }
        }
        this.report();
        this.cue('start', script, origin);
        return true;
    };
    stop = (reason = 'cancelled') => {
        const a = this.active;
        if (!a)
            return;
        this.cue('end', a.script, a.origin, undefined, undefined, reason);
        if (a.meeting && this.visit) {
            this.visit.returnAt = this.time;
            for (const id of ids) {
                const point = this.visit.people[id], actor = this.actors[id];
                point.leaveU = actor.u;
                point.leaveV = actor.v;
            }
        }
        for (const id of a.script.cast) {
            const actor = this.actors[id];
            actor.state = actor.progress > .012 ? 'Returning' : 'Cooldown';
            actor.action = actor.progress > .012 ? 'Walk' : id === 'malder' ? 'SitDown' : 'Idle';
            actor.until = this.time + 6.6;
            actor.walk = false;
        }
        this.active = null;
        this.report();
    };
    skip = () => this.stop();
    assetUnavailable = (id) => { if (this.active?.script.cast.includes(id))
        this.stop(); };
    /** A hidden tab/unmounted Canvas has no visible transition to preserve. */
    reset = (_reason = 'unmount') => {
        this.stop();
        this.personality.clear();
        for (const id of ids)
            delete this.ambientRoute[id];
        if (_reason === 'error')
            return;
        const visit = this.visit;
        if (visit) {
            for (const id of ids)
                if (!visit.people[id].completed)
                    this.restore(id, visit);
            this.visit = null;
            this.report();
        }
        this.syncPositions();
    };
    restore(id, visit) {
        const person = visit.people[id], saved = person.saved, parked = Math.max(0, this.time - visit.start);
        Object.assign(this.actors[id], saved, { next: saved.next + parked, until: saved.until + parked, entry: saved.entry + parked, visibility: 1 });
        person.completed = true;
        this.justRestored.add(id);
    }
    updateMeeting(dt) {
        const visit = this.visit;
        if (!visit)
            return;
        let settled = 0;
        for (const [index, id] of ids.entries()) {
            const a = this.actors[id], p = meetingSpots[id], person = visit.people[id];
            if (person.completed) {
                settled++;
                continue;
            }
            if (visit.returnAt === null) {
                const age = this.time - visit.start, q = smooth(age / walkIn);
                a.u = p.entry[0] + (p.at[0] - p.entry[0]) * q;
                a.v = p.entry[1] + (p.at[1] - p.entry[1]) * q;
                a.walk = age < walkIn;
                if (this.active && (isScheduled(this.active.script.id) || this.active.script.id === 'shared-newyear' && this.active.automatic))
                    a.visibility = smooth(age / .56);
                const facing = a.walk ? Math.atan2((p.at[0] - p.entry[0]) * 20, (p.at[1] - p.entry[1]) * 10) : p.yaw;
                a.yaw = angular(a.yaw, facing, 1 - Math.exp(-dt * 12));
                if (a.walk) {
                    a.action = 'Walk';
                    a.state = 'Walking';
                }
                else {
                    if (a.action === 'Walk')
                        a.action = 'Idle';
                    a.state = 'SharedScene';
                }
                continue;
            }
            const age = Math.max(0, this.time - visit.returnAt - index * .10);
            const exit = p.entry;
            if (age < leaveTime) {
                const q = smooth(age / leaveTime);
                a.u = person.leaveU + (exit[0] - person.leaveU) * q;
                a.v = person.leaveV + (exit[1] - person.leaveV) * q;
                if (Math.hypot((exit[0] - person.leaveU) * 20, (exit[1] - person.leaveV) * 10) > .008)
                    a.yaw = angular(a.yaw, Math.atan2((exit[0] - person.leaveU) * 20, (exit[1] - person.leaveV) * 10), 1 - Math.exp(-dt * 12));
                a.walk = true;
                a.action = 'Walk';
                a.state = 'Returning';
                // No camera position participates in completion. Leave visibly first,
                // conceal completely at the edge, then hand off to the home arrival.
                a.visibility = 1 - smooth((age - (leaveTime - .46)) / .46);
                continue;
            }
            if (age < leaveTime + hiddenHold) {
                a.u = exit[0];
                a.v = exit[1];
                a.walk = false;
                a.visibility = 0;
                a.state = 'Returning';
                continue;
            }
            const atHome = age - leaveTime - hiddenHold - hiddenHold;
            if (atHome >= homeFade) {
                this.restore(id, visit);
                settled++;
                continue;
            }
            a.u = person.saved.u;
            a.v = person.saved.v;
            a.yaw = person.saved.yaw;
            a.walk = false;
            a.state = 'Returning';
            a.action = id === 'malder' && person.saved.progress < .012 ? 'SitDown' : person.saved.walk ? 'Walk' : 'Idle';
            a.visibility = smooth(atHome / homeFade);
        }
        if (settled === ids.length) {
            this.visit = null;
            this.report();
        }
    }
    path(r, a, dt, speed) {
        const p = paths[r.id], pos = clamp(a.progress + a.direction * dt * speed, 0, p.length);
        let i = 1;
        for (; i < p.marks.length - 1 && p.marks[i] < pos; i++) { }
        const from = p.points[i - 1], to = p.points[i];
        const k = clamp((pos - p.marks[i - 1]) / Math.max(1e-4, p.marks[i] - p.marks[i - 1]));
        a.u = from[0] + (to[0] - from[0]) * k;
        a.v = from[1] + (to[1] - from[1]) * k;
        a.yaw = angular(a.yaw, Math.atan2((to[0] - from[0]) * 20 * a.direction, (to[1] - from[1]) * 10 * a.direction), 1 - Math.exp(-dt * 11));
        a.progress = pos;
        a.walk = true;
        a.action = r.id === 'serge' ? 'Skate' : 'Walk';
        return a.direction === 1 ? pos >= p.length - 1e-7 : pos <= 1e-7;
    }
    /** Speech completion is the clock for dialogue, not the predicted scene duration. */
    tickDirected(scene, sceneTime) {
        const director = scene.director, speech = this.options.speech;
        const t = speech.now?.() ?? sceneTime;
        if (!director.ready) {
            // Mirrors the mixer's bounded preparation and also protects a failed integration.
            if (t - director.initial < 11)
                return;
            director.ready = true;
            director.shift = Math.max(0, t - director.origin);
        }
        const voice = director.voice;
        if (voice) {
            // Muted/unavailable assets keep a readable fallback. A muted active utterance
            // remains captioned for its remaining planned length instead of jumping a turn.
            if ((voice.virtual || voice.result === 'cancelled') && t < voice.started + voice.duration)
                return;
            if (!voice.virtual && !voice.result && t < voice.started + voice.duration + 4)
                return;
            director.shift += t - voice.authoredEnd;
            director.notBefore = t + voice.pausedFor;
            director.voice = undefined;
            if (scene.caption) {
                scene.caption = null;
                this.report();
            }
        }
        const age = t - director.origin - director.shift;
        if (t >= director.notBefore) {
            while (scene.nextBeat < scene.script.beats.length && scene.script.beats[scene.nextBeat].at <= age) {
                const index = scene.nextBeat++, beat = scene.script.beats[index], actor = this.actors[beat.actor];
                actor.action = scene.meeting && beat.action === 'Strum' ? 'StrumStanding' : beat.action;
                actor.entry = sceneTime;
                if (beat.prop && beat.prop !== 'reaction-pause')
                    scene.prop = { id: beat.actor, kind: beat.prop, until: sceneTime + 3.4 };
                this.cue('beat', scene.script, beat.actor, index, beat);
                const cue = this.cueData('beat', scene.script, beat.actor, index, beat);
                let expected = 0;
                try {
                    expected = speech.expected(cue);
                }
                catch { /* optional audio driver */ }
                if (Number.isFinite(expected) && expected > 0) {
                    let play;
                    try {
                        play = speech.play(cue);
                    }
                    catch { /* caption fallback */ }
                    const duration = clamp(Number.isFinite(play?.duration) && play.duration > 0 ? play.duration : expected, .18, 60);
                    const pausedFor = clamp(beat.pauseAfter ?? .42, isNewDialogue(scene.script.id) ? .08 : .30, 1.8);
                    director.voice = { duration, started: t, authoredEnd: director.origin + director.shift + beat.at + expected, pausedFor, virtual: !play?.finished };
                    const pending = director.voice;
                    if (play?.finished)
                        void play.finished.then(result => { pending.result = result; }, () => { pending.result = 'error'; });
                    if (beat.text)
                        this.setCaption(scene, beat.actor, beat.text, t, Infinity);
                    return;
                }
                if (beat.text)
                    this.setCaption(scene, beat.actor, beat.text, t, clamp(1.7 + beat.text.length * .046, 2.1, 5.1));
            }
            if (scene.nextBeat === scene.script.beats.length) {
                if (scene.script.final && !scene.final && age > scene.script.duration - 2.25) {
                    scene.final = true;
                    this.setCaption(scene, scene.origin, scene.script.final, t, 2.4);
                }
                if (age >= scene.script.duration && (!scene.caption || t >= scene.captionUntil)) {
                    this.stop('natural');
                    return;
                }
            }
        }
        if (scene.caption && t >= scene.captionUntil) {
            scene.caption = null;
            this.report();
        }
    }
    tick(dt) {
        if (this.frame.enabled !== this.enabled)
            this.report();
        if (!this.enabled) {
            if (this.active || this.visit)
                this.reset('disabled');
            return;
        }
        if (this.paused || dt <= 0)
            return;
        this.justRestored.clear();
        dt = Math.min(.14, dt);
        this.time += dt;
        if (this.personality.enabled)
            this.personality.advance(dt);
        const scene = this.active, t = this.time;
        if (scene?.director)
            this.tickDirected(scene, t);
        else if (scene) {
            const age = t - scene.time;
            for (; scene.nextBeat < scene.script.beats.length && scene.script.beats[scene.nextBeat].at <= age; scene.nextBeat++) {
                const beat = scene.script.beats[scene.nextBeat], a = this.actors[beat.actor];
                a.action = scene.meeting && beat.action === 'Strum' ? 'StrumStanding' : beat.action;
                a.entry = t;
                if (beat.prop && beat.prop !== 'reaction-pause')
                    scene.prop = { id: beat.actor, kind: beat.prop, until: t + 3.4 };
                this.cue('beat', scene.script, beat.actor, scene.nextBeat, beat);
                if (beat.text) {
                    let next = scene.script.duration;
                    for (let i = scene.nextBeat + 1; i < scene.script.beats.length; i++)
                        if (scene.script.beats[i].text) {
                            next = scene.script.beats[i].at;
                            break;
                        }
                    const seconds = clamp(1.7 + beat.text.length * .046, 2.1, 5.1);
                    this.setCaption(scene, beat.actor, beat.text, t, Math.min(seconds, Math.max(.26, next - beat.at - .06)));
                }
            }
            if (scene.script.final && !scene.final && age > scene.script.duration - 2.25) {
                scene.final = true;
                this.setCaption(scene, scene.origin, scene.script.final, t, 2.4);
            }
            if (scene.caption && t >= scene.captionUntil) {
                scene.caption = null;
                this.report();
            }
            if (age >= scene.script.duration)
                this.stop('natural');
        }
        this.updateMeeting(dt);
        for (const r of residents) {
            const a = this.actors[r.id];
            if (this.personality.enabled) {
                const silentBlocked = !!this.options.locked?.() || !!animationProbe64(r.id);
                const margin = .028, b = this.view;
                const visible = !silentBlocked && !!b && a.u > b[0] - margin && a.u < b[2] + margin && a.v > b[1] - margin && a.v < b[3] + margin && a.visibility > .35;
                this.personality.update(r.id, visible, this.visit ? 6 : ACTOR_PRIORITY[a.state], this.reduced);
            }
            if (this.justRestored.has(r.id) || this.visit && !this.visit.people[r.id].completed)
                continue;
            a.walk = false;
            if (a.state === 'Interaction' || a.state === 'SharedScene') {
                if (a.action === 'Skate' && !this.reduced && this.path(r, a, dt, .52 * (1 + .07 * Math.sin(t * 7))))
                    a.direction = a.direction === 1 ? -1 : 1;
                continue;
            }
            if (a.state === 'Returning') {
                a.direction = -1;
                if (this.path(r, a, dt, this.reduced ? .15 : .31)) {
                    a.state = 'Cooldown';
                    a.action = r.id === 'malder' ? 'SitDown' : 'Idle';
                    a.until = t + 3.4;
                    a.next = t + 5;
                }
                continue;
            }
            if (a.state === 'Cooldown') {
                a.yaw = angular(a.yaw, r.yaw, 1 - Math.exp(-dt * 9));
                if (t < a.until)
                    continue;
                a.state = 'Idle';
                a.action = r.id === 'malder' && a.progress < .012 ? 'Sit' : 'Idle';
                a.next = t + 6 + this.random() * 8;
            }
            if (this.personality.enabled && a.state !== 'Walking') {
                // Silent acting lives strictly below the existing narrated state machine.
                // Normalize any old hover/ambient left over from an A/B switch.
                if (a.state === 'Hover' || a.state === 'AmbientAction') {
                    a.state = 'Idle';
                    a.action = r.id === 'malder' && a.progress < .012 ? 'Sit' : 'Idle';
                    a.afterStand = false;
                }
                const beat = this.personality.current(r.id), clip = beat?.clip;
                if (!this.reduced && (beat?.phase ?? 0) > .22 && (r.id === 'klyk' && clip?.id === 'klyk-pacing' || r.id === 'serge' && (clip?.cue === 'rink-glide' || clip?.cue === 'rink-turn'))) {
                    a.state = 'Walking';
                    a.direction = a.progress < paths[r.id].length * .5 ? 1 : -1;
                    a.entry = t;
                    a.action = r.id === 'serge' ? 'Skate' : 'Walk';
                    this.ambientRoute[r.id] = clip?.cue === 'rink-turn' ? 'turn' : r.id === 'serge' ? 'glide' : 'walk';
                    continue;
                }
                a.yaw = angular(a.yaw, r.yaw, 1 - Math.exp(-dt * 5));
                continue;
            }
            if (a.focus && a.state !== 'Walking') {
                a.state = 'Hover';
                a.action = 'Nod';
                a.next = t + 2;
                continue;
            }
            if (a.state === 'Hover') {
                a.state = 'Idle';
                a.action = 'Idle';
            }
            if (a.state === 'Walking') {
                const turn = this.personality.enabled && this.ambientRoute[r.id] === 'turn';
                const speed = this.reduced ? .14 : r.id === 'serge' ? (turn ? .42 + .27 * Math.sin(Math.min(1, (t - a.entry) / 1.35) * Math.PI) : .49) : .27;
                if (this.path(r, a, dt, speed)) {
                    delete this.ambientRoute[r.id];
                    a.state = 'AmbientAction';
                    a.action = r.id === 'malder' && a.progress < .012 ? 'SitDown' : 'Idle';
                    a.direction = a.direction === 1 ? -1 : 1;
                    a.next = t + 3.1 + this.random() * 4;
                    a.until = t + 1.55;
                }
                continue;
            }
            if (a.state === 'AmbientAction') {
                if (t < a.until)
                    continue;
                if (a.afterStand) {
                    a.afterStand = false;
                    a.state = 'Walking';
                    continue;
                }
                a.state = 'Idle';
                a.action = r.id === 'malder' && a.progress < .012 ? 'Sit' : 'Idle';
            }
            a.yaw = angular(a.yaw, r.yaw, 1 - Math.exp(-dt * 5));
            if (t < a.next)
                continue;
            if (!this.reduced && this.random() < ({ malder: .12, klyk: .56, fazzy: .18, proxy: .28, serge: .64 }[r.id])) {
                if (r.id === 'malder' && a.progress < .012) {
                    a.state = 'AmbientAction';
                    a.action = 'Stand';
                    a.entry = t;
                    a.until = t + .68;
                    a.afterStand = true;
                }
                else
                    a.state = 'Walking';
            }
            else {
                a.state = 'AmbientAction';
                a.action = r.idle[Math.floor(this.random() * r.idle.length)];
                if (r.id === 'malder' && a.progress > .012 && (a.action === 'Sit' || a.action === 'Strum' || a.action === 'Smoke'))
                    a.action = 'Gesture';
                a.entry = t;
                a.until = t + 2.25 + this.random() * 3.2;
                a.next = t + 6 + this.random() * 12;
            }
        }
    }
}
export const createResidents = (opts = {}) => new ResidentsRuntime(opts);
