import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

export const ROOT_FILES = new Set([
  'index.html', 'style.css', 'show.css', 'data.js', 'nominees.js', 'nominees-live.js', 'sound.js', 'app.js',
]);
export const MIME = Object.freeze({
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', png: 'image/png', webp: 'image/webp',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', avif: 'image/avif',
  ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4',
  ttf: 'font/ttf', woff: 'font/woff', woff2: 'font/woff2',
});
const ASSET_EXTS = new Set(Object.keys(MIME).filter(x=> !['html','css','js'].includes(x)));
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,112}$/;
const MAX_FILE = 16 * 1024 * 1024;

export function approvedPath(segments){
  if (!Array.isArray(segments) || segments.length===0 || segments.length>5 ||
      segments.some(s=>typeof s!=='string' || !SEGMENT.test(s) || s.includes('..'))) return null;
  const key=segments.join('/');
  if (ROOT_FILES.has(key)) return key;
  if (segments.length<2 || segments[0]!=='assets') return null;
  const ext = segments.at(-1).split('.').at(-1);
  return /.([a-z0-9]+)$/.test(segments.at(-1)) && ASSET_EXTS.has(ext) ? key : null;
}

function headers(type){
  return {
    'Cache-Control':'private, no-store, max-age=0, must-revalidate',
    'CDN-Cache-Control':'no-store', 'Vercel-CDN-Cache-Control':'no-store', 'Surrogate-Control':'no-store',
    'Pragma':'no-cache','Expires':'0','Vary':'Cookie, Authorization',
    'Content-Type':type, 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
    'X-Robots-Tag':'noindex, nofollow, noarchive, nosnippet',
    'Cross-Origin-Resource-Policy':'same-origin', 'X-Frame-Options':'DENY',
    // Inline style требуется для CSS custom properties/сцен; inline скрипты не нужны.
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  };
}

function absent(method){
  return new Response(method==='HEAD'?null:'Not Found', {
    status:404,headers:headers('text/plain; charset=utf-8'),
  });
}

function inside(base, path) {
  const r=relative(base,path);
  return r!=='' && r!=='..' && !r.startsWith('..'+sep) && !isAbsolute(r);
}

export function createGateway({ directory, files, enabled=()=>false, authorize=async()=>false }={}){
  // Превращение в Map одновременно исключает попадание prototype keys.
  const list=new Map(Object.entries(files??{}).filter(([k,n])=>approvedPath(k.split('/'))===k
    && Number.isSafeInteger(n) && n>0 && n<=MAX_FILE));
  return async function serve(request, segments){
    const method=request.method;
    try {
      if ((method!=='GET' && method!=='HEAD') || enabled()!==true
          || typeof directory!=='string' || !isAbsolute(directory) || list.size===0) return absent(method);
      // Авторизация одинакова для HTML, CSS, JS, фото, звука, HEAD и Range; неизвестные решения не считаются допуском.
      if ((await authorize(request))!==true) return absent(method);
      const key=approvedPath(segments);
      if (!key || !list.has(key)) return absent(method);
      const base=await realpath(directory), expected=join(base,key);
      // Нельзя переходить по symlink; не даёт выйти из каталога или сменить ключ на другой файл.
      if (base!==directory || !inside(base,expected) || (await realpath(expected))!==expected
          || !(await lstat(expected)).isFile()) return absent(method);
      const handle=await open(expected,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
      try {
        const s=await handle.stat();
        if (!s.isFile() || s.size!==list.get(key)) return absent(method);
        const h=headers(MIME[key.split('.').at(-1)]);
        h['Content-Length']=String(s.size);
        if (method==='HEAD') return new Response(null,{status:200,headers:h});
        const data=await handle.readFile();
        if (data.length!==s.size) return absent(method);
        return new Response(data,{status:200,headers:h});
      } finally { await handle.close(); }
    } catch {
      return absent(method);
    }
  };
}
