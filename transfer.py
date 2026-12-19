"""Python 3.9+. Package one reviewed local ZIP for transfer, or verify and restore."""
import hashlib, json, shutil, sys, zipfile
from pathlib import Path
LIMIT=280_000_000
BLOCK=LIMIT-65536
def require(ok,msg):
    if not ok: raise ValueError(msg)
def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for b in iter(lambda:f.read(1048576),b''): h.update(b)
    return h.hexdigest()
def valid(p):
    with zipfile.ZipFile(p) as z:
        require(z.testzip() is None,'ZIP CRC error')
def pack(src,out):
    valid(src)
    out.mkdir(parents=True,exist_ok=False)
    size=src.stat().st_size
    m=dict(size=size,sha256=digest(src),parts=[])
    total=(size+BLOCK-1)//BLOCK
    with src.open('rb') as f:
        for i in range(1,total+1):
            p=out/f'FR_{m["sha256"][:12]}_{i:03d}_of_{total:03d}.zip'
            n=min(BLOCK,size-(i-1)*BLOCK)
            with zipfile.ZipFile(p,'x',zipfile.ZIP_STORED) as z,z.open('chunk.bin','w') as w:
                while n:
                    b=f.read(min(n,1048576))
                    require(b,'unexpected EOF')
                    w.write(b)
                    n-=len(b)
            require(p.stat().st_size<=LIMIT,'oversize')
            m['parts'].append(dict(name=p.name,size=p.stat().st_size,sha256=digest(p)))
    manifest=out/'FR_manifest.json'
    manifest.write_text(json.dumps(m,indent=2),encoding='utf8')
    print('Manifest SHA256',digest(manifest))
    print('Parts',len(m['parts']),'source SHA256',m['sha256'])
def restore(manifest,out):
    m=json.loads(manifest.read_text(encoding='utf8'))
    require(m['parts'] and not out.exists(),'need parts and a fresh output filename')
    tmp=out.with_name(out.name+'.partial')
    with tmp.open('xb') as f:
        try:
            for i,r in enumerate(m['parts'],1):
                name=f'FR_{m["sha256"][:12]}_{i:03d}_of_{len(m["parts"]):03d}.zip'
                require(name==r['name'] and Path(name).name==name,'invalid part or order')
                p=manifest.parent/name
                require(p.stat().st_size==r['size']<=LIMIT and digest(p)==r['sha256'],name)
                with zipfile.ZipFile(p) as z:
                    require(z.namelist()==['chunk.bin'] and z.getinfo('chunk.bin').file_size<=BLOCK,name)
                    with z.open('chunk.bin') as inp: shutil.copyfileobj(inp,f,1048576)
            f.close()
            require(tmp.stat().st_size==m['size'] and digest(tmp)==m['sha256'],'full hash mismatch')
            valid(tmp)
            require(not out.exists(),'output exists')
            tmp.rename(out)
            print('RESTORED',m['sha256'])
        finally:
            f.close()
            tmp.unlink(missing_ok=True)
if __name__=='__main__':
    if len(sys.argv)!=4 or sys.argv[1] not in ('pack','restore'):
        sys.exit('transfer.py pack source.zip new_dir | restore new_dir/FR_manifest.json fresh.zip')
    (pack if sys.argv[1]=='pack' else restore)(Path(sys.argv[2]),Path(sys.argv[3]))
