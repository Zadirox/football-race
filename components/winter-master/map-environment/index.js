'use client';
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Group } from 'three';
import { CityLoop } from './runtime';
import { snow } from './effects/snow';
import { districts } from './effects/districts';
import { river } from './effects/river';
import { park } from './effects/park';
import { station } from './effects/station';
import { market } from './effects/market';
import { traffic } from './effects/traffic';
import { stadium } from './effects/stadium';
import { plaza } from './effects/plaza';
import { events } from './effects/events';
export { CATEGORY } from './types';
export { createCityRuntime, visibleBounds, LABELS, QUALITY, QUALITY_ORDER, PLAZA_SHOW_DURATION } from './runtime';
export { point, uv, WIDTH, HEIGHT } from './coords';
const factories = [river, districts, station, stadium, plaza, park, market, traffic, events, snow];
export function MapEnvironment({ runtime, map, detailMaps, measure = true, creativeEnvironment = false }) {
    const scene = useThree(s => s.scene), gl = useThree(s => s.gl);
    const state = useRef(null);
    useEffect(() => {
        const root = new Group();
        root.name = 'FootballRace • Live Environment';
        const layers = factories.map(factory => {
            const g = new Group(), layer = factory({ group: g, map, detailMaps });
            g.name = layer.id;
            root.add(g);
            return { group: g, layer };
        });
        scene.add(root);
        const current = { loop: new CityLoop(runtime, layers), foreground: !document.hidden };
        state.current = current;
        const sync = () => { current.foreground = !document.hidden; };
        document.addEventListener('visibilitychange', sync);
        const reset = gl.info.autoReset;
        if (measure)
            gl.info.autoReset = false;
        return () => {
            document.removeEventListener('visibilitychange', sync);
            if (measure)
                gl.info.autoReset = reset;
            state.current = null;
            root.removeFromParent();
            layers.forEach(l => l.layer.dispose());
            root.clear();
        };
    }, [scene, gl, runtime, map, detailMaps, measure]);
    useFrame(({ size, gl, camera }, dt) => {
        const s = state.current;
        if (!s)
            return;
        const calls = gl.info.render.calls;
        if (measure)
            gl.info.reset();
        s.loop.tick(dt, calls, size.height * gl.getPixelRatio(), s.foreground, size.width * Math.abs(camera.projectionMatrix.elements[0]) * 10, creativeEnvironment);
    }, -.25);
    return null;
}
