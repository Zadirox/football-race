'use client';
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { AnimationMixer, Color, LoopOnce, Mesh, MeshStandardMaterial, ShaderMaterial, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { SoftShadow } from '../easter-eggs/CameoHumanoid';
import { residents } from './catalog';
import { FriendsProps, FazzyMarketTable, RiverBench } from './FriendsProps';
import { installResidentTrim, residentTailoring, ResidentSetTrim } from '../visual-v6/residents/ResidentArt';
import { AnimeResident } from '../anime-v61/AnimeResident';
import { AnimeResident62 } from '../anime-v62/AnimeResident62';
import { Footprint62, ResidentSet62 } from '../anime-v62/ContactSets';
const noopRaycast = () => null;
class ResidentBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch() { this.props.onError(); }
    render() { return this.state.failed ? this.props.fallback ?? null : this.props.children; }
}
const accentClip = (action) => action === 'SitDown' || action === 'Smoke' ? 'Sit' : action === 'StrumStanding' ? 'Gesture' : action === 'Point' || action === 'Nod' || action === 'Lift' || action === 'Strum' || action === 'Eat' || action === 'Phone' || action === 'Sit' || action === 'Gesture' ? 'Gesture' : 'Idle';
function carried(part, action, state) {
    switch (part) {
        case 'guitar': return action === 'Strum' || action === 'StrumStanding' || action === 'Sit' || action === 'SitDown';
        case 'cigarette': return action === 'Smoke';
        case 'phone': return action === 'Phone';
        case 'bottle': return action === 'Eat';
        case 'bowl': return action === 'Eat' || action === 'Sit';
        case 'dumbbell': return action === 'Lift';
        case 'parcel': return action === 'Eat' || action === 'Gesture';
        case 'towel': return action === 'Sit' || action === 'SitDown' || action === 'Idle';
        default: return true;
    }
}
function Art({ url, pose, runtime, role, anchor, creative }) {
    const asset = useLoader(GLTFLoader, url);
    const model = useMemo(() => {
        const g = clone(asset.scene), owned = new Set(), seen = new Map();
        const accessories = [];
        let head, smoke, spine;
        g.traverse(o => {
            const match = o.name.match(/^Accessory[._](.+)$/i);
            if (match)
                accessories.push({ node: o, name: match[1].toLowerCase() });
            if (o.name === 'Head')
                head = o;
            if (creative && o.name === 'Spine')
                spine = o;
            if (/^Prop[._]Cigarette/i.test(o.name))
                smoke = o;
            if (!(o instanceof Mesh))
                return;
            o.raycast = noopRaycast;
            const adapt = (m) => {
                if (!(m instanceof MeshStandardMaterial))
                    return m;
                let x = seen.get(m);
                if (!x) {
                    x = m.clone();
                    // A shallow painted fill makes the coat readable even if the host has
                    // disabled all optional lights, without changing materials elsewhere.
                    if (x.vertexColors)
                        x.emissive.setRGB(.10, .065, .044);
                    else
                        x.emissive.copy(x.color).multiplyScalar(.54);
                    x.emissiveIntensity = .31;
                    x.alphaHash = true;
                    if (creative)
                        residentTailoring(x, role.id);
                    seen.set(m, x);
                    owned.add(x);
                }
                return x;
            };
            o.material = Array.isArray(o.material) ? o.material.map(adapt) : adapt(o.material);
        });
        const trim = creative ? installResidentTrim(g, role.id, owned) : null;
        if (trim)
            accessories.push(...trim.items);
        return { g, owned, head, smoke, spine, accessories, trim };
    }, [asset, creative, role.id]);
    const controller = useMemo(() => {
        const mixer = new AnimationMixer(model.g), actions = new Map();
        for (const clip of asset.animations) {
            const key = clip.name.toLowerCase(), act = mixer.clipAction(clip);
            if (key === 'stand' || key === 'sitdown') {
                act.setLoop(LoopOnce, 1);
                act.clampWhenFinished = true;
            }
            actions.set(key, act);
        }
        const id = actions.get('idle');
        id?.play();
        return { mixer, actions, current: id, outgoing: undefined, fade: 0, elapsed: 0, headAngle: 0, opacity: 1, carriedKey: '', pitch: 0, turn: 0, roll: 0, beat: -1, beatAt: 0 };
    }, [asset, model]);
    useFrame(({ camera }, dt) => {
        // Viewport guard at the actor level prevents updates to culled rigs.
        if (!model.g.parent?.parent?.visible || runtime.paused || !runtime.enabled || (typeof document !== 'undefined' && document.hidden))
            return;
        if (controller.opacity !== pose.visibility) {
            controller.opacity = pose.visibility;
            model.owned.forEach(x => { x.opacity = pose.visibility; });
        }
        const key = pose.action + '/' + pose.state;
        if (key !== controller.carriedKey) {
            controller.carriedKey = key;
            for (const part of model.accessories)
                part.node.visible = carried(part.name, pose.action, pose.state);
        }
        const desired = controller.actions.get(pose.action.toLowerCase()) ?? controller.actions.get(accentClip(pose.action).toLowerCase()) ?? controller.actions.get('idle');
        if (desired && desired !== controller.current) {
            const before = controller.current;
            controller.outgoing?.stop();
            desired.reset().play();
            if (before) {
                desired.crossFadeFrom(before, .30, false);
                controller.outgoing = before;
                controller.fade = .31;
            }
            controller.current = desired;
        }
        const span = 'top' in camera && 'bottom' in camera ? Number(camera.top) - Number(camera.bottom) : 5;
        const step = Math.min(.14, dt) * (runtime.reduced ? .45 : 1);
        controller.elapsed += step;
        if (span > 7 && controller.elapsed < .042)
            return;
        if (creative) {
            if (model.head && controller.pitch)
                model.head.rotateX(-controller.pitch);
            if (model.spine) {
                model.spine.rotateZ(-controller.roll);
                model.spine.rotateY(-controller.turn);
            }
        }
        if (model.head && controller.headAngle)
            model.head.rotateY(-controller.headAngle);
        controller.mixer.update(controller.elapsed);
        if (model.head) {
            const talking = runtime.getSnapshot().caption?.id;
            let angle = 0;
            if (talking && talking !== role.id && pose.state === 'SharedScene') {
                const other = runtime.actors[talking];
                const facing = Math.atan2((other.u - pose.u) * 20, (other.v - pose.v) * 10);
                const delta = Math.atan2(Math.sin(facing - pose.yaw), Math.cos(facing - pose.yaw));
                angle = Math.max(-.24, Math.min(.24, delta)) * (runtime.reduced ? .27 : 1);
            }
            controller.headAngle += (angle - controller.headAngle) * (1 - Math.exp(-controller.elapsed * 8));
            model.head.rotateY(controller.headAngle);
        }
        if (creative) {
            const t = runtime.time, caption = runtime.getSnapshot().caption, spoken = caption?.id === role.id;
            const beat = caption?.serial ?? -1;
            if (beat !== controller.beat) {
                controller.beat = beat;
                controller.beatAt = t;
            }
            const age = Math.max(0, t - controller.beatAt);
            const ease = 1 - Math.exp(-controller.elapsed * 12);
            const gain = runtime.reduced ? 0 : span > 11 ? .68 : 1;
            const looking = caption && !spoken && pose.state === 'SharedScene';
            const gesture = spoken ? Math.min(1, age * 9) * Math.exp(-age * 2.7) : 0;
            const breath = Math.sin(t * 1.95 + role.scale * 46) * (pose.walk ? .016 : .024);
            const listening = looking ? Math.sin(Math.min(age, .57) * Math.PI / .57) * .036 * Math.exp(-age * .90) : 0;
            const emphasis = gesture * .078 * (role.id === 'proxy' || role.id === 'fazzy' ? 1.2 : 1);
            controller.pitch += ((listening + emphasis) * gain - controller.pitch) * ease;
            const shoulder = role.id === 'malder' && (pose.action === 'Strum' || pose.action === 'StrumStanding') ? .032 * Math.sin(t * 8.9) : 0;
            const skate = role.id === 'serge' && pose.action === 'Skate' ? .048 * Math.sin(t * 4.4) : 0;
            controller.roll += ((breath + shoulder + skate) * gain - controller.roll) * ease;
            controller.turn += ((spoken ? Math.sin(age * 12) * .043 * gesture : 0) * gain - controller.turn) * ease;
            model.head?.rotateX(controller.pitch);
            model.spine?.rotateY(controller.turn).rotateZ(controller.roll);
        }
        if (model.smoke && anchor.current && pose.action === 'Smoke')
            model.smoke.getWorldPosition(anchor.current);
        controller.fade -= controller.elapsed;
        controller.elapsed = 0;
        if (controller.fade <= 0 && controller.outgoing) {
            controller.outgoing.stop();
            controller.outgoing = undefined;
        }
    });
    useEffect(() => () => { controller.mixer.stopAllAction(); controller.mixer.uncacheRoot(model.g); model.owned.forEach(x => x.dispose()); model.trim?.geometries.forEach(x => x.dispose()); }, [controller, model]);
    return _jsx("primitive", { object: model.g, dispose: null });
}
const eventV = 'varying vec2 p;void main(){p=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const eventF = `
 varying vec2 p;uniform vec3 tint;uniform float age,mode;
 void main(){
  float a=atan(p.y,p.x),r=length(p);
  float inset=1.-smoothstep(.88,.98,r);
  float bar=(1.-smoothstep(.015,.043,abs(p.x-.33*sin(p.y*8.-age*3.1))))*(1.-smoothstep(.52,.91,abs(p.y)));
  float rows=(1.-smoothstep(.010,.045,abs(fract(p.y*4.+.3)-.5)))*(.18+.82*smoothstep(-.86,-.10,p.x))*(1.-smoothstep(.53,.85,p.x));
  float spark=pow(.5+.5*cos(a*7.+age*2.7),19.)*exp(-abs(r-(.48+.19*fract(age*.65)))*40.);
  float halo=exp(-abs(r-(.40+.25*fract(age*.71)))*35.)*.55;
  float fade=(smoothstep(.0,.35,age)*(1.-smoothstep(1.7,2.4,age)))*inset;
  float alpha=mix(bar*.36+rows*.43,halo+spark*.53,min(mode,1.))*fade;
  float drift=.12*sin(p.y*8.-age*3.);
  vec2 smokeP=vec2((p.x-drift)*3.2,p.y*1.7);
  float smoke=exp(-dot(smokeP,smokeP))*(.50+.33*sin(p.y*12.+p.x*4.-age*5.));
  if(mode>1.5){alpha=max(0.,smoke)*fade*.51;}
  gl_FragColor=vec4(mode>1.5?vec3(.59,.68,.71):tint,alpha);
  #include <colorspace_fragment>
 }`;
function ResidentNode({ r, runtime, base, index, creative, anime, animeVoice, modern, props62, personality, onBounds }) {
    const rig = useRef(null), tilt = useRef(null), fx = useRef(null), bench = useRef(null);
    const contacts = useRef(null);
    const onContacts = useCallback((_id, x) => { contacts.current = x; }, []);
    const [load, setLoad] = useState(false);
    const since = useRef(0), pose = runtime.actors[r.id];
    // Leave the choreography and audio reading the untouched actor. Only the bench-free render changes.
    const standing = useMemo(() => {
        if (!personality || r.id !== 'malder')
            return pose;
        return Object.defineProperty(Object.create(pose), 'action', { get: () => pose.action === 'Sit' || pose.action === 'SitDown' ? 'Idle' : pose.action === 'Strum' ? 'StrumStanding' : pose.action });
    }, [pose, r.id, personality]);
    const fallback = useMemo(() => !personality || r.id !== 'malder' ? pose : Object.defineProperty(Object.create(standing), 'action', { get: () => standing.action === 'Smoke' ? 'Gesture' : standing.action }), [pose, r.id, personality, standing]);
    const smokeSocket = useRef(new Vector3()), smokeLocal = useRef(new Vector3());
    const material = useMemo(() => new ShaderMaterial({ name: 'Residents / bounded scene annotation', vertexShader: eventV, fragmentShader: eventF,
        transparent: true, depthWrite: false, uniforms: { tint: { value: new Color(r.accent) }, age: { value: 0 }, mode: { value: 0 } }, toneMapped: false }), [r.accent]);
    useEffect(() => () => material.dispose(), [material]);
    useFrame((_, dt) => {
        const o = rig.current;
        const b = runtime.view;
        const visible = !!b && runtime.enabled && pose.u >= b[0] - .02 && pose.u <= b[2] + .02 && pose.v >= b[1] - .03 && pose.v <= b[3] + .03;
        if (!o)
            return;
        o.visible = visible && pose.visibility > .002;
        if (bench.current) {
            const b = runtime.view;
            bench.current.visible = runtime.enabled && !!b && r.home[0] > b[0] - .02 && r.home[0] < b[2] + .02 && r.home[1] > b[1] - .03 && r.home[1] < b[3] + .03;
        }
        if (!visible)
            return;
        if (!load) {
            since.current += Math.min(.1, dt);
            if (since.current > (.20 + .18 * index))
                setLoad(true);
            return;
        }
        o.position.set((pose.u - .5) * 20, .109, (pose.v - .5) * 10);
        o.rotation.y = pose.yaw;
        if (tilt.current) {
            tilt.current.rotation.x = -.33;
            if (r.id === 'serge' && pose.walk && !runtime.reduced)
                tilt.current.rotation.z = Math.sin(runtime.time * 4.4) * .11;
            else
                tilt.current.rotation.z *= Math.exp(-dt * 12);
        }
        const f = fx.current, age = runtime.time - pose.entry;
        if (f) {
            const graphic = (pose.state === 'Interaction' || pose.state === 'SharedScene') && !runtime.reduced && age > 0 && age < 2.4;
            const silent = r.id === 'malder' && personality ? runtime.personality.current(r.id) : null;
            const smoke = r.id === 'malder' && !pose.walk && !runtime.reduced ? (pose.action === 'Smoke' ? age : silent?.clip.cue === 'cigarette' && silent.phase > .47 ? 4.55 * (silent.phase - .40) : 99) : 99;
            f.visible = graphic && (pose.action === 'Point' || pose.action === 'Gesture' || pose.action === 'Lift') || smoke < 2.4;
            if (smoke < 2.4 && smokeSocket.current.lengthSq() > .001) {
                smokeLocal.current.copy(smokeSocket.current);
                o.worldToLocal(smokeLocal.current);
                f.position.copy(smokeLocal.current);
                f.position.y += .035;
                f.position.z -= .054;
            }
            else
                f.position.set(smoke < 2.4 ? .016 : .20, smoke < 2.4 ? .55 : .068, smoke < 2.4 ? -.148 : -.055);
            f.scale.setScalar(smoke < 2.4 ? .32 + .075 * smoke : 1);
            material.uniforms.mode.value = smoke < 2.4 ? 2 : pose.action === 'Point' ? 0 : 1;
            material.uniforms.age.value = smoke < 2.4 ? smoke : age;
        }
    }, -2);
    const existing = load ? _jsx("group", { ref: tilt, scale: r.scale, "rotation-x": -.33, children: _jsx(ResidentBoundary, { onError: () => runtime.assetUnavailable(r.id), children: _jsx(Suspense, { fallback: null, children: _jsx(Art, { url: base + 'models/' + r.id + '.glb', pose: fallback, runtime: runtime, role: r, anchor: smokeSocket, creative: creative }) }) }) }) : null;
    return _jsxs(_Fragment, { children: [_jsx("group", { ref: rig, visible: false, name: 'Resident ' + r.id, children: load && _jsxs(_Fragment, { children: [_jsx(SoftShadow, { s: modern && anime && props62 ? [.15, .12] : [.24, .21], o: modern && anime && props62 ? .24 : .36, p: [.009, .002, .025] }), anime ? _jsx(ResidentBoundary, { onError: () => { }, fallback: existing, children: _jsx(Suspense, { fallback: null, children: modern ? _jsx(AnimeResident62, { personality: personality, url: base + 'anime/' + r.id, pose: standing, runtime: runtime, role: r, anchor: smokeSocket, voice: animeVoice, onBounds: onBounds, onContacts: props62 ? onContacts : undefined }) : _jsx(AnimeResident, { url: base + 'anime/' + r.id, pose: standing, standOnly: personality && r.id === 'malder', runtime: runtime, role: r, anchor: smokeSocket, voice: animeVoice, onBounds: onBounds }) }) }, 'anime/' + r.id) : existing, _jsx("mesh", { ref: fx, visible: false, material: material, position: [.20, .068, -.055], "rotation-x": -Math.PI / 2, raycast: noopRaycast, renderOrder: 26, children: _jsx("planeGeometry", { args: [.45, .31] }) })] }) }), load && modern && anime && props62 && _jsx(Footprint62, { source: contacts, role: r }), load && ((r.id === 'malder' && !personality) || r.id === 'fazzy') &&
                _jsx("group", { ref: bench, visible: false, children: props62 ? _jsx(ResidentSet62, { personality: personality, role: r, kind: r.id === 'malder' ? 'bench' : 'table' }) : _jsxs(_Fragment, { children: [r.id === 'malder' ? _jsx(RiverBench, { r: r }) : _jsx(FazzyMarketTable, { r: r }), " ", creative && _jsx(ResidentSetTrim, { role: r })] }) })] });
}
export function ResidentWorld({ runtime, base, viewport, creative, anime, animeVoice, modern, props62, personality, onBounds }) {
    useEffect(() => {
        if (typeof document === 'undefined')
            return;
        const pause = () => { if (document.hidden)
            runtime.reset('hidden'); };
        document.addEventListener('visibilitychange', pause);
        return () => { document.removeEventListener('visibilitychange', pause); runtime.reset('unmount'); };
    }, [runtime]);
    useFrame((_, dt) => {
        runtime.view = viewport();
        if (typeof document !== 'undefined' && document.hidden)
            return;
        runtime.tick(dt);
        runtime.syncPositions();
    }, -3);
    return _jsxs("group", { name: "Winter Capital residents runtime", children: [residents.map((r, i) => _jsx(ResidentNode, { r: r, runtime: runtime, base: base, index: i, creative: creative?.(r.id) === true, anime: anime?.(r.id) === true, animeVoice: animeVoice, modern: modern?.(r.id) === true, props62: props62 === true, personality: personality === true, onBounds: onBounds }, r.id)), _jsx(FriendsProps, { runtime: runtime })] });
}
