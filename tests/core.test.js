'use strict';
(function(){
const node=typeof module!=='undefined' && module.exports;
const G=node?require('../src/core.js'):window.Glyph;
const out=[];let fail=0;
function test(label,fn){try{fn();out.push('PASS  '+label);}catch(e){out.push('FAIL  '+label+'  '+e.message);fail++;}}
function eq(actual,expected){if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error(JSON.stringify(actual)+' != '+JSON.stringify(expected));}
function throws(fn){let ok=false;try{fn();}catch{ok=true;}eq(ok,true);}
const img=new Map([['A.png',{w:10,h:10,sha:'x'}]]),f={name:'t.json',sha:'aa'};
const shape=(id,k='U+182A')=>({id,type:'polygonlabels',original_width:10,original_height:10,value:{polygonlabels:[k],points:[[0,0],[100,0],[90,90],[0,100]]}});
const edge=(a,b)=>({type:'relation',from_id:a,to_id:b,direction:'right'});
const data=result=>[{id:1,data:{image:'path/A.png'},annotations:[{id:2,result}]}];
const parse=rs=>G.labelStudio(data(rs),f,img);
const full=[shape('x'),shape('c','Counter'),shape('w','整词-Word'),shape('l','Column'),edge('x','w'),edge('c','x'),edge('w','l')];
const row=parse(full).rows[0];
test('四种检索入口返回同一部件',()=>eq(['U+182A','182a','ᠪ','b'].map(v=>G.filter([row],v).length),[1,1,1,1]));
test('编码前后空格与大小写',()=>eq(G.code(' u+182a '),'U+182A'));
test('别名不作为原始类别',()=>eq(G.category('b')[0],'Other'));
test('多码点序列不截断',()=>eq(G.code('ᠪ\u180b'),''));
test('编码精确匹配',()=>eq(G.filter([row],'U+1820').length,0));
test('页码过滤',()=>eq(G.filter([row],'b','other').length,0));
test('按父词查找',()=>eq(G.filter([row],'id:w').length,1));
test('原指针含任务与标注索引',()=>eq(row.locator,'/0/annotations/0/result/0'));
test('显式关系逐级解析',()=>eq([row.parent.id,row.parent.parent.id,row.holes[0].id],['w','l','c']));
test('未登记关系保持空值',()=>eq(G.trace(parse([shape('x')]).rows[0]).word,null));
test('跨级关系不作为父词',()=>eq(parse([shape('x'),shape('l','Column'),edge('x','l')]).warnings.length,1));
test('悬空关系有提示',()=>eq(parse([shape('x'),edge('x','missing')]).warnings.length,1));
test('多父词标为未决',()=>eq(G.trace(parse([...full,shape('w2','Word'),edge('x','w2')]).rows[0]).word,null));
test('重复区域隔离',()=>eq(parse([shape('x'),shape('x')]).rows.length,0));
test('字腔误带编码不进入部件',()=>{const d=parse([shape('x'),shape('x','字腔-Counter')]);eq([d.counts.Counter,d.rows.length,d.warnings.length],[1,0,1]);});
test('跨标注同 ID 不合并',()=>{const d=data(full);d[0].annotations.push({id:3,result:[shape('x')]});const a=G.labelStudio(d,f,img).rows;eq(a.length,2);eq(a[0].key===a[1].key,false);});
test('跳过取消的标注',()=>{const d=data(full);d[0].annotations[0].was_cancelled=true;eq(G.labelStudio(d,f).rows.length,0);});
test('源对象保持原样',()=>{const a=JSON.stringify(full);parse(full);eq(JSON.stringify(full),a);});
test('无图只准追溯',()=>eq(G.labelStudio(data(full),f).rows[0].status,'缺少同名图像'));
test('尺寸不符停止分析',()=>eq(G.labelStudio(data(full),f,new Map([['A.png',{w:11,h:10}]])).rows[0].status,'图像尺寸不符'));
test('越界多边形被拒绝',()=>eq(G.polygon([[0,0],[1,0],[1,1.1]]),null));
test('旋转图像不悄悄校正',()=>eq(parse([{...shape('x'),image_rotation:90}]).rows.length,0));
test('拒绝不明 JSON',()=>throws(()=>G.labelStudio({},f)));
test('YOLO 一基行号保留空行',()=>{const a=G.yolo('\n0 0 0 1 0 1 1','U+182A',f,f).rows[0];eq([a.locator,a.id],['L2','YOLO-L0002']);});
test('YOLO 旧标点写法',()=>eq(G.category('U=1804(冒号)'),['Grapheme','U+1804']));
test('YOLO 未知类别报错记录',()=>eq(G.yolo('9 0 0 1 0 1 1','U+182A',f,f).warnings.length,1));
test('YOLO 非法坐标被拒绝',()=>eq(G.yolo('0 0 0 1 0 1 -1','U+182A',f,f).rows.length,0));
const rect=[[0,0],[3,0],[3,3],[0,3]];
test('像素中心奇偶填充',()=>eq(Array.from(G.inside(rect,4,3)),[1,1,1,0,1,1,1,0,1,1,1,0]));
test('阈值等号与边界',()=>{const p=new Uint8Array(36).fill(141);p[0]=p[1]=p[2]=140;eq(G.analyse(p,3,3,rect,140).ink,1);});
test('骨架不修改输入',()=>{let m=new Uint8Array(9).fill(1);G.thin(m,3,3);eq(m.reduce((a,b)=>a+b),9);});
test('孤点没有端点',()=>eq(G.metrics(G.thin([1],1,1),1,1),{count:1,ends:0,branches:0}));
test('横线保留两个端点',()=>eq(G.metrics(G.thin([1,1,1],3,1),3,1),{count:3,ends:2,branches:0}));
test('空掩膜无像素',()=>eq(G.metrics(G.thin([0,0],2,1),2,1).count,0));
test('拒绝错误的掩膜尺寸',()=>throws(()=>G.thin([1],2,2)));
test('3 × 3 实心块细化为中心像素',()=>eq(Array.from(G.thin(new Uint8Array(9).fill(1),3,3)),[0,0,0,0,1,0,0,0,0]));
test('2 × 2 小块消失作为已知边界行为',()=>eq(Array.from(G.thin([1,1,1,1],2,2)),[0,0,0,0]));
const A=node?require('../src/archive.js'):window.MGWArchive;
test('档案按高位优先解码',()=>eq([...A.unpack('oA==',4)],[1,0,1,0]));
test('截短位图被拒绝',()=>throws(()=>A.unpack('oA==',9)));
const old={w:2,h:1,mask:'wA==',sk:'gA==',outline:[[0,0]],meta:{}};
test('骨架等量异位可检出',()=>eq(A.compare(old,{w:2,h:1},[[0,0]],{mask:[1,1],skeleton:[0,1]}).report.skeleton_xor,2));
test('顶点不符禁止对齐',()=>eq(!!A.compare(old,{w:2,h:1},[[1,0]],{}).problem,true));
const summary=(out.length-fail)+' / '+out.length+' 通过，'+fail+' 项失败';
if(node){console.log(out.join('\n')+'\n'+summary);process.exitCode=fail?1:0;}
else {document.getElementById('summary').textContent=summary;document.getElementById('log').textContent=out.join('\n');}
})();
