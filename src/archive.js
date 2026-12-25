/* Optional local comparison with V1.4 fixed layers. No atlas is distributed. */
(function(root){
'use strict';
function unpack(s,n){
  const bytes=atob(s);
  if(bytes.length!==Math.ceil(n/8))throw Error('图层长度不符');
  return Uint8Array.from({length:n},(_,i)=>+(!!(bytes.charCodeAt(i>>3)&(128>>(i%8)))));
}
const id=(r)=>JSON.stringify([r.page,r.id,r.code]);
function prepare(files,rows){
  const a=files.find(f=>f.name==='atlas.json'),parts=files.filter(f=>/^shape\d+\.json$/.test(f.name));
  if(!a&&!parts.length)return null;
  if(!a||!parts.length)throw Error('核对旧版需同时选择 atlas.json 和对应 shape 分片。');
  const byKey=new Map(),shards=new Map(),counts=new Map();
  for(const r of rows)counts.set(id(r),(counts.get(id(r))||0)+1);
  JSON.parse(a.text).forEach((r,i)=>{
    if(r.kind!=='Grapheme')return;
    byKey.set(id(r),byKey.has(id(r))?null:i);
  });
  for(const f of parts)shards.set(f.name,{sha:f.sha,values:JSON.parse(f.text)});
  return function bind(r){
    const i=byKey.get(id(r));
    if(!Number.isInteger(i)||counts.get(id(r))!==1)return {problem:'无唯一页码、区域与编码匹配'};
    const name='shape'+Math.floor(i/100)+'.json',part=shards.get(name);
    if(!part?.values[i])return {problem:'缺少对应分片记录'};
    const [w,h,mask,sk,,outline]=part.values[i];
    return {w,h,mask,sk,outline,meta:{atlas_sha256:a.sha,shard:name,shard_sha256:part.sha,index:i}};
  };
}
function compare(old,b,points,a){
  if(!old)return null;
  if(old.problem)return {problem:old.problem};
  const {w,h,outline,meta}=old;
  if(w!==b.w||h!==b.h||!Array.isArray(outline)||outline.length!==points.length||
      !points.every((p,j)=>p.every((v,k)=>Number.isFinite(outline[j]?.[k])&&Math.abs(v-outline[j][k])<=.006)))
    return {problem:'轮廓尺寸或顶点不符，停止逐像素核对'};
  const m=unpack(old.mask,w*h),s=unpack(old.sk,w*h);
  let ink=0,skeleton=0,inkXor=0,skXor=0;
  for(let i=0;i<m.length;i++){
    ink+=m[i];skeleton+=s[i];inkXor+=m[i]^a.mask[i];skXor+=s[i]^a.skeleton[i];
  }
  return {m,s,report:{...meta,ink,skeleton,ink_xor:inkXor,skeleton_xor:skXor}};
}
const api={unpack,prepare,compare};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.MGWArchive=api;
})(globalThis);
