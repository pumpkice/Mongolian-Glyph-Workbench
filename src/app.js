(() => {
  'use strict';
  const G=window.Glyph, $=id=>document.getElementById(id);
  const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x;};
  const button=(text,fn)=>{const x=el('button',text);x.type='button';x.onclick=fn;return x;};
  const canvas=(w,h)=>{const c=el('canvas');c.width=w;c.height=h;return c;};
  const palette=['#14695d','#b24e23','#3356ab','#783c87'];
  const hints={
    '原图':'仅截取标注外框。邻字、连笔和纸面纹理可能同时入框。',
    '轮廓':'实线来自原始标注，虚线标出显式关联的字腔。无虚线不能推定没有字腔。',
    '墨迹':'按像素中心裁入多边形，保留灰度不高于当前阈值的像素。',
    '负形':'外框内对墨迹取反，含外部背景。背景面积不能代替字腔面积。',
    '骨架':'朱红为细化像素，浅绿为阈值墨迹。骨架不能说明刻刀方向或书写顺序。',
    '存档骨架':'读取 V1.4 预存位图。此图层不随当前阈值变化，下方数值仍是本次复算值。',
    '骨架差异':'深色为两版重合，蓝色仅在存档中，朱红仅在本次复算中。先核对阈值与图像来源。',
    '叠加':'轮廓按外框中心对齐。统一像素比例仍受扫描分辨率影响，不能据此推断原版字号。'
  };
  let dataset={rows:[],warnings:[],images:new Map()},picked=[],active=null,mode='骨架',pg=0,limit=10;
  let reviews=new Map(),dirty=false,edited=false,busy=false, panels=[];
  const threshold=()=>Number($('threshold').value);
  const reviewKey=(r,t=threshold())=>JSON.stringify([r.key,t]);
  function message(msg,ok=false){
    $('feedback').textContent=msg;$('feedback').className=ok?'ok':'';$('feedback').hidden=!msg;
    if(msg&&!ok)$('feedback').scrollIntoView({block:'nearest'});
  }
  function download(name,content){
    const blob=content instanceof Blob?content:new Blob([JSON.stringify(content,null,2)+'\n'],{type:'application/json'});
    const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000);
    $('saved').textContent='已请求下载 '+name+'，请核对下载目录。';
  }
  async function digest(file){
    if(!globalThis.crypto?.subtle)throw Error('浏览器未开放本地校验功能。请按说明通过本机 localhost 打开。');
    const v=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
    return Array.from(v,x=>x.toString(16).padStart(2,'0')).join('');
  }
  function demoFiles(){
    return Object.entries(globalThis.DEMO).map(([name,b64])=>new File(
      [Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],name,{type:name.endsWith('png')?'image/png':'application/json'}));
  }
  function confirmed(){
    return !edited || confirm('当前填写的意见尚未记录。放弃这次输入？');
  }
  async function load(files,demo=false){
    if(busy||!files.length||(!confirmed())||(dirty&&!confirm('尚有复核记录未导出。继续将清空本次会话，确定继续？')))return;
    busy=true;const d={rows:[],warnings:[],images:new Map(),counts:{},demo};
    const names=new Set(),texts=[],seen=new Set();
    try{
      message('读取并校验所选文件…',true);
      let pixels=0;
      for(const f of files){
        if(names.has(f.name))throw Error('存在同名文件，请分批导入。');
        names.add(f.name);
        if(f.size>80*1024*1024)throw Error('单文件上限为 80 MiB');
        const ref={name:f.name,sha:await digest(f)};
        if(/\.(png|webp|jpe?g)$/i.test(f.name)){
          const bitmap=await createImageBitmap(f);
          pixels+=bitmap.width*bitmap.height;
          if(pixels>110000000){bitmap.close();throw Error('本批图像超过 1.1 亿像素，请分批处理');}
          d.images.set(f.name,{...ref,w:bitmap.width,h:bitmap.height,bitmap});
        }else if(/\.(json|txt)$/i.test(f.name))texts.push({...ref,text:await f.text()});
        else throw Error('仅接受 JSON、TXT、PNG、JPEG 或 WebP，请先解压。');
      }
      const classes=texts.find(f=>f.name.toLowerCase()==='classes.txt');
      for(const f of texts){
        if(f===classes||/^(atlas|shape[0-9]+)\.json$/.test(f.name))continue;
        if(seen.has(f.sha))throw Error('本批含内容完全相同的标注，请去重后重试');
        seen.add(f.sha);let parsed;
        if(/\.json$/i.test(f.name))parsed=G.labelStudio(JSON.parse(f.text),f,d.images);
        else{
          if(!classes)throw Error('YOLO 导入需同时选中 classes.txt。');
          const images=[...d.images.values()].filter(i=>i.name.replace(/\.[^.]+$/,'')===f.name.slice(0,-4));
          if(images.length>1)throw Error('同一标签匹配多张图片，请保留正确的一份。');
          parsed=G.yolo(f.text,classes.text,f,classes,images[0]);
          for(const r of parsed.rows)if(r.status)parsed.warnings.push({at:r.locator,reason:r.status});
        }
        d.rows.push(...parsed.rows);
        for(const w of parsed.warnings)d.warnings.push({file:f.name,...w});
        for(const [k,n] of Object.entries(parsed.counts))d.counts[k]=(d.counts[k]||0)+n;
      }
      if(!d.rows.length)throw Error('没有可检索的蒙古文部件。请检查文件格式、类别映射和多边形。');
      const bind=window.MGWArchive.prepare(texts,d.rows);
      if(bind)for(const r of d.rows)r.prior=bind(r);
      for(const i of dataset.images.values())i.bitmap.close();
      $('modes').replaceChildren();
      for(const m of Object.keys(hints))if(bind||!['存档骨架','骨架差异'].includes(m))
        $('modes').append(button(m,()=>{if(confirmed()){mode=m;draw();}}));
      dataset=d;reviews=new Map();dirty=false;edited=false;pg=0;mode='骨架';
      $('query').value=G.filter(d.rows,'U+182A').length?'U+182A':'';
      last=140;$('threshold').value='140';$('progress').textContent='';$('scale').checked=false;$('page').replaceChildren(new Option('全部页面',''));
      for(const p of [...new Set(d.rows.map(x=>x.page))].sort())$('page').add(new Option(p,p));
      $('dataset').textContent=(demo?'合成示例，编码仅作测试':'本地导入')+'　'+d.rows.length+' 个部件　'+new Set(d.rows.map(r=>r.code)).size+' 个编码';
      $('warnings').textContent='统计所选导出中的区域，Page 仅指显式页框。\n'+JSON.stringify(d.counts,null,2)+'\n'+
        d.warnings.slice(0,100).map(w=>[w.file,w.at,w.reason].join(' ')).join('\n')+(d.warnings.length>100?'\n仅显示前 100 条，完整列表可导出。':'');
      $('warnCount').textContent='导入检查（'+d.warnings.length+' 条提示）';
      picked=[];active=null; message('');
      chooseSamples();
    }catch(e){
      if(d!==dataset)for(const i of d.images.values())i.bitmap.close();
      message('导入失败。'+e.message);
    }finally{busy=false;}
  }
  const matches=()=>G.filter(dataset.rows,$('query').value,$('page').value);
  function chooseSamples(){
    if(!confirmed())return;
    const pages=new Set();picked=[];
    for(const r of matches()){
      if(!pages.has(r.page)){picked.push(r);pages.add(r.page);}
      if(picked.length===4)break;
    }
    active=picked[0]||null; show();
  }
  function removeOrAdd(r){
    if(!confirmed())return;
    if(picked.includes(r)){picked=picked.filter(x=>x!==r);if(r===active)active=picked[0]||null;}
    else if(picked.length<4){picked.push(r);active=r;}else{message('已选满四例，请先移除一个部件。');return;}
    message('');show();
  }
  function bbox(r){
    const x=r.points.map(p=>p[0]*r.w), y=r.points.map(p=>p[1]*r.h);
    const l=Math.floor(Math.min(...x)),t=Math.floor(Math.min(...y));
    return {l,t,w:Math.ceil(Math.max(...x))-l,h:Math.ceil(Math.max(...y))-t};
  }
  function thumb(r){
    const c=canvas(88,100);
    if(r.bitmap){
      const {l,t,w,h}=bbox(r),f=80/Math.max(w,h);
      if(w*h>0)c.getContext('2d').drawImage(r.bitmap,l,t,w,h,44-w*f/2,50-h*f/2,w*f,h*f);
    }
    return c;
  }
  function results(){
    const rows=matches(),n=Math.max(1,Math.ceil(rows.length/limit));pg=Math.max(0,Math.min(pg,n-1));
    $('hits').textContent=rows.length+' 个部件';$('range').textContent=(pg+1)+' / '+n;
    $('prev').disabled=pg===0;$('next').disabled=pg+1>=n;$('sample').disabled=!rows.length;
    const list=$('results');list.replaceChildren();list.scrollTop=0;
    for(const r of rows.slice(pg*limit,(pg+1)*limit)){
      const b=button('',()=>removeOrAdd(r)),s=el('span');b.className='card';b.dataset.id=r.id;
      b.setAttribute('aria-pressed',String(picked.includes(r)));
      b.title=r.file+' '+r.locator;s.append(el('b',r.page+'　'+r.code),el('small',r.id+(r.status?' · '+r.status:'')));
      b.append(thumb(r),s,el('strong',picked.includes(r)?'−':'+'));list.append(b);
    }
    if(!rows.length)list.append(el('p','无匹配结果。可清空检索或更换页面。','hint'));
    $('allSources').disabled=!rows.length;$('sweep').disabled=!rows.length||rows.length>100||busy&&!!$('progress').dataset.running;
    $('sampleStatus').textContent=picked.some(x=>!rows.includes(x))?'比较栏保留了当前筛选以外的部件。':'按页取样取各页首条匹配记录，最多四页。';
  }
  function path(ctx,points){
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
  }
  function local(r,o,b){return o.points.map(([x,y])=>[r.w*x-b.l,r.h*y-b.t]);}
  function compute(r,i,cutoff=threshold()){
    const p={r,col:palette[i],status:r.status};
    if(r.status)return p;
    const b=bbox(r),{w,h,l,t}=b;
    if(!w||!h||w*h>1000000||Math.max(w,h)>5000||w*h*Math.min(w,h)>130000000)
      return {...p,status:'外框过大或为空，已暂停细化'};
    const c=canvas(w,h),ctx=c.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(r.bitmap,l,t,w,h,0,0,w,h);
    const points=local(r,r,b),a=G.analyse(ctx.getImageData(0,0,w,h).data,w,h,points,cutoff);
    let old;
    try{old=window.MGWArchive.compare(r.prior,b,points,a);}
    catch{old={problem:'存档位图无效'};}
    return {...p,b,points,a,src:c,old};
  }
  function view(group,unified){
    const c=canvas(620,416),ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
    for(const p of group){
      if(p.status||(['存档骨架','骨架差异'].includes(mode)&&!p.old?.report))continue;
      const {w,h}=p.b,f=unified||Math.min(540/w,375/h);
      ctx.save();ctx.translate((620-w*f)/2,(416-h*f)/2);ctx.scale(f,f);
      if(mode==='轮廓'||mode==='叠加'){
        ctx.strokeStyle=p.col;ctx.lineWidth=3/f;path(ctx,p.points);
        if(mode==='轮廓'){ctx.fillStyle=p.col+'15';ctx.fill('evenodd');}
        ctx.stroke();ctx.setLineDash([9/f,6/f]);
        for(const hole of p.r.holes){path(ctx,local(p.r,hole,p.b));ctx.stroke();}
      }else if(mode==='原图')ctx.drawImage(p.src,0,0);
      else{
        const temp=canvas(w,h),g=temp.getContext('2d'),im=g.createImageData(w,h);
        for(let j=0;j<w*h;j++){
          const ink=!!p.a.mask[j],sk=!!p.a.skeleton[j];
          const rgb=mode==='存档骨架'?(p.old.s[j]?[31,87,159]:p.old.m[j]?[188,212,226]:[255,255,255]):
            mode==='骨架差异'?(p.old.s[j]?(sk?[22,50,49]:[31,87,159]):sk?[198,49,16]:[255,255,255]):
            mode==='骨架'?(sk?[184,49,20]:ink?[187,212,201]:[255,255,255]):
            (mode==='负形'?!ink:ink)?[24,53,50]:[255,255,255];
          im.data.set([...rgb,255],4*j);
        }
        g.putImageData(im,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(temp,0,0);
      }
      ctx.restore();
    }
    return c;
  }
  function focus(r){if(confirmed()){active=r;draw();}}
  function draw(){
    last=threshold();
    const root=$('panels'),leg=$('legend');root.replaceChildren();leg.replaceChildren();
    $('selected').textContent=picked.length+' / 4';$('hint').textContent=hints[mode];$('clear').disabled=!picked.length;
    for(const b of $('modes').children)b.setAttribute('aria-pressed',String(b.textContent===mode));
    $('number').textContent=threshold();$('evidence').disabled=!active;
    panels=picked.map((r,i)=>compute(r,i));
    const archived=['存档骨架','骨架差异'].includes(mode);
    const good=panels.filter(p=>p.a&&(!archived||p.old?.report));$('png').disabled=good.length===0 || good.length!==panels.length;
    const unified=$('scale').checked&&good.length?Math.min(...good.flatMap(p=>[540/p.b.w,375/p.b.h])):0;
    const groups=mode==='叠加'&&panels.length?[panels]:panels.map(p=>[p]);
    root.style.setProperty('--n',String(groups.length||1));
    if(!picked.length)root.append(el('p','从检索结果中选择部件，或使用“按页取样”。','hint'));
    for(const group of groups){
      const p=group[0],r=p.r,box=el('div',undefined,'panel'+(r===active?' current':''));
      if(mode!=='叠加'){
        const b=button(r.page+'　'+r.code+'　'+r.id,()=>focus(r));b.style.color=p.col;b.title='设为当前复核部件';box.append(b);
      }
      if(group.some(q=>good.includes(q)))box.append(view(group,unified));
      const cap=p.status||(archived&&p.old?.problem)||(archived&&p.old?.report?'骨架差异 '+p.old.report.skeleton_xor+' px':'')||(!p.a.ink?'未检测到墨迹':!p.a.count?'细化后没有保留像素':p.b.w+' × '+p.b.h+' px　显式字腔 '+r.holes.length);
      box.append(el('small',mode==='叠加'?'可绘制 '+good.length+' / '+panels.length+' 例，按下方编号切换复核目标':cap));
      root.append(box);
    }
    for(const p of panels){
      const b=button((active===p.r?'复核中　':'')+p.r.page+'　'+p.r.id+(p.status?'（不可绘制）':''),()=>focus(p.r));
      b.style.borderColor=p.col;b.style.color=p.col;leg.append(b);
      const remove=button('×',()=>removeOrAdd(p.r));remove.setAttribute('aria-label','移除 '+p.r.id);leg.append(remove);
    }
    const current=panels.find(p=>p.r===active),a=current?.a;
    const old=current?.old;
    $('auditNote').hidden=!old;
    $('auditNote').textContent=old?.problem||(old?.report?'V1.4 存档共 '+old.report.skeleton+' 个骨架像素。当前差异为墨迹 '+old.report.ink_xor+' px，骨架 '+old.report.skeleton_xor+' px。':'');
    $('current').textContent=active?active.page+'　'+active.id:'未选择';
    $('measures').replaceChildren();
    for(const [k,v] of [['墨迹像素',a?.ink],['骨架像素',a?.count],['端点',a?.ends],['分叉像素',a?.branches]]){
      const s=el('span',k);s.append(el('b',v??'—'));$('measures').append(s);
    }
    for(const id of ['decision','memo','save'])$(id).disabled=!a;
    const note=active&&reviews.get(reviewKey(active));
    $('decision').value=note?.decision||'待复核';$('memo').value=note?.memo||'';edited=false;
    $('saved').textContent='本次会话 '+reviews.size+' 条记录'+(note?'，当前阈值已有记录':'')+(dirty?'，尚未导出':'');
    tracePanel();
  }
  function show(){results();draw();}
  function tracePanel(){
    const t=$('trace');t.replaceChildren();
    const r=active;if(!r){t.append('请先选中部件。');return;}
    const tr=G.trace(r),d=el('dl');
    const put=(name,value)=>{d.append(el('dt',name),el('dd',value));};
    put('来源文件',tr.file+'　'+tr.format);
    put('原图', (tr.image||'缺失')+(r.status?'　'+r.status:'　'+r.w+' × '+r.h+' px'));
    if(r.format==='Label Studio')put('任务 / 标注',(tr.task??'未记')+' / '+(tr.annotation??'未记'));
    else put('类别表',tr.class_file+'　'+tr.class_index+' → '+tr.class_label);
    put('原始位置',tr.region.locator+'　'+r.id+'　'+r.code);
    put('词框 / 列框',(tr.word?.id||'未关联')+' / '+(tr.column?.id||'未关联'));
    put('部件组 / 字腔',(r.group||'未登记')+' / '+(tr.counters.map(c=>c.id).join('，')||'未显式关联'));
    t.append(d);
    if(r.bitmap){
      const w=1500,h=Math.max(1,Math.round(w*r.h/r.w)),c=canvas(w,Math.min(840,h)),ctx=c.getContext('2d');
      const f=Math.min(c.width/r.w,c.height/r.h);ctx.translate((c.width-r.w*f)/2,0);ctx.scale(f,f);
      ctx.drawImage(r.bitmap,0,0);
      function mark(o,color,size){if(!o)return;path(ctx,o.points.map(([x,y])=>[x*r.w,y*r.h]));ctx.lineWidth=size/f;ctx.strokeStyle=color;ctx.stroke();}
      mark(r.parent?.parent,'#3768b2',2);mark(r.parent,'#078353',3);mark(r,'#df4516',4);
      c.setAttribute('aria-label','页面定位图');t.append(c,el('p','朱红为当前部件，绿色为显式词框，蓝色为显式列框。缺失关系留空。','hint'));
    }
    const detail=el('details');detail.append(el('summary','查看原始标注、关系位置与文件 SHA-256'),
      el('pre',JSON.stringify({source:tr,raw:r.raw},null,2)));t.append(detail);
  }
  function evidence(p,t=threshold()){
    const a=p.a;
    return {source:G.trace(p.r),threshold:t,archive:p.old?.report||p.old||undefined,measurements:a?{ink:a.ink,skeleton:a.count,endpoints:a.ends,branch_pixels:a.branches}:null,
      warning:p.status||(!a?.ink?'无墨迹':!a?.count?'细化无剩余像素':'')};
  }
  function envelope(type,entries){return {schema:'MGW-'+type+'-1',version:G.VERSION,synthetic:dataset.demo,entries};}
  function save(){
    const p=panels.find(x=>x.r===active);if(!p?.a)return;
    if(reviews.has(reviewKey(active))&&!confirm('这个部件在当前阈值已有记录，确认替换本次会话中的意见？'))return;
    reviews.set(reviewKey(active),{...evidence(p),decision:$('decision').value,memo:$('memo').value.trim()});
    dirty=true;draw();$('saved').textContent='已记录 '+active.id+'，阈值 '+threshold()+'。共 '+reviews.size+' 条，请及时导出。';
  }
  async function restore(f){
    if(!f||!confirmed())return;
    try{
      if(f.size>20*1024*1024)throw Error('文件过大');
      const data=JSON.parse(await f.text()),pending=new Map(),map=new Map(dataset.rows.map(r=>[r.key,r]));
      if(data.schema!=='MGW-review-1'||data.version!==G.VERSION||!Array.isArray(data.entries))throw Error('格式或版本不匹配');
      for(const e of data.entries){
        const s=e.source,t=e.threshold,r=map.get(JSON.stringify([s.sha256,s.region.locator,s.image_sha256||'',s.classes_sha256||'']));
        if(!r || JSON.stringify(G.trace(r))!==JSON.stringify(s)||!Number.isInteger(t)||t<0||t>255||
          ![...$('decision').options].some(x=>x.value===e.decision)||typeof e.memo!=='string'||e.memo.length>600)
          throw Error('来源、图像、意见或定位不匹配，整批取消');
        const computed=compute(r,0,t);
        if(!computed.a || JSON.stringify(evidence(computed,t).measurements)!==JSON.stringify(e.measurements))
          throw Error('量测值与当前图像复算不符，整批取消');
        if(JSON.stringify(computed.old?.report||computed.old||undefined)!==JSON.stringify(e.archive))throw Error('存档图层版本不匹配');
        const key=reviewKey(r,t);
        if(pending.has(key))throw Error('文件内存在重复记录');
        if(reviews.has(key)&&JSON.stringify(reviews.get(key))!==JSON.stringify(e))throw Error('与当前意见冲突，请先导出后在新会话中打开');
        pending.set(key,e);
      }
      for(const pair of pending)reviews.set(...pair);
      draw();message('已按来源与阈值载入 '+pending.size+' 条复核记录。',true);
    }catch(e){message('未载入。'+e.message);}
  }
  function exportImage(){
    const cs=[...$('panels').querySelectorAll('canvas')];if(!cs.length)return;
    const w=Math.max(cs.length,2)*620,c=canvas(w,585+picked.length*37),ctx=c.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,w,c.height);
    ctx.font='27px sans-serif';ctx.fillStyle='#183837';ctx.fillText('MGW V1.4 RC1　'+mode+'　T = '+threshold()+'　'+($('scale').checked?'统一像素比例':'分别适配')+(dataset.demo?'　合成示例':'　内部研究数据'),32,50);
    cs.forEach((v,i)=>ctx.drawImage(v,(i+.5)*w/cs.length-310,65));
    panels.forEach((p,i)=>{ctx.fillStyle=p.col;ctx.fillText([p.r.page,p.r.code,p.r.id,p.r.locator].join('　'),32,522+i*37,w-64);});
    ctx.font='20px sans-serif';ctx.fillStyle='#445f5a';ctx.fillText(hints[mode],32,c.height-28,w-64);
    c.toBlob(b=>b?download('MGW-'+mode+'.png',b):message('浏览器未能导出图版。'));
  }
  $('open').onclick=()=>$('files').click();
  $('files').onchange=e=>{load([...e.target.files]);e.target.value='';};
  $('demo').onclick=()=>load(demoFiles(),true);
  $('reset').onclick=()=>{$('query').value='';$('page').value='';pg=0;results();};
  $('prev').onclick=()=>{pg--;results();};$('next').onclick=()=>{pg++;results();};
  $('page').onchange=$('query').oninput=()=>{pg=0;results();};
  $('sample').onclick=chooseSamples;
  $('clear').onclick=()=>{if(confirmed()){picked=[];active=null;show();}};

  let last=140;
  $('threshold').oninput=()=>{$('number').textContent=threshold();};
  $('threshold').onchange=()=>{if(!confirmed()){$('threshold').value=last;$('number').textContent=last;return;}last=threshold();mode='骨架';draw();};
  $('default').onclick=()=>{$('threshold').value=140;$('threshold').onchange();};
  $('scale').onchange=()=>{if(confirmed())draw();else $('scale').checked=!$('scale').checked;};
  $('memo').oninput=$('decision').onchange=()=>{edited=true;};
  $('save').onclick=save;
  $('export').onclick=()=>{
    if(edited){message('意见尚未记录，请点击“记录本次复核”。');return;}
    if(!reviews.size){message('当前没有复核记录。');return;}
    download('MGW-reviews.json',envelope('review',[...reviews.values()]));dirty=false;message('');
  };
  $('reload').onclick=()=>$('sidecar').click();
  $('sidecar').onchange=e=>{restore(e.target.files[0]);e.target.value='';};
  $('png').onclick=exportImage;
  $('evidence').onclick=()=>download('MGW-sources.json',envelope('evidence',panels.map(p=>evidence(p))));
  $('allSources').onclick=()=>download('MGW-index.json',envelope('index',matches().map(r=>({source:G.trace(r)}))));
  $('sweep').onclick=async()=>{
    if(busy)return;
    const batch=matches(),entries=[];
    if(batch.length>100||!batch.length)return;
    busy=true;$('sweep').disabled=true;$('progress').dataset.running='yes';
    try{
      for(let i=0;i<batch.length;i++){
        for(const t of [120,140,160])entries.push(evidence(compute(batch[i],0,t),t));
        $('progress').textContent='已复算 '+(i+1)+' / '+batch.length;
        if(i%4===0)await new Promise(resolve=>setTimeout(resolve,0));
      }
      download('MGW-sweep.json',envelope('sweep',entries));
    }catch(e){message('复算未完成。'+e.message);}
    finally{busy=false;delete $('progress').dataset.running;results();}
  };
  $('issues').onclick=()=>download('MGW-import.json',{version:G.VERSION,counts:dataset.counts,warnings:dataset.warnings});
  addEventListener('beforeunload',e=>{if(edited||dirty){e.preventDefault();e.returnValue=true;}});
  load(demoFiles(),true);
})();
