/* Deterministic geometric fixtures. Uses no source scans, font outlines or libraries.
   Rebuild with node tools/build_examples.cjs from the repository root. */
'use strict';
const fs=require('node:fs'),zlib=require('node:zlib'), G=require('../src/core.js');
const W=480,H=300, out={},gray={};
function u32(n){const b=Buffer.alloc(4);b.writeUInt32BE(n>>>0);return b;}
function chunk(tag,data){
  const body=Buffer.concat([Buffer.from(tag),data]);let c=-1;
  for (const x of body){c^=x;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0);}
  return Buffer.concat([u32(data.length),body,u32(~c)]);
}
function png(p){
  const data=Buffer.alloc((W+1)*H);
  for(let y=0;y<H;y++)p.copy(data,y*(W+1)+1,y*W,(y+1)*W);
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',Buffer.concat([u32(W),u32(H),Buffer.from([8,0,0,0,0])])),
    chunk('IDAT',zlib.deflateSync(data,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
function shape(ctx,path,value){
  const m=G.inside(path,W,H);
  for(let i=0;i<m.length;i++)if(m[i])ctx[i]=value;
}
function ellipse(x,y,w,h,n=32){
  return Array.from({length:n},(_,i)=>[+(x+Math.cos(i*2*Math.PI/n)*w).toFixed(3),+(y+Math.sin(i*2*Math.PI/n)*h).toFixed(3)]);
}
function makePage(letter,offset){
  const ctx=Buffer.alloc(W*H,252),result=[];
  const rel=(from_id,to_id)=>result.push({from_id,to_id,direction:'right',type:'relation'});
  function reg(id,lab,p){
    const poly=Array.isArray(p),type=poly?'polygonlabels':'rectanglelabels';
    const value=poly?{points:p.map(([x,y])=>[x*100/W,y*100/H]),closed:true}
      :{x:p.x*100/W,y:p.y*100/H,width:p.w*100/W,height:p.h*100/H,rotation:0};
    value[type]=[lab]; result.push({id,from_name:!poly?'parent_layout':lab==='Counter'?'counter_region':'unicode_label',
      to_name:'image',type,original_width:W,original_height:H,image_rotation:0,value});
  }
  reg(letter+'-P','Page',{x:0,y:0,w:W,h:H});
  for(let j=0;j<3;j++){
    const x=80+j*160, y=140+offset*4, n=j+1,id=letter+'0'+n,word=letter+'-W'+n,col=letter+'-C'+n;
    reg(col,'Column',{x:x-72,y:14,w:144,h:272});reg(word,'Word',{x:x-68,y:30,w:136,h:240});
    rel(col,letter+'-P');rel(word,col);
    const variant=j+offset, radius=48-variant*4, height=39+variant*4;
    const t=(arr)=>arr.map(([a,b])=>[x+a,y+b]);
    const outline=t([[-12,-105],[13,-105],[13,-height-9],[radius-12,-height],[radius+5,-20],[radius+7,16],
      [radius-6,height-4],[10,height+9],[10,75],[33,95],[22,109],[-14,85],[-14,height+8],
      [-radius+8,height-5],[-radius-7,17],[-radius-6,-15],[-radius+8,-height+2],[-12,-height-8]]);
    const hole=ellipse(x+variant*3,y,23-variant*3,19+variant*3,24);
    if(j===2){
      const p=t([[-11,-75],[10,-75],[10,-12],[47,-30],[52,-8],[10,12],[10,77],[-11,77],[-11,19],[-43,36],[-52,16],[-11,-7]]);
      shape(ctx,p,35);reg(id,'U+1820',p);
    }else{
      shape(ctx,outline,36);shape(ctx,hole,252);
      // Two translucent-looking grayscale test bridges to exercise threshold sensitivity.
      shape(ctx,t([[-16,-4],[24,-4],[24,3],[-16,3]]),offset?151:132);
      reg(id,'U+182A',outline);
      if(j===0){reg(id+'-H','Counter',hole);rel(id+'-H',id);}
    }
    if(!(offset&&j===1))rel(id,word);
  }
  out[letter+'.png']=png(ctx);gray[letter]=ctx;
  return {id:100+offset,data:{image:letter+'.png'},annotations:[{id:900+offset,result}]};
}
out['demo.json']=Buffer.from(JSON.stringify([makePage('A',0),makePage('B',1)],null,2)+'\n');
const y=Buffer.alloc(W*H,252),p=[[202,50],[236,50],[236,117],[310,130],[308,159],[236,146],[236,252],[202,252]];
shape(y,p,40);
out['C.png']=png(y);out['C.txt']=Buffer.from('0 '+p.flatMap(([x,y])=>[x/W,y/H]).join(' ')+'\n');
out['classes.txt']=Buffer.from('U+182A\n');
const bundle={};
for(const [name,b] of Object.entries(out)){
  fs.writeFileSync('examples/'+name,b);
  if(name==='demo.json'||/^[AB]\.png$/.test(name))bundle[name]=b.toString('base64');
}
fs.writeFileSync('src/demo.js','// Generated from examples by tools/build_examples.cjs\nglobalThis.DEMO='+JSON.stringify(bundle)+';\n');

// A stand-in for the optional archival format. Introduce a known equal-count
// displacement in A01 to show why matching totals do not prove equal bitmaps.
function pack(mask){
  const b=Buffer.alloc(Math.ceil(mask.length/8));
  mask.forEach((v,i)=>{if(v)b[i>>3]|=128>>(i%8);});
  return b.toString('base64');
}
const atlas=[],shapes={};
const tasks=JSON.parse(out['demo.json'].toString());
const dims=new Map(['A','B'].map(s=>[s+'.png',{w:W,h:H}]));
const {rows}=G.labelStudio(tasks,{name:'demo.json',sha:'sample'},dims);
rows.forEach((r,i)=>{
  atlas.push({page:r.page,id:r.id,kind:r.kind,code:r.code});
  const xs=r.points.map(p=>p[0]*W),ys=r.points.map(p=>p[1]*H);
  const l=Math.floor(Math.min(...xs)),t=Math.floor(Math.min(...ys));
  const w=Math.ceil(Math.max(...xs))-l,h=Math.ceil(Math.max(...ys))-t;
  const points=r.points.map(([x,y])=>[x*W-l,y*H-t]);
  const pixels=new Uint8Array(4*w*h).fill(255);
  for(let j=0;j<w*h;j++)pixels.fill(gray[r.page][(t+Math.floor(j/w))*W+l+j%w],j*4,j*4+3);
  const {mask,skeleton}=G.analyse(pixels,w,h,points,140);
  if(!i){
    const k=skeleton.findIndex((x,j)=>x&&!skeleton[j+1]&&mask[j+1]);
    if(k<0)throw Error('no neighbour');
    skeleton[k]=0;skeleton[k+1]=1;
  }
  shapes[i]=[w,h,pack(mask),pack(skeleton),'',points,[]];
});
fs.writeFileSync('examples/atlas.json',JSON.stringify(atlas));
fs.writeFileSync('examples/shape0.json',JSON.stringify(shapes));
