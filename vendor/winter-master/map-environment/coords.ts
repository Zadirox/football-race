import {Vector3} from 'three'
import type {Bounds,UV} from './types'
export const WIDTH=20, HEIGHT=10
export const point=(u:number,v:number,h=0)=>new Vector3((u-.5)*WIDTH,h,(v-.5)*HEIGHT)
export const uv=(x:number,z:number):UV=>[x/WIDTH+.5,z/HEIGHT+.5]
export const intersects=(a:Bounds,b:Bounds)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1]
export const FULL:Bounds=[0,0,1,1]
export const clamp=(n:number,a=0,b=1)=>Math.min(b,Math.max(a,n))
export const hash=(a:number)=>{const s=Math.sin(a*127.1+311.7)*43758.5453;return s-Math.floor(s)}
