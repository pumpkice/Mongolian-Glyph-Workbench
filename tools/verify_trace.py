"""Read-only verification of MGW provenance exports against original local files.
No browser, Node, network, images library or application code is imported.
Usage: python tools/verify_trace.py MGW-index.json /path/to/input_folder
"""
from pathlib import Path
from functools import lru_cache
import argparse
import hashlib
import json
import re
from urllib.parse import unquote

def check(ok, explanation):
    if not ok:
        raise ValueError(explanation)

def canonical(s):
    if len(s)==1 and 0x1800 <= ord(s) <= 0x18AF:
        return f'U+{ord(s):04X}'
    m=re.fullmatch(r'(?:U\+)?(18[0-9A-F]{2})',s.strip().upper())
    if m: return 'U+'+m[1]
    if re.fullmatch(r'U=180[45](?:\(.*\))?',s,re.I): return 'U+'+s[2:6]
    raise ValueError('unsupported category')

def verify(export, folder):
    base=Path(folder).resolve()
    @lru_cache(None)
    def read(name,digest):
        path=(base/name).resolve()
        check(path.parent==base and path.name==name,'not a local basename')
        data=path.read_bytes()
        check(hashlib.sha256(data).hexdigest()==digest,'source bytes changed: '+name)
        return data
    @lru_cache(None)
    def doc(name,digest):
        return json.loads(read(name,digest).decode('utf-8-sig'))
    @lru_cache(None)
    def lines(name,digest):
        return read(name,digest).decode('utf-8-sig').splitlines()
    payload=json.loads(Path(export).read_text(encoding='utf-8-sig'))
    check(payload['schema'] in ['MGW-'+s+'-1' for s in ('review','index','sweep','evidence')],'unknown schema')
    unique=set()
    for i,e in enumerate(payload['entries']):
        s=e['source']
        key=(s['sha256'],s['region']['locator'],s['image_sha256'],s.get('classes_sha256'),e.get('threshold'))
        check(key not in unique,'duplicate entry')
        unique.add(key)
        if s['image_sha256']:read(s['image'],s['image_sha256'])
        if s['format']=='YOLO':
            row=lines(s['file'],s['sha256'])
            label=lines(s['class_file'],s['classes_sha256'])
            n=int(s['region']['locator'][1:])
            check(0<n<=len(row) and s['region']['locator']=='L'+str(n),'invalid text row')
            c=int(row[n-1].split()[0])
            check(0<=c<len(label) and c==s['class_index'] and label[c]==s['class_label'],'class mapping mismatch')
            check(canonical(label[c])==s['code'] and s['region']['id']==f'YOLO-L{n:04d}','text region mismatch')
            check(not s['word'] and not s['column'] and not s['counters'],'invented text relation')
            if s['image_sha256']:check(Path(s['image']).stem==Path(s['file']).stem,'image stem mismatch')
            continue
        check(s['format']=='Label Studio','unknown format')
        root=doc(s['file'],s['sha256'])
        def resolve(ptr):
            v=root
            for part in ptr.split('/')[1:]:
                if isinstance(v,list):
                    check(part.isdecimal(),'invalid array index')
                    v=v[int(part)]
                else: v=v[part]
            return v
        prefix=s['region']['locator'].rsplit('/result/',1)[0]
        check(re.fullmatch(r'(?:/[0-9]+)?/annotations/[0-9]+',prefix),'bad annotation locator')
        task=resolve(prefix.split('/annotations/')[0])
        check(task.get('id')==s['task'] and resolve(prefix).get('id')==s['annotation'],'task or annotation mismatch')
        image=task.get('data',{}).get('image','')
        check(unquote(re.split(r'[?#]',image)[0].replace(chr(92),'/').split('/')[-1])==s['image'],'image mismatch')
        def in_scope(pointer):
            check(pointer.startswith(prefix+'/result/'),'cross-annotation reference')
            return resolve(pointer)
        def region(r):
            obj=in_scope(r['locator'])
            check(str(obj['id'])==r['id'],'ID mismatch at '+r['locator'])
            return obj
        g=region(s['region'])
        check(g['type']=='polygonlabels' and canonical(g['value']['polygonlabels'][0])==s['code'],'code mismatch')
        check(g.get('original_width')==s.get('width') and g.get('original_height')==s.get('height'),'size mismatch')
        def connected(child,parent,expected):
            obj=region(parent)
            k=obj['value'][obj['type']][0].split('-')[-1]
            check(k==expected,'unexpected parent category')
            check(child.get('edges'),'missing relation pointer')
            for loc in child['edges']:
                rel=in_scope(loc)
                check(rel['type']=='relation' and str(rel['from_id'])==child['id'] and str(rel['to_id'])==parent['id']
                      and rel.get('direction','right')=='right','relation mismatch')
        if s['word']:connected(s['region'],s['word'],'Word')
        if s['column']:connected(s['word'],s['column'],'Column')
        for ctr in s['counters']:
            obj=region(ctr)
            check(obj['value'][obj['type']][0].split('-')[-1]=='Counter','bad counter')
            check(ctr['edges'],'missing counter relation')
            for loc in ctr['edges']:
                rel=in_scope(loc)
                check(rel['type']=='relation' and str(rel['from_id'])==ctr['id'] and str(rel['to_id'])==s['region']['id']
                      and rel.get('direction','right')=='right','bad counter relation')
    check(unique,'no entries')
    return len(unique)

if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('export');ap.add_argument('folder')
    args=ap.parse_args()
    try: print('Verified source entries:',verify(args.export,args.folder))
    except (OSError,ValueError,KeyError,IndexError,TypeError,AttributeError) as exc:
        raise SystemExit('Verification failed: '+str(exc)) from exc
