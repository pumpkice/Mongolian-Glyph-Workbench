/* Mongolian Glyph Workbench • independent edition. No DOM or package dependencies. */
(function (root) {
  'use strict';
  const VERSION = '1.4.0-rc.1';
  const aliases = new Map(Object.entries({
    a:'1820', e:'1821', i:'1822', o:'1823', u:'1824', ö:'1825', ü:'1826', n:'1828',
    b:'182A', q:'182C', g:'182D', γ:'182D', m:'182E', l:'182F', s:'1830', š:'1831',
    t:'1832', d:'1833', č:'1834', ǰ:'1835', y:'1836', r:'1837', w:'1838'
  }));
  function code(text, keyboard=false) {
    const s=String(text??'').trim().normalize('NFC').toLowerCase();
    if (keyboard && aliases.has(s)) return 'U+'+aliases.get(s);
    if (/^[\u1800-\u18af]$/u.test(s)) return 'U+'+s.codePointAt(0).toString(16).toUpperCase();
    const m=/^(?:u\+)?(18[0-9a-f]{2})$/.exec(s);
    return m ? 'U+'+m[1].toUpperCase() : '';
  }
  function category(name) {
    const s=String(name||'').trim();
    const c=code(s)||(/^U=180[45](?:\(.*\))?$/i.test(s)?'U+'+s.slice(2,6):'');
    if(c) return ['Grapheme',c];
    for(const k of ['Page','Column','Word','Counter']) if(s===k||s.endsWith('-'+k)) return [k,''];
    return ['Other',''];
  }
  function basename(path) {
    const name=String(path||'').split(/[?#]/)[0].split(/[\\/]/).pop();
    try { return decodeURIComponent(name); } catch { return name; }
  }
  function pageOf(s){return s.replace(/^[0-9a-f]{8}-/i,'').replace(/\.[^.]+$/,'')||'未命名';}
  const finite=v=>typeof v==='number'&&Number.isFinite(v);
  function polygon(points,scale=1){
    if(!Array.isArray(points)||points.length<3||points.length>8192 ||
       !points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>finite(v)&&v>=0&&v<=scale)))return null;
    const ps=points.map(p=>p.map(v=>v/scale));
    if(new Set(ps.map(p=>p.join(','))).size<3)return null;
    return ps;
  }
  function rect(v){
    const {x,y,width:w,height:h}=v;
    if(![x,y,w,h].every(finite)||w<=0||h<=0||v.rotation)return null;
    return polygon([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],100);
  }
  function pack(){
    return {rows:[], counts:{Page:0,Column:0,Word:0,Grapheme:0,Counter:0},warnings:[],objects:[]};
  }
  function warn(d,at,reason) {d.warnings.push({at,reason});}
  function add(d,r,meta){
    d.counts[r.kind]++;
    d.objects.push(r);
    if(r.kind!=='Grapheme')return;
    Object.assign(r,meta);
    r.key=JSON.stringify([r.sha,r.locator,r.imageSha||'',r.classSha||'']);
    d.rows.push(r);
  }
  // The original result is referenced, never modified. Duplicate labels are resolved only
  // for a uniquely identifiable counter. No hierarchy is inferred by spatial overlap.
  function labelStudio(doc,file,images=new Map()){
    const d=pack(), tasks=Array.isArray(doc)?doc:[doc];
    tasks.forEach((task,t)=>{
      const tp=Array.isArray(doc)?'/'+t:'';
      if(!task || !Array.isArray(task.annotations))throw Error('需要包含 annotations 的 Label Studio JSON');
      const image=basename(task.data?.image), img=images.get(image), page=pageOf(image);
      task.annotations.forEach((a,ai)=>{
        const ap=tp+'/annotations/'+ai;
        if(!a || a.was_cancelled || !Array.isArray(a.result)){warn(d,ap,'跳过取消或无结果的标注');return;}
        const groups=new Map(), links=[], attrs=new Map();
        a.result.forEach((raw,i)=>{
          const locator=ap+'/result/'+i;
          if(!raw||!raw.type){warn(d,locator,'缺少结果类型');return;}
          if(raw.type==='relation'){links.push({raw,locator});return;}
          if(!['polygonlabels','rectanglelabels'].includes(raw.type)){
            if(raw.type==='textarea' && raw.from_name==='grapheme_id')attrs.set(String(raw.id),String(raw.value?.text?.[0]??''));
            return;
          }
          const id=String(raw.id??''), v=raw.value||{}, labs=v[raw.type];
          if(!id || !Array.isArray(labs)||labs.length!==1){warn(d,locator,'缺少区域 ID 或标签数量异常');return;}
          const [kind,c]=category(labs[0]);
          const points=raw.type==='polygonlabels'?polygon(v.points,100):rect(v);
          const good=points && !raw.image_rotation && v.closed!==false &&
            (kind!=='Grapheme' || raw.type==='polygonlabels');
          if(kind==='Other'||!good)warn(d,locator,'类别未知、旋转、未闭合或坐标无效，已排除');
          if(!groups.has(id))groups.set(id,[]);
          groups.get(id).push({id,kind,code:c,raw,locator,points,good:!!good&&kind!=='Other'});
        });
        const byId=new Map();
        for(const [id,rs] of groups){
          const counters=rs.filter(r=>r.kind==='Counter');
          let r=rs[0];
          if(rs.length>1){
            if(counters.length===1 && rs.every(q=>q.kind==='Grapheme'||q.kind==='Counter')){
              r=counters[0];r.excluded=rs.filter(q=>q!==r).map(q=>q.locator);
              warn(d,rs.map(q=>q.locator).join(' + '),'同 ID 字腔与编码冲突 '+id+'，保留字腔，编码不计入部件');
            }else{warn(d,r.locator,'同 ID 多重几何 '+id+'，全部隔离');continue;}
          }
          if(r.good) byId.set(id,r);
        }
        const parents=new Map(),children=new Map(),edgeRefs=new Map();
        for(const e of links){
          const {from_id,to_id,direction}=e.raw;
          const f=byId.get(String(from_id)), to=byId.get(String(to_id));
          if(!f||!to||direction && direction!=='right'||
            ({Counter:'Grapheme',Grapheme:'Word',Word:'Column',Column:'Page'})[f.kind]!==to.kind){
              warn(d,e.locator,'端点缺失、方向不明或跨级关系，未作为直接上级'); continue;
          }
          if(!parents.has(f)) parents.set(f,new Set());
          parents.get(f).add(to);
          if(!edgeRefs.has(f))edgeRefs.set(f,[]);
          edgeRefs.get(f).push(e.locator);
        }
        for(const [child,ps] of parents){
          if(ps.size!==1){warn(d,child.locator,'多个上级，保留未决');continue;}
          const [p]=ps;
          child.parent=p; child.edges=edgeRefs.get(child);
          if(!children.has(p))children.set(p,[]);
          children.get(p).push(child);
        }
        for(const r of byId.values()){
          const {original_width:w,original_height:h}=r.raw;
          const match=img && img.w===w && img.h===h;
          const status=!img?'缺少同名图像':!match?'图像尺寸不符':'';
          if(status && r.kind==='Grapheme')warn(d,r.locator,status+'，暂停像素分析');
          const holes=(children.get(r)||[]).filter(c=>c.kind==='Counter'&&c.raw.original_width===w&&c.raw.original_height===h);
          add(d,r,{file:file.name,sha:file.sha,format:'Label Studio',page,image,imageSha:img?.sha||'',
            task:task.id??null,annotation:a.id??null,group:attrs.get(r.id)||'',w,h,status,holes,
            position:'未核',bitmap:match?img.bitmap:null});
        }
      });
    });
    return d;
  }
  function yolo(text,classes,file,classFile,img){
    const d=pack(), labels=classes.replace(/^\uFEFF/,'').split(/\r?\n/);
    if(!classFile||!labels.length)throw Error('需要对应的 classes.txt');
    text.replace(/^\uFEFF/,'').split(/\r?\n/).forEach((line,j)=>{
      if(!line.trim())return;
      const parts=line.trim().split(/\s+/),i=Number(parts.shift()), vals=parts.map(Number);
      const locator='L'+(j+1), [kind,c]=category(labels[i]);
      let points;
      if(vals.length===4 && ['Word','Column','Page'].includes(kind)){
        const [x,y,w,h]=vals;
        points=rect({x:(x-w/2)*100,y:(y-h/2)*100,width:w*100,height:h*100});
      }else if(vals.length%2===0)points=polygon(Array.from({length:vals.length/2},(_,k)=>vals.slice(k*2,k*2+2)));
      if(!Number.isInteger(i)||i<0||!points||kind==='Other'){warn(d,locator,'类别或坐标无法解析，已排除');return;}
      const id='YOLO-L'+String(j+1).padStart(4,'0');
      add(d,{id,kind,code:c,locator,points,raw:line},{file:file.name,sha:file.sha,format:'YOLO',page:pageOf(file.name),
        image:img?.name||'',imageSha:img?.sha||'',classSha:classFile.sha,className:classFile.name,
        classIndex:i,classLabel:labels[i],w:img?.w,h:img?.h,status:img?'':'缺少同名图像',holes:[],group:'',
        position:'未核',bitmap:img?.bitmap||null});
    });
    return d;
  }
  function filter(rows,q='',page=''){
    const canonical=code(q,true), term=q.trim().toLowerCase().replace(/^id:/,'');
    return rows.filter(r=>(!page||r.page===page)&&(canonical ? r.code===canonical :
      !term||[r.id,r.parent?.id,r.group].some(x=>x&&x.toLowerCase().includes(term))));
  }
  function metrics(mask,w,h){
    if(mask.length!==w*h||!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0)throw Error('无效的掩膜尺寸');
    let count=0,ends=0,branches=0;
    for(let i=0;i<mask.length;i++)if(mask[i]){
      count++; const x=i%w,y=Math.floor(i/w); let deg=0;
      for(let a=Math.max(0,y-1);a<=Math.min(h-1,y+1);a++)
        for(let b=Math.max(0,x-1);b<=Math.min(w-1,x+1);b++)if((a!==y||b!==x)&&mask[a*w+b])deg++;
      if(deg===1)ends++; if(deg>=3)branches++;
    }
    return {count,ends,branches};
  }
  // Zhang & Suen (1984), two synchronous deletion passes, zero-padded exterior.
  function thin(mask,w,h){
    if(mask.length!==w*h||!Number.isInteger(w)||!Number.isInteger(h)||w<=0||h<=0)throw Error('无效的掩膜尺寸');
    const W=w+2,pix=new Uint8Array(W*(h+2)),result=new Uint8Array(w*h);
    for(let i=0;i<w*h;i++)pix[(Math.floor(i/w)+1)*W+i%w+1]=mask[i]?1:0;
    const offsets=[-W,1-W,1,W+1,W,W-1,-1,-1-W],p=new Uint8Array(8);
    let changed;
    do{
      changed=false;
      for(let pass=0;pass<2;pass++){
        const drop=[];
        for(let y=1;y<=h;y++)for(let x=1;x<=w;x++){
          const k=y*W+x;if(!pix[k])continue;
          let degree=0, rises=0;
          for(let i=0;i<8;i++)degree+=(p[i]=pix[k+offsets[i]]);
          if(degree<2||degree>6)continue;
          for(let i=0;i<8;i++)if(!p[i]&&p[(i+1)%8])rises++;
          if(rises!==1)continue;
          if(pass===0?(p[0]*p[2]*p[4]||p[2]*p[4]*p[6]):(p[0]*p[2]*p[6]||p[0]*p[4]*p[6]))continue;
          drop.push(k);
        }
        if(drop.length)changed=true;
        for(const k of drop)pix[k]=0;
      }
    }while(changed);
    for(let y=0;y<h;y++)result.set(pix.subarray((y+1)*W+1,(y+1)*W+1+w),y*w);
    return result;
  }
  // Even-odd scanline fill at pixel centres, with left edge included, right excluded.
  function inside(ps,w,h){
    const out=new Uint8Array(w*h);
    for(let y=0;y<h;y++){
      const z=y+.5, xs=[];
      for(let k=0;k<ps.length;k++){
        const [a,b]=ps[k], [c,d]=ps[(k+1)%ps.length];
        if((b>z)!==(d>z))xs.push(a+(z-b)*(c-a)/(d-b));
      }
      xs.sort((a,b)=>a-b);
      for(let i=1;i<xs.length;i+=2){
        const start=Math.min(w,Math.max(0,Math.ceil(xs[i-1]-.5))),end=Math.max(0,Math.min(w,Math.ceil(xs[i]-.5)));
        if(end>start)out.fill(1,y*w+start,y*w+end);
      }
    }
    return out;
  }
  function analyse(rgba,w,h,points,threshold){
    if(!Number.isInteger(threshold)||threshold<0||threshold>255||rgba.length!==4*w*h)throw Error('阈值或像素数量异常');
    const mask=inside(points,w,h);let ink=0;
    for(let i=0;i<mask.length;i++)if(mask[i]){
      const j=i*4;
      mask[i]=+(299*rgba[j]+587*rgba[j+1]+114*rgba[j+2]<=1000*threshold);
      ink+=mask[i];
    }
    const skeleton=thin(mask,w,h);
    return {mask,skeleton,ink,...metrics(skeleton,w,h)};
  }
  function address(r){return {id:r.id,locator:r.locator,edges:r.edges||[]};}
  function trace(r){
    return {format:r.format,file:r.file,sha256:r.sha,image:r.image,image_sha256:r.imageSha,
      class_file:r.className,classes_sha256:r.classSha,class_index:r.classIndex,class_label:r.classLabel,
      page:r.page,task:r.task,annotation:r.annotation,code:r.code,group:r.group,region:address(r),
      word:r.parent?address(r.parent):null,column:r.parent?.parent?address(r.parent.parent):null,
      counters:r.holes.map(address),width:r.w,height:r.h,status:r.status};
  }
  const api={VERSION,code,category,basename,pageOf,polygon,labelStudio,yolo,filter,thin,metrics,inside,analyse,trace};
  if(typeof module!=='undefined' && module.exports)module.exports=api;else root.Glyph=api;
})(globalThis);
