const shots=[{"name":"s0_15main","cam":"main","topic":0,"bits":15,"width":2380,"height":1060,"aa":4,"ao":7},{"name":"s0_15doll","cam":"doll","topic":0,"bits":15,"width":2380,"height":900,"aa":4,"ao":7},{"name":"s0_0main","cam":"main","topic":0,"bits":0,"width":2380,"height":1060,"aa":4,"ao":7},{"name":"s0_0doll","cam":"doll","topic":0,"bits":0,"width":2380,"height":900,"aa":4,"ao":7},{"name":"s1_1doll","cam":"doll","topic":1,"bits":1,"width":2380,"height":900,"aa":4,"ao":7},{"name":"s1_0doll","cam":"doll","topic":1,"bits":0,"width":2380,"height":900,"aa":4,"ao":7},{"name":"s2_2doll","cam":"doll","topic":2,"bits":2,"width":2380,"height":900,"aa":4,"ao":7},{"name":"s3_4doll","cam":"doll","topic":3,"bits":4,"width":2380,"height":900,"aa":4,"ao":7},{"name":"s0dry","cam":"main","dry":true,"topic":0,"bits":0,"width":2380,"height":1060,"aa":4,"ao":8},{"name":"s0split","cam":"split","dry":true,"topic":0,"bits":0,"width":2100,"height":1070,"aa":4,"ao":6}],pics={"s0_15main":"media/s0_15main.jpg","s0_15doll":"media/s0_15doll.jpg","s0_0main":"media/s0_0main.jpg","s0_0doll":"media/s0_0doll.jpg","s1_1doll":"media/s1_1doll.jpg","s1_0doll":"media/s1_0doll.jpg","s2_2doll":"media/s2_2doll.jpg","s3_4doll":"media/s3_4doll.jpg","s0dry":"media/s0dry.jpg","s0split":"media/s0split.jpg"};
// Shared observation controls. The renderer owns all physical state, a view
// selection is intentionally never fed back to its model or event timeline.
const FireLens=(()=>{
 const choices=[['viewSmoke','smoke'],['viewFlow','convection'],['viewHeat','heat']];
 const stops=[[20,20,35,99],[50,17,100,230],[100,0,204,214],[150,88,219,100],[200,255,225,41],[300,255,149,10],[400,255,74,17],[600,222,9,42],[800,121,3,44]];
 const ramp=Array.from({length:801},(_,k)=>{
   let i=1;while(i<stops.length-1&&stops[i][0]<k)i++;
   const a=stops[i-1],b=stops[i],f=Math.max(0,Math.min(1,(k-a[0])/(b[0]-a[0])));
   return [1,2,3].map(n=>Math.round(a[n]+(b[n]-a[n])*f))
 });
 const color=x=>'rgb('+ramp[Math.min(800,Math.max(0,Math.round(x)))].join(',')+')';
 const relative=f=>color(20+740*Math.pow(Math.max(0,Math.min(1,f)),1.8));
 const current=()=>typeof location==='object'?new URLSearchParams(location.search).get('view'):null;
 const valid=v=>choices.some(a=>a[1]===v);
 function init(lookup,on,change){
   for(let [id,v] of choices)on(id,()=>change(v));
   return mode=>{for(const [id,v] of choices)lookup(id).setAttribute('aria-pressed',String(v===mode))}
 }
 function route(url,view,defaultPage=false){
   if(defaultPage||view==='smoke')url.searchParams.delete('view');
   else url.searchParams.set('view',view)
 }
 // Flow direction follows the polyline in world projection. The solid halo
 // keeps a single moving dash track visible on dark and light cutaways.
 function arrow(g,pts,t,size=12,col='#c73a0a'){
   if(pts.length<2)return;
   const [x,y]=pts.at(-1),[u,v]=pts.at(-2),ang=Math.atan2(y-v,x-u);
   if(Math.hypot(x-u,y-v)<.15*size)return;
   g.save();g.lineJoin='round';g.lineCap='round';
   for(let i=0;i<2;i++){
    g.strokeStyle=i?col:'rgba(255,255,255,.97)';g.lineWidth=size*(i?.205:.418);
    g.setLineDash([.55*size,.4*size]);g.lineDashOffset=-t*1.8*size;
    g.beginPath();pts.forEach(([a,b],j)=>g[j?'lineTo':'moveTo'](a,b));g.stroke();g.setLineDash([]);
    g.beginPath();g.moveTo(x-.64*size*Math.cos(ang-.55),y-.64*size*Math.sin(ang-.55));g.lineTo(x,y);
    g.lineTo(x-.64*size*Math.cos(ang+.55),y-.64*size*Math.sin(ang+.55));g.stroke()
   }
   g.restore()
 }
 function spot(g,x,y,w,h,amount){
   if(amount<.005||w<.1||h<.1)return;
   g.save();g.translate(x,y);g.scale(w,h);
   const d=g.createRadialGradient(0,0,0,0,0,1);
   for(let z of [0,.28,.48,.68,.84,.94,1]){
     const tone=relative(amount*(1-.86*z*z));
     d.addColorStop(z,tone.replace('rgb(','rgba(').replace(')',','+Math.min(1,(1-z)*3)+')'))
   }
   g.globalAlpha*=Math.min(.95,.3+2*amount);g.fillStyle=d;g.beginPath();g.arc(0,0,1,0,2*Math.PI);g.fill();g.restore()
 }
 // Adjacent burning surfaces share one smooth colour field. Accumulate
 // the spatial envelope before colour mapping, so overlapping brush edges
 // never cool an already-hot region.
 const fields=new Map();
 function field(width,height){
  const w=Math.ceil(width/3),h=Math.ceil(height/3);
  let a=fields.get(w);
  if(!a){
   const cv=document.createElement('canvas');cv.width=w;cv.height=h;
   const ctx=cv.getContext('2d');a={cv,ctx,pixels:ctx.createImageData(w,h),values:new Float32Array(w*h)};
   fields.set(w,a)
  }
  const {cv,ctx,pixels,values}=a;values.fill(0);
  function add(x,y,r,s,q){
   x/=3;y/=3;r/=3;s/=3;
   if(r<=0||s<=0)return;
   const l=Math.max(0,Math.floor(x-r)),rr=Math.min(w,Math.ceil(x+r));
   for(let j=Math.max(0,Math.floor(y-s));j<Math.min(h,y+s);j++){
    const k=j*w,up=1-((j-y)/s)**2;
    for(let i=l;i<rr;i++){
     const d=up-((i-x)/r)**2;
     if(d>0)values[k+i]+=q*d*d
    }
   }
  }
  function draw(g){
   const b=pixels.data;
   for(let j=0,k=0;j<values.length;j++,k+=4){
    const a=1-Math.exp(-values[j]*.68);
    const color=ramp[20+Math.round(740*a**1.84)];
    b[k]=color[0];b[k+1]=color[1];b[k+2]=color[2];b[k+3]=Math.min(205,a*580)
   }
   ctx.putImageData(pixels,0,0);g.drawImage(cv,0,0,width,height)
  }
  return {add,draw}
 }
 return {choices,ramp,color,relative,current,valid,init,route,arrow,spot,field}
})();

// The same company mark is composited into the pixels of each finished view.
// Build a high resolution grayscale stencil once, independent of CSS, zoom and DPR.
const lessonMark=(()=>{
 let stencil,source;
 function shape(img){
  if(!img?.naturalWidth||!img?.naturalHeight)return null;
  if(stencil&&source===img)return stencil;
  const mask=document.createElement('canvas');
  mask.width=394;mask.height=200;
  const g=mask.getContext('2d');
  // Registered 605 × 398 transparent artwork. Omit only its transparent margin.
  g.drawImage(img,95,120,394,200,0,0,394,200);
  g.globalCompositeOperation='source-in';
  g.fillStyle='white';g.fillRect(0,0,394,200);
  source=img;stencil=mask;return mask
 }
 function place(canvas,image,location={}){
  const W=canvas.width,H=canvas.height;
  if(W<4||H<4)return;
  const {x=.5,y=.764,w=1,h=1,scale=1}=location;
  const g=canvas.getContext('2d'),logo=shape(image);
  const width=Math.min(W*w*.206,H*h*.325)*scale,height=width*200/394;
  const left=W*x-width*.5,top=H*y-height*.5;
  g.save();g.setTransform(1,0,0,1,0,0);
  g.globalCompositeOperation='source-over';
  g.imageSmoothingEnabled=true;
  if(logo){
    // A small highlight and low-opacity difference keep the imprint legible on
    // white line drawings, dark smoke and the moving, high-contrast fire.
    const step=width*.008;
    g.globalAlpha=.19;g.drawImage(logo,left+step,top+step,width,height);
    g.globalCompositeOperation='difference';g.globalAlpha=.16;
    g.drawImage(logo,left,top,width,height)
  }else{
    // Protect the first paint and the text-only fallback when an image is unavailable.
    g.textAlign='center';g.textBaseline='middle';g.font='700 '+height*.73+'px "PingFang TC","Microsoft JhengHei",sans-serif';
    g.globalAlpha=.16;g.fillStyle='#284658';g.fillText('正安',W*x,H*y,width)
  }
  g.restore()
 }
 return place
})();

'use strict';
// Local teaching cutaways. Lengths in metres. Bits identify the open paths, not fire-resistance ratings.
const chapters=[
 ['special','特別安全梯','兩道門，分別保護排煙室和梯間','教室內堆物','排煙室內靠梯間','梯間平台','教室側防火門','梯間側防火門','special',8],
 ['outside','戶外安全梯','鄰戶外窗緊鄰平台，梯門關著仍可能受到火煙威脅','鄰戶客廳窗邊','梯門內側','戶外平台','入口防火門','鄰戶外窗','outdoor',9],
 ['inside','室內安全梯','入口防火門隔開教室與梯間','教室內堆物','門前','梯間平台','入口防火門','','safe',7],
 ['ordinary','一般樓梯','樓梯上下相通，煙可以先到樓上','下層走廊','樓梯下方','上層走廊','下層梯口','上層梯口','shaft',0],
 ['area','面積區劃','牆上的門若敞開，兩個區域就相通','教學區','區劃門前','閱覽區','區劃門','','area',1],
 ['low','分間牆','天花板上方的空隙也能傳煙','教學區','牆邊','閱覽區','牆頂空隙','','partition',3],
 ['vent','風管貫穿','門已關妥，煙仍可能經由風管繞行','教學區','回風口下','閱覽區','風管通道','區劃門','duct',5],
 ['pipe','管道間','煙從管線周圍的孔隙進入，沿管道間向上竄','下層設備間','下層管道間','上層設備間','穿牆孔隙','上層維修門','pipe',4],
 ['lift','電梯井','煙先到井內，能否進入樓層取決於開口','下層梯廳','下層井內','上層梯廳','下層井道開口','上層井道開口','lift',6],
 ['window','外牆與陽臺','煙可由外窗上竄，也可沿樓板邊縫繞行','窗邊辦公桌','陽臺側','上層教室','上下層外窗','外牆層間縫','edge',10],
 null, // Retired local cutaway. Preserve IDs used in saved settings.
 ['sofa','家具火災與閃燃','起初都有煙，兩間房卻相隔約 15 分鐘才閃燃','沙發坐墊','沙發轉角','茶几旁','','','time',15],
 ['bed','未到頂隔間實驗','煙越過牆頂，鄰房也會受到影響','左床','隔間旁','右床','牆頂空隙','','partition',3],
 ['floors','樓梯煙流實驗','六樓走廊測點比五樓更早見煙','四樓起火室','四樓梯口','五樓走廊','四樓梯口','','shaft',14],
 ['lining','牆面裝修與閃燃','同一火源，對照兩種牆面與天花板組合','牆角','房間中央','另一側牆角','','','time',15]
];
const evidence=[],isTrial=()=>false;
const numPaths=i=>chapters[i][7]?3:chapters[i][6]?1:0;
function normalMask(i){return [3,2,1,3,1,1,1,3,3,1,1,0,1,1,0][i]}
function refMask(i,mask){if(i===0)return mask===3?1:3;if(i===1)return mask^2;return mask?0:normalMask(i)}
function newTheme(i=0,free=false){
 let id=chapters[i][0],real=false,proof=(i===11||i===14)?'a':i===12?'b':'c';
 return {variant:'school',cam:'studio',lesson:chapters[i][9],unit:i,f:0,src:'lab',point:0,line:true,exact:null,mask:normalMask(i),real,proof,defects:{},time:real?[360,390,378,169][i-11]:[25,51,19,29,21,20,24,24,24,21,20,20,20,28,20][i],labels:true,smoke:true,heat:true,vh:.5,vv:1.5,rate:real?12:1,bits:0,dry:false,topic:0,scope:'all',targetFloor:15,secondary:null}
}
function windowIsOpen(o,upper){return upper&&typeof o.upperWindow==='boolean'?o.upperWindow:!!(o.mask&1)}
function levelPassage(o,i){return i?!!((o.extraLandings??7)&(1<<(i-1))):!!(o.mask&1)}
function opposite(o){return {...o,upperWindow:undefined,extraLandings:undefined,mask:o.real?o.mask:refMask(o.unit,o.mask),proof:o.proof==='a'?'d':'a'}}
function condition(o){
 const i=o.unit,mask=o.mask;
 if(i===14)return o.proof==='a'?'木質牆面＋PVC 天花板':'石膏板牆面＋石膏板天花板';
 if(o.real)return i===11?(o.proof==='a'?'試驗 3　無阻隔布':'試驗 2　有阻隔布'):i===12?'建研所　鄰房觀測':'日本實驗　走廊測點';
 if(i===0)return ['兩道門關妥','只開教室側','只開梯間側','兩道門敞開'][mask];
 if(i===1)return ['入口與鄰窗分隔','只有入口開','入口關、鄰窗開','入口與鄰窗都開'][mask];
 if(i===11)return '自由選點';
 if(i===7)return [(mask&1)?'牆孔通':'牆孔封',(o.pipeFloor===false)?'樓板封':'樓板通',(mask&2)?'門開':'門關'].join('、');
 if(i===9)return ['下窗'+(windowIsOpen(o,false)?'開':'關'),'上窗'+(windowIsOpen(o,true)?'開':'關'),'邊縫'+(mask&2?'連通':'封閉')].join('、');
 if(i===13)return [0,1,2,3].filter(j=>levelPassage(o,j)).map(j=>(4+j)+'F').join('、').concat(' 梯口開啟').replace(/^ 梯口開啟$/,'四處梯口分隔');
 if(!mask)return '分隔完整';
 return [1,2].filter(b=>mask&b).map(b=>chapters[i][5+b]).join('、')+'連通'
}
const records=()=>[],marks=[];
const stamped=n=>String(n);
const indexEvidence=()=>0;
// Each zone is a real 3-D teaching space with a name, picking plane and local ceiling.
function plan(o){
 const id=chapters[o.unit][0],zones=[],E=[],anchors=[],paths=[],nodes=[],k=o.mask;
 let H=3.6,Y=2.16;
 function area(label,l,r,z=0,h=H,d=Y,fuels=false){
 let a={l,r,z,h,d,label,fuels,id:zones.length};zones.push(a);return a}
 function pt(z,x,y,h=0){return {z:z.id,p:[x,y,z.z+h]}}
 function join(a,b,enabled,tag,route,kind='h'){
 paths.push({a:a.id,b:b.id,enabled:!!enabled,tag,route,kind})}
 let A,B,C,V,spots,view,labels=[],ratio,roofs=[];
 const high=(x,y=-.78,z=2.82)=>[x,y,z];
 if(id==='outside'){
 // The stair door is around the corner, on the rear wall of the landing.
 // Interior smoke has to pass through the landing to reach the other unit.
 A=area('鄰戶客廳',-5.7,0,0,H,Y,true);
 C=area('戶外平台',0,8.26,0,5.5);
 B=area('梯門內側',.1,2.73,0,H,.85);B.cy=2.43;C.frontLimit=1.58;
 join(B,C,k&1,'入口防火門',[high(1.35,1.78,2.06),high(1.35,1.27,2.06)]);
 join(A,C,k&2,'鄰戶外窗',[high(-.16,-.67,2.31),high(.22,-.67,2.31)],'jet');
 spots=[pt(A,-1.39,-.67),pt(B,1.35,2.04),pt(C,1.93,-1.31)];
 view=[31,16,1.28,0,2.04,15.87];ratio=.51;
 labels=[[['鄰戶客廳',[-4.11,1.48,2.24]],['入口防火門',[1.35,1.45,2.23]],['戶外安全梯',[6.61,.48,2.56]]],
         [['鄰戶外窗',[.13,-.76,1.76]],['戶外平台',[1.82,-1.69,.06]]]];
 }else if(['special','inside','ordinary'].includes(id)){
 let sp=id==='special',gen=id==='ordinary',s=sp?2.08:0,L=sp?-8.36:-6.89,R=s+5.91;
 A=area(gen?'下層走廊':'教室',L,sp?-1.86:0,0,H,Y,true);
 if(sp)B=area('排煙室',-1.86,s);
 C=area(gen?'樓梯間':sp?'特別安全梯':'室內安全梯',s,R,0,gen?3.6:5.5);
 if(gen){V=area('上層走廊',L,0,H);let loft=area('上層樓梯間',0,5.91,H);join(C,loft,true,'上升',[high(1.51,-.74,2.86),high(1.51,-.74,6.41)],'v');join(loft,V,k&2,'上層梯口',[high(.18,-.74,5.65),high(-.2,-.74,5.65)])}
 let door=(a,b,x,t,tag,y=-1.033)=>join(a,b,t,tag,[high(x-.22,y,2.03),high(x+.22,y,2.03)]);
 door(A,sp?B:C,A.r,k&1,sp?'教室側防火門':'梯口',-1.06);
 if(sp)door(B,C,s,k&2,'梯間側防火門',-1.06);
 spots=[pt(A,L+2.04,.38),sp?pt(B,1.02,-.81):gen?pt(C,1.33,-1.12):pt(A,-1.26,-1.19),pt(gen?V:C,gen?-3.39:s+1.02,gen?.32:-.74)];
 view=sp?[27,17,-.188,0,2.08,17.32]:gen?[19,10,-.51,0,3.59,14.53]:[29,18,-.5,0,2.11,14.48];
 ratio=sp?.427:gen?.666:.485;
 labels=sp?[[['教室',[-5.51,1.33,2.55]],['排煙室',[.09,1.57,2.39]],['特別安全梯',[6.38,.53,3.21]]],[['教室側防火門',[-1.9,-1.67,1.56]],['梯間側防火門',[2,-1.62,1.53]]]]:
 gen?[[['上層走廊',[-4.16,.6,5]],['樓梯間',[4,.23,5.26]]],[['下層梯口',[0,-1.78,1.26]]]]:
 [[['教室',[-4.26,1.18,2.27]],['室內安全梯',[4.45,0,2.34]]],[['梯間防火門',[0,-1.748,1.414]]]];
 }else if(['pipe','lift','window','floors'].includes(id)){
 let all=id==='floors',n=all?4:2,left=all?-10.76:-7.8,right=all?5.88:id==='pipe'?2.87:3.753;
 let label=id==='pipe'?'管道間':id==='lift'?'電梯井':all?'一般樓梯':'陽臺外側';
 for(let i=0;i<n;i++){let z=i*H,a=area(all?(i+4)+'F 走廊':(i?'上層':'下層')+(id==='lift'?'梯廳':id==='pipe'?'設備間':'教室'),left,0,z,H,Y,true);
 let b=area((all?(i+4)+'F ':'')+label,0,right,z,H);
 if(i===0){A=a;B=b}else if(i===1)C=a;
 if(i>0){let x=all?2.83:1.33;join(zones[i*2-1],b,id!=='pipe'||o.pipeFloor!==false,id==='pipe'?'樓板孔隙':'向上',id==='pipe'?[high(1.19,-.67,z-.14),high(1.26,-.69,z+.13)]:[high(x,-1,z-.86),high(x,-1,z+2.74)],'v')}
 let yy=id==='window'?.38:-.87;
 if(id==='pipe'&&!i)join(a,b,k&1,'穿牆孔隙',[high(-.18,-1.03,2.61),high(.22,-1.03,2.61)],'sleeve');
 else if(id==='pipe'){
  const hatch=typeof serviceHatch==='undefined'?require('./model').serviceHatch:serviceHatch;
  const y=-1.12,jet=z+hatch.head-.11;
  join(a,b,k&2,'上層維修門',[high(-.18,y,jet),high(.19,y,jet)]);
  Object.assign(paths.at(-1),hatch)
 }
 else join(a,b,id==='window'?windowIsOpen(o,i):all?levelPassage(o,i):i?k&2:k&1,id==='window'?'外窗':i?'上層開口':'下層開口',[high(-.18,yy,2.07+z),high(.19,yy,2.07+z)],id==='window'?'jet':'h')
 }
 if(id==='window')join(A,C,k&2,'樓板邊縫',[high(-.34,-1.84,2.93),high(-.34,-1.84,4.07)],'v');
 spots=[pt(A,left+2.55,.3),pt(B,id==='window'?1.03:1.35,-.64),pt(C,-3.57,.29)];
 if(id==='window')spots[0]=pt(A,-1.4,.45);
 if(all)spots[1]=pt(A,-1.16,-1.09);
 view=all?[15,7,-2.52,0,7.36,18.55]:[25,12,-2.04,0,3.48,13.37];
 ratio=all?.892:.69;
 labels=[[[C.label,[-4,1,all?12.7:5.4]],[label,[1.233,.07,5.514]]],[[A.label,[-5.24,.15,.3]],[id==='window'?'防火窗':id==='pipe'?'管線貫穿處':id==='lift'?'井道出入口':'四樓梯口',[0,-1.62,1.4]]]];
 if(id==='pipe'){
  const hatch=paths.at(-1),center=[.11,hatch.route[0][1],H+(hatch.head+hatch.sill)/2];
  labels=[[['上層設備間',[-4.4,1.1,5.65]],['上層維修門',center],['管道間',[1.7,-.41,6.08]]],[['下層設備間',[-4.65,1,.36]],['穿牆孔隙',[.036,-1.02,2.62]],['樓板貫穿處',[1.41,-.79,3.53]]]]
 }
 if(all)labels=[[['走廊測點',[-6,.011,12.21]],['樓梯間',[3.53,0,13.49]]],[]];
 }else if(id==='lining'){
 A=area('試驗室',-2.45,2.45,0,2.9,1.79,true);spots=[pt(A,-2.04,.98),pt(A,.01,-.81),pt(A,2.02,1.1)];
 view=[20,18,0,0,1.36,6.57];ratio=.749;labels=[[],[]]
 }else if(id==='sofa'){
 A=area('試驗居室',-1.85,1.85,0,2.4,1.85,true);
 spots=[pt(A,-.79,.893,.43),pt(A,.641,1.29,.43),pt(A,.17,-.31,.35)];
 view=[24,18,0,0,1.202,5.32];ratio=.732;
 labels=[[],[]]
 }else{
 let bed=id==='bed',low=id==='low'||bed,vent=id==='vent';
 A=area(bed?'起火居室':'教學區',-6.553,0,0,H,Y,true);B=area(bed?'鄰房':'閱覽區',0,6.553,0,H,Y,true);
 spots=[pt(A,bed?-4.03:-4.685,bed?.6:.36,bed?.57:0),pt(A,-.98,-.439),pt(B,bed?2.6:4.43,.556,bed?.57:0)];
 if(!low)join(A,B,vent?k&2:k&1,'區劃門',[high(-.17,-1,2.06),high(.17,-1,2.06)]);
 if(vent)join(A,B,k&1,'風管',[high(-3.72,.59,2.68),high(-3.72,.59,3.066),high(3.67,.59,3.066),high(3.67,.59,2.68)],'duct');
 if(low)join(A,B,k&1,'牆頂',[high(-.35,.2,3.08),high(.35,.2,3.08)],'gap');
 view=[29,16,0,0,1.68,14.63];ratio=.416;
 labels=[[[A.label,[-4.35,1.58,2.05]],[low?'分間牆頂':vent?'防火閘門':'防火區劃牆',[0,vent?.42:-.07,low&&k&1?2.49:3.264]],[B.label,[4.499,1.44,2.23]]],[[low?'天花板':'區劃門',[low?-2.29:.03,low?-1.8:-1.54,low?2.536:1.584]]]];
 }
 return {zones,paths,spots,view,labels,ratio,id}
}

'use strict';

// Shared illustrative clear opening, in metres above the finished floor.
const serviceHatch={sill:.9,head:2.0,width:.9};
// Clear, permanently open ventilation cut in the outer stair wall.
const stairAirOpening={x:40.9,y:-3.27,width:1.25,sill:1.35,head:2.95};
// One independently switchable pile per landing. The section and 3D model
// share these dimensions, and the fire and picking use the same centre.
const stairFuels={open:'fuelOpen',safe:'fuelSafe',inner:'fuelInner',outdoor:'fuelOutdoor'};
const stairPiles={open:[-8,-3.35],safe:[-33,-3.35],inner:[23.4,-3.35],outdoor:[37.5,-3.35]};
const stairFlameZ=.83;
const cartonTape=0xf2dfbc;
// Left offset, base, width, depth, height and kraft colour.
const stairCartons=[
 [-.88,0,.91,.90,.76,0xbf8b54],
 [.05,0,.83,.81,.76,0xa77443],
 [-.49,.76,.95,.73,.66,0xd2a26b]
];

// Keys and centres are shared by the section, solid mesh, picking and transport.
// The only common corridor is in the service bay between x=-5 and x=5.72.
const floorDoors=[
 ['safe',-30,'read','safe'],['read',-22,'lab','read'],['open',-11,'lab','open'],
 ['lab',-5,'open','h0'],['pipe',-2,'h1','pipe'],
 ['zone',5.72,'h2','classroom'],['outer',15.9,'classroom','outer'],
 ['inner',20.4,'outer','inner'],['outdoor',34.8,'office','outdoor']
].map(([key,x,a,b])=>{
 const service=key==='pipe';
 return {key,x,a,b,y:service?-1.12:-3.27,w:service?serviceHatch.width:1.66,service,
  sill:service?serviceHatch.sill:0,head:service?serviceHatch.head:2.31}
});
const doorOpenColor=0xed791a,doorClosedColor=0x007d85;
const detailDuct={x:(.956+2.775)/2,y:.319/2,z:(2.621+3.676)/2};

function layerDefects(o,i){
 const g=o.defects||{},full=!o.scope||o.scope==='all'||i===o.f||o.scope==='pair'&&i===o.targetFloor;
 const base=full?g:{edge:!!g.edge};
 if(!o.gateRows)return base;
 // One 16-bit floor mask per manually controlled opening. The path solver and both views use this same source.
 const actual={...base};
 for(const k in o.gateRows)actual[k]=!!(o.gateRows[k]&(1<<i));
 return actual
}
// A bit per visible ship gate, four per deck plus the upper-deck hatch.
// Older saved examples use the four original groups until a part is touched.
function marineSet(o){
 const base=o.topic===1?0:8;
 return [1<<base,1<<12,(1<<9)|(1<<2),1<<3]
}
function marineMask(o){
 if(Number.isInteger(o.valves))return o.valves;
 return marineSet(o).reduce((m,a,i)=>m|((o.bits&1<<i)?a:0),0)
}
function saveMarine(o,val){
 o.valves=val&8191;o.bits=marineSet(o).reduce((m,k,i)=>m|((o.valves&k)?1<<i:0),0);
 if(o.valves===marineMask({...o,valves:undefined}))delete o.valves
}
function isFlooding(o){return o.wetSource??!o.dry}
function compartments(o){
 const level=o.topic===1?0:2,from=o.topic===3?1:0,src=level*10+from;
 const mask=marineMask(o),open=(i,k)=>!!(mask&1<<(i*4+k)),hatch=!!(mask&4096);
 const wet=new Set(),stairs=new Set(),q=isFlooding(o)?[src]:[],seen=new Set(q);
 const visit=v=>{if(!seen.has(v)){q.push(v);seen.add(v)}};
 for(let v of q){
  let i=Math.floor(v/10),r=v%10;
  if(r===2){stairs.add(i);if(i>0)visit(v-10)}else wet.add(v);
  if(r&&open(i,r-1))visit(v-1);
  if(r<4&&open(i,r))visit(v+1);
  if(v===20&&hatch)visit(10)
 }
 return {src,wet,stairs,open,hatch}
}
function create(o={}){
let {variant='ship',topic=0,bits=15,cam='main',dry=false}=o;
const school=variant==='school',detail=topic>=4,focus=!detail&&cam!=='main'&&cam!=='exterior',exploded=cam==='split',only=cam.startsWith('floor')?+cam.slice(-1):-1;let baseF=school?0:-1.55;
const spacing=exploded?2.37:0,H=3.54,T=.235,W=H*3-T,Y0=-3.11,B0=4.53,A=[-19.46,-10.62,-2.78,2.78,10.62,19.46],mag=.975;const FL=i=>i*(H+spacing);let current=-1,vmap=null;
// Water-tight subdivision. Units are illustrative. Bow +x, section removed on -y side.
const V=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], S=(a,m)=>[a[0]*m,a[1]*m,a[2]*m], D=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>S(a,1/(Math.hypot(...a)||1)),lerp=(a,b,t)=>V(S(a,1-t),S(b,t)),pi=Math.PI;
const mo=new Map(),puffs=[];
let seed=8617,rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296),P;
const navy=0x142e46,deep=0x103750,black=0x182e38,grey=0x5f7482,slate=0x334e5e,white=0xfffef9,ivory=0xebece8,cream=0xe9e0ce,light=0xc4d2d5,silver=0x91a8ae,teal=0x008c95,lagoon=0x28bec0,glass=0x255272,umber=0xca8b55,oak=0xc68e5e,red=0xc0331e,signal=0xfa4518,yellow=0xffb93b;
const {sin,cos,pow,sqrt,abs,round,max,min}=Math,pi2=pi*2;
const L=-10.75,R=9.15,X=-.8,Y=-2.55,B=3.98,Z=4.01,doorY=-2.08,doorW=2.03,doorH=2.79;
const names=new Map();
function seg(name,l=0,side=0,stage=0,kind=0){let k=[name,l,side,stage,kind,current].join('/');if(!mo.has(k))mo.set(k,{name,l,side,stage,kind,fl:current,v:[]});P=mo.get(k)}
// side=1 upper exterior cut, 2 cut-only, 3 hidden in deck view. stage bit mask 1 dry, 2 open, 4 preclosed.
function tri(a,b,c,col){if(vmap){a=vmap(a);b=vmap(b);c=vmap(c)}P.v.push(a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],col)}
function face(a,b,c,d,col){tri(a,b,c,col);tri(a,c,d,col)}
function cube(O,A,B,C,col){if(dot(cross(A,B),C)<0){O=V(O,C);C=S(C,-1)}
let p=V(O,A),q=V(p,B),r=V(O,B),o1=V(O,C),p1=V(p,C),q1=V(q,C),r1=V(r,C);
face(O,r,q,p,col);face(o1,p1,q1,r1,col);face(O,p,p1,o1,col);face(p,q,q1,p1,col);face(q,r,r1,q1,col);face(r,O,o1,r1,col)}
function b(x,y,z,u,v,w,c){if(w<.0001||u<.0001||v<.0001)return;cube([x,y,z],[u,0,0],[0,v,0],[0,0,w],c)}
function bar(A,B,w,d,c){let L=D(B,A),M=S(unit(cross(Math.abs(L[2])<.99*Math.hypot(...L)?[0,0,1]:[0,1,0],L)),w),N=S(unit(cross(L,M)),d);cube(D(A,S(V(M,N),.5)),M,N,L,c)}
function pipe(a,e,r,k,col,n=12){
let l=unit(D(e,a)),m=unit(cross(Math.abs(l[2])<.97?[0,0,1]:[0,1,0],l)),j=cross(l,m),pr,pl;
for(let i=0;i<=n;i++){let t=i*2*pi/n,u=V(S(m,Math.cos(t)),S(j,Math.sin(t))),v=V(a,S(u,r)),w=V(e,S(u,k));
if(i){if(r>0){tri(a,v,pr,col);tri(pr,v,w,col)}if(k>0){tri(e,pl,w,col);tri(pr,w,pl,col)}}pr=v;pl=w}}
function post(x,y,z,h,w,c){b(x-w/2,y-w/2,z,w,w,h,c)}
function beam(x1,y1,x2,y2,z,d,h,c){bar([x1,y1,z+h/2],[x2,y2,z+h/2],d,h,c)}

function rod(a,b,r,col,n=8){pipe(a,b,r,r,col,n)}
function vert(x,y,z,H,r,c,n=10){rod([x,y,z],[x,y,z+H],r,c,n)}
function oval(x,y,z,rx,ry,rz,c,n=12,d=7){
 let row=null;
 for(let j=0;j<=d;j++){
 let t=pi*(j/d-.5),p=Array.from({length:n},(_,k)=>[x+rx*cos(t)*cos(k*pi2/n),y+ry*cos(t)*sin(k*pi2/n),z+rz*sin(t)]);
 if(row)for(let k=0;k<n;k++)face(row[k],row[(k+1)%n],p[(k+1)%n],p[k],c);
 row=p;}}
function ring(ctr,r,th,cl,plane='xz',N=24){
 let pt=t=>V(ctr,plane==='xz'?[r*cos(t),0,r*sin(t)]:plane==='yz'?[0,r*cos(t),r*sin(t)]:[r*cos(t),r*sin(t),0]);for(let i=0;i<N;i++)rod(pt(pi2*i/N),pt(pi2*(i+1)/N),th,Array.isArray(cl)?cl[i%cl.length]:cl,7)}
function wheel(x,y,z,r,c,plane='yz'){
 let center=[x,y,z];ring(center,r,r*.096,c,plane,24);
 for(let i=0;i<3;i++){let v=sin(i*pi/3)*r,u=cos(i*pi/3)*r,d=plane==='yz'?[0,u,v]:[u,0,v];rod(V(center,d),D(center,d),r*.074,c)}
 let d=plane==='yz'?[.075,0,0]:[0,.075,0];rod(V(center,d),D(center,d),r*.22,black,14);
}
function handrail(a,q,n=10,h=.85,col=white){
 for(let i=0;i<=n;i++){let k=lerp(a,q,i/n);rod(k,V(k,[0,0,h]),.033,col,7)}
 for(let t of [h*.4,h*.7,h])rod(V(a,[0,0,t]),V(q,[0,0,t]),t===h?.042:.021,col,6);
}
function berth(x,y,z,w,depth,H,c,rr=.18){
 let f=rr;
 b(x+f,y,z,w-f*2,depth,H,c);b(x,y+f,z,f+.0001,depth-2*f,H,c);b(x+w-f-.0001,y+f,z,f+.0001,depth-2*f,H,c);
 for(let u of [x+f,x+w-f])for(let v of [y+f,y+depth-f])vert(u,v,z,H,f,c,16);
}
function hatch(x,y,z,w,h,c){
 b(x,y,z,w,.1,h,navy);b(x+.043,y-.03,z+.035,w-.086,.05,h-.088,c);
 b(x+.105,y-.065,z+h*.55,w-.21,.061,h*.34,deep);b(x+.14,y-.068,z+h*.55+.04,w-.28,.07,h*.34-.08,glass);
 b(x+w-.242,y-.128,z+h*.47,.145,.13,.056,light)}
function life(x,y,z,r=.35){
 let colors=[white,signal,signal,signal,signal,white];ring([x,y,z],r,.086,colors);ring([x,y+.012,z],r+.115,.013,0xffdb90,'xz');}
function bollard(x,y,z){
 b(x-.51,y-.21,z,1.02,.42,.074,slate);
 for(let u of [x-.28,x+.28]){vert(u,y,z+.05,.37,.123,black);vert(u,y,z+.375,.067,.174,black)}}


// Profile of the double bottom and flared topsides.
function profile(z){let a=max(0,min(1,(z+1.15)/1.2));return z<0?2.56+1.49*sqrt(max(0,1-(1-a)**2)):4.075+.18*z/4.3}
function cap(t,z){let aft=t<0||Object.is(t,-0),p=abs(t),q=(z+1.15)/5.48,mm=profile(z),ee=aft?4.8-(max(0,.54-q)**2)*6.4:4.79+3.55*q;return [(aft?L:R)+(aft?-1:1)*p*ee,(aft?mm*(1-.09*p**3-.13*p**14):mm*(1-p**1.92)**.88),z+max(0,(z-2.5)/1.8)*(aft?.105:.61)*p**2.65]}
function body(){
 let layers=[[-1.15,red],[-1.02,red],[-.85,red],[-.62,red],[-.34,red],[-.16,red],[.0,red],[.83,0xe14c32],[1.03,white],[1.105,navy],[1.91,0x004d6a],[2.08,teal],[2.14,navy],[3.75,deep],[4.06,white],[4.32,oak]];
 for(let aft of [true,false]){let a=aft?-1:1,n=aft?11:30;
 seg(aft?'艉部船殼':'艏部船殼');
 for(let i=0;i<n;i++){
 let t=i/n*a,u=(i+1)/n*a;
 function pt(T,z,s=1){let q=cap(T,z);q[1]*=s;return q}
 for(let j=1;j<layers.length;j++){let [z,c]=layers[j-1],w=layers[j][0];
 for(let s of [-1,1]){let geo=[pt(t,z,s),pt(u,z,s),pt(u,w,s),pt(t,w,s)];if(a*s===1)geo.reverse();face(...geo,c)}
 if(i===n-1&&aft)face(pt(u,z,1),pt(u,z,-1),pt(u,w,-1),pt(u,w,1),deep===c?navy:c)
 }
 for(let [v,col] of [[4.32,0xd6ab7b],[-1.15,0xa93926]]){
 let fs=[pt(t,v,-1),pt(u,v,-1),pt(u,v,1),pt(t,v,1)];if(a*v<0)fs.reverse();face(...fs,col)}
 for(let s of [-1,1]){
 let pa=pt(t,4.32,s*.976),pb=pt(u,4.32,s*.976);
 bar(pa,pb,.18,.11,navy);if(i%2===0||i===n-1)rod(pa,V(pa,[0,0,.89]),.034,white)
 for(let j of [.31,.61,.92])rod(V(pa,[0,0,j]),V(pb,[0,0,j]),j===.92?.041:.021,white,7);
 bar(pt(t,3.8,s*1.012),pt(u,3.8,s*1.012),.12,.11,black);
 }
 }
 let xx=aft?L:R;for(let s of [-1,1]){let d=(aft?-1:1);
 for(let f of [1.04,2.16,3.23,4.20]){
 let x=xx+d*f;if(aft&&f>4)continue;
 let t=f/(abs(cap(a,3.25)[0]-xx))*a, p=cap(t,3.25);p[1]*=s;
 let pa=cap(t-.00001,3.25),pb=cap(t+.00001,3.25);
 let d2=S(unit([-(pb[1]-pa[1]),s*(pb[0]-pa[0]),0]),1);
 let mapping=vmap;for(let z of [3.25,2.836,2.43]){vmap=([x,y,h])=>mapping([x,y,z+(h-3.25)*.505]);rod(D(p,S(d2,.071)),V(p,S(d2,.06)),.233,white,24);rod(p,V(p,S(d2,.073)),.166,black,22)}vmap=mapping
 }}}
 // Curved bottom and far-side shell, near shell toggled for the teaching cut.
 for(let j=1;j<layers.length;j++){
 let [z,c]=layers[j-1],v=layers[j][0];
 for(let s of [-1,1]){
 seg('船殼',0,s===-1&&v>0?1:0);
 const A=[L,s*profile(z),z],Q=[R,s*profile(z),z],C=[R,s*profile(v),v],D=[L,s*profile(v),v];
 face(...(s<0?[A,Q,C,D]:[A,D,C,Q]),c);
 }}
 seg('船底');b(L,-2.56,-1.18,R-L,5.12,.05,0x9c3b29);
 seg('剖切斷面',0,2);
 b(L,-4.085,-.115,R-L,4.085+Y,.115,0x9b3d2c);
 b(L,Y-.022,-.24,R-L,B-Y+.022,.24,slate);
 b(L,Y-.04,-.176,R-L,.088,.123,0x839696);
 b(L-0.016,Y-.035,-.047,R-L+.032,.101,.052,white);
 
 for(let q of []){seg('端部艙壁',1,q===L?0:4);b(q,Y,0,.12,B-Y+.05,Z,light)}
 for(let q of [L,R]){seg('船殼剖切邊',1,5);b(q-.03,-4.25,0,.066,-Y+4.32,Z,0x9bb1b8);b(q-.055,-4.28,-.12,.11,.108,Z+.28,navy)}
 seg('舷窗',0,1);
 for(let x=L+.55;x<R-.23;x+=1.18){
 let y=-4.216;let mapping=vmap;vmap=([x,y,h])=>mapping([x,y,3.25+(h-3.25)*.663]);rod([x,y+.1,3.25],[x,y-.051,3.25],.226,white,22);rod([x,y+.01,3.25],[x,y-.073,3.25],.16,black,22);vmap=mapping}
 for(let y of [-1.77,1.77]){
 seg('推進器與舵');let met=0xb68347;
 let hub=[-14.32,y,-.398];
 rod([-12.91,y,-.24],hub,.19,slate,13);rod([-14.59,y,-.398],hub,.206,met,14);
 for(let j=0;j<4;j++){let a=j*pi/2+.35;
 let off=(v,d,k)=>V(hub,[k,cos(a)*v-sin(a)*d,sin(a)*v+cos(a)*d]);
 for(let t=0;t<13;t++){let pr=q=>off(.527+.437*cos(q),.135+.214*sin(q)+.146*cos(q),.11*sin(q));tri(off(.47,.075,0),pr(t*pi2/13),pr((t+1)*pi2/13),0xc98835)}}
 b(-15.18,y-.094,-1.183,.385,.16,1.674,red)}
 seg('船艉欄杆',2);
 handrail([-15.56,-3.29,4.414],[-15.56,3.29,4.414],8,.92);
 for(let y of [-2.65,2.65]){bollard(-14.85,y,4.44);bollard(11.29,y,4.357)}
 // Bow windlass and anchors.
 seg('船錨與絞盤',2);
 b(12.33,-1.14,4.4,1.32,2.28,.248,grey);
 for(let y of [-.74,.74]){vert(13,y,4.6,.38,.38,black,20);vert(13,y,4.96,.085,.47,slate,24)}
 for(let s of [-1,1]){
 let u=.746,p=cap(u,3.43);p[1]*=s;
 let across=[.71,s*.706,0],along=[.706,-s*.71,0];p=V(p,S(across,.145));
 rod(D(p,S(across,.245)),p,.31,0x718190,26);rod(p,V(p,S(across,.027)),.244,navy,24);
 let crossbeam=m=>V(V(p,S(along,m)),[0,0,-.39]);let base=V(p,[0,0,-.89]);
 rod(p,base,.086,light);rod(crossbeam(-.31),crossbeam(.31),.069,light);
 for(let k of [-1,1]){let end=V(V(base,S(along,.422*k)),[0,0,.258]);rod(base,end,.075,0xb8c7ce);pipe(end,V(end,[0,0,.19]),.152,.007,0xb8c7ce,7)}}
}


function upper(){
 seg('主甲板',2);b(L,-4.26,4.01,R-L,8.52,.32,white);b(L,-4.1,4.30,R-L,8.2,.042,0xd6ad7e);
 for(let side of [-1,1]){
 b(L,side*4.257-.05,4.033,R-L,.10,.059,deep);
 handrail([L,side*4.144,4.315],[R,side*4.144,4.315],20,.898)
 for(let x of [-11.61,-7.16,2.43,8.92])life(x,side*4.233,4.885,.34);
 }
 // Public passenger cabin with dark glazing and bowed side panels
 seg('客艙與舷窗',2);
 berth(-9.48,-3.31,4.34,18.87,6.62,2.29,0xf9f9f4,.32);
 berth(-9.57,-3.38,6.624,19.02,6.76,.14,navy,.33);
 berth(-9.717,-3.48,6.76,19.35,6.96,.19,white,.42);
 for(let s of [-1,1]){
 let yt=s*3.31,y=yt-.043;
 b(-9.13,y,4.489,18.17,.086,.21,teal);
 b(-9.13,y,4.734,18.17,.087,.05,lagoon);
 let win=(x,wd)=>{b(x,y,5.244,wd,.088,1.062,navy);b(x+.062,y-.009,5.312,wd-.124,.106,.925,glass);
 let q=yt+s*.062;face([x+.08,q,5.52],[x+wd-.08,q,5.729],[x+wd-.08,q,6.213],[x+.08,q,6.213],0x386c83);
 b(x+.115,y-.023,6.09,wd-.23,.128,.026,0x67939e);
 b(x-.037,y-.04,5.178,wd+.074,.16,.056,0xe1e6e4)};
 for(let k=0;k<13;k++){let x=-9.137+1.405*k;if(k===3||k===10){
 b(x+.158,y-.044,4.354,1.02,.177,2.046,navy);b(x+.213,y-.06,4.402,.91,.213,1.959,ivory);b(x+.303,y-.091,5.19,.733,.256,.936,glass);
 b(x+.797,y-.151,5.067,.22,.35,.062,slate);
 b(x+.44,y-.133,6.426,.413,.292,.115,0x138d6e)
 }else win(x,1.15)}
 for(let v of [-11.85,10.6]){vert(v,s*2.12,4.36,.79,.16,white);vert(v,s*2.12,5.1,.091,.22,grey)}
 }
 for(let i=-2;i<=2;i++)for(let sign of [-1,1]){
 let u=sign===-1?-9.506:9.392,v=i*1.18;
 b(u-.03,v-.51,5.28,.1,1.02,1.022,navy);b(u-.044,v-.445,5.34,.127,.89,.894,glass);
 }
 // Exterior access from the aft deck.
 for(let s of [-1,1]){
 let y=s*2.135;
 for(let k=0;k<=12;k++)b(-13.426+k*.293,y-.64,4.416+k*.197,.327,1.28,.103,ivory);
 for(let i of [-1,1]){
 bar([-13.46,y+i*.618,4.4],[-9.64,y+i*.618,6.852],.085,.173,silver);
 handrail([-13.46,y+i*.618,4.47],[-9.64,y+i*.618,6.921],6,.79,white)}
 }
 seg('上層欄杆與救生艇',2);
 for(let s of [-1,1]){
 handrail([-9.45,3.32*s,6.965],[9.38,3.32*s,6.965],20,.785);
 for(let k of [-6.74,-2.04]){
 let y=2.57*s;
 for(let dx of [-1.26,1.26]){
 b(k+dx-.058,y-.596,6.94,.124,1.193,.28,grey);
 bar([k+dx,1.4*s,6.98],[k+dx,1.4*s,8.38],.139,.148,white);
 bar([k+dx,1.4*s,8.38],[k+dx,y,8.62],.132,.134,white);
 rod([k+dx,y,8.62],[k+dx,y,7.84],.026,grey)
 }
 oval(k,y,7.55,1.978,.729,.55,0xff6815,24,10);
 oval(k,y,7.542,2.006,.733,.119,white,24,5);
 berth(k-1.106,y-.456,7.84,2.215,.912,.398,0xf3671c,.18);
 for(let v of [-.66,0,.66])b(k+v-.236,y-.472,7.937,.472,.944,.24,navy);
 b(k-1.08,y-.404,8.217,2.154,.81,.075,0xffab49);
 }}
 handrail([9.39,-3.34,6.965],[9.39,3.34,6.965],7,.785);
 // Funnel. 
 seg('煙囪',2);
 let xc=-4.452;
 const chimney=(z0,z1,a1,a2,b1,b2,k,c)=>{
 let N=26;
 const pt=(i,z,rx,ry)=>[xc-(z-7)*.213+cos(i*pi2/N)*rx,sin(i*pi2/N)*ry,z];
 for(let i=0;i<N;i++){
 let a=pt(i,z0,a1,b1),b=pt(i+1,z0,a1,b1),d=pt(i,z1,a2,b2),e=pt(i+1,z1,a2,b2);face(a,b,e,d,c);if(k)tri([xc-(z1-7)*.213,0,z1],d,e,c);
 }};
 chimney(6.94,8.64,1.55,1.34,1.146,.916,0,teal);chimney(8.64,8.893,1.34,1.3,.916,.88,0,white);chimney(8.893,9.478,1.3,1.235,.88,.82,1,navy);
 for(let y of [-.33,.33]){vert(xc-.529,y,9.474,.153,.329,grey,20);vert(xc-.529,y,9.613,.043,.266,black,20)}
 // Raked pilot house and wraparound windows
 seg('駕駛台',2);
 berth(2.96,-2.86,6.951,5.572,5.72,.98,white,.237);
 berth(2.696,-3.022,7.864,6.025,6.044,.166,navy,.244);
 for(let i=0;i<6;i++){
 let a=-2.946+i*.982;
 face([8.604,a,8],[8.604,a+.982,8],[9.156,a+.982,9.157],[9.156,a,9.157],i%2?0x1d4458:0x224e65);
 bar([8.64,a,8],[9.18,a,9.18],.102,.103,white)}
 for(let s of [-1,1]){
 let y=s*2.949;
 for(let k=0;k<5;k++){let a=2.859+k*1.151;
 face([a,y,8],[a+1.151,y,8],[a+1.151+.11*(k+1),s*3.091,9.165],[a+.11*k,s*3.091,9.165],k%2?0x1d465e:0x24556a);
 bar([a,y,8],[a+.11*k,s*3.106,9.18],.085,.1,white)}
 bar([8.64,y,8],[9.18,s*3.108,9.18],.12,.124,white);
 b(3.074,s*2.875-.038,7.659,5.219,.076,.083,teal)
 }
 b(2.872,-2.956,7.999,.12,5.911,1.168,ivory);berth(2.58,-3.291,9.155,6.866,6.582,.211,white,.39);berth(2.697,-3.21,9.365,6.646,6.42,.067,teal,.29)
 for(let s of [-1,1]){vert(7.441,2.37*s,9.423,.214,.155,grey);oval(7.441,2.37*s,9.74,.273,.273,.246,s===1?0xcd381e:0x008977);vert(4.086,1.91*s,9.426,.29,.289,light);oval(4.086,1.91*s,9.92,.414,.414,.364,white)}
 seg('雷達與桅杆',2);
 pipe([5.67,0,9.391],[5.43,0,11.702],.21,.085,white,12);
 bar([4.371,0,9.441],[5.451,0,11.206],.1,.121,light);
 b(5.236,-1.48,10.124,.436,2.96,.103,white);
 b(4.284,-.248,10.677,2.279,.496,.122,grey);
 vert(5.313,0,10.797,.257,.221,ivory);b(3.90,-.17,11.018,2.84,.34,.164,ivory);
 for(let y of [-1.317,1.317])vert(5.435,y,10.223,1.36,.024,grey);
 vert(5.43,0,11.674,.864,.043,slate);vert(5.43,0,12.495,.147,.082,signal);
 for(let x of [-.64,.68]){vert(x,0,6.96,.468,.285,silver);oval(x,0,7.588,.451,.451,.45,white)}
 // bow flagpole and liferaft canisters
 for(let s of [-1,1]){for(let k=0;k<3;k++){let x=1.002+k*.58,y=s*2.265;b(x-.25,y-.534,6.945,.49,1.07,.204,slate);rod([x,y-.59,7.373],[x,y+.59,7.373],.257,ivory,16);for(let yy of [y-.333,y+.333])rod([x,yy,7.373],[x,yy+.053,7.373],.266,grey,16)}}
 vert(16.204,0,4.775,1.69,.041,white);
}



const align=(x=0,y=0,z=0,u=1,v=1,w=1)=>{vmap=([a,b,c])=>[x+u*a,y+v*b,z+w*c]};
function hull(){
 let mx=p=>(p<L?A[0]+(p-L)*1.264:p>R?A[5]+(p-R)*1.264:(p+.8)*19.46/9.95);
 vmap=([x,y,z])=>[mx(x),y*1.22,z>=Z?W+(z-Z)*1.045:z<=0?z*1.21:z*(W/Z)];
 body();upper();vmap=null;
}
const metal=0x8da5b1,board=0x235858,seat=0x087983,cocoa=0xb48353,wood=0xe3b780,tile=0xe4ede8,frost=0xd5e8e8,pane=0x98c7d7;
function engine(x){let y=1.39;seg('主機與儀表',1);
 b(x-1.24,y-.782,0,2.482,1.566,.238,slate);
 b(x-1.078,y-.701,.234,2.134,1.402,.164,0x486672);
 b(x-1.01,y-.633,.38,1.962,1.262,1.023,0x438681);
 for(let k=0;k<4;k++){
 let u=x-.733+.462*k;
 b(u-.188,y-.73,.641,.378,1.454,.88,0x579b96);b(u-.193,y-.65,1.50,.387,1.24,.174,0x97b4ad);
 b(u-.162,y-.565,1.662,.324,1.105,.063,0x526f77);
 rod([u,y-.76,1.16],[u,y-.812,1.16],.087,slate,10);
 rod([u,y-.819,.631],[u,y-.819,.921],.031,light);
 }
 rod([x-1.054,y-.849,1.032],[x+.931,y-.849,1.032],.068,0xe7ac48);
 rod([x+1.1,y-.504,.721],[x+1.1,y-.504,2.155],.104,silver);
 rod([x+1.1,y-.504,2.154],[x+1.1,B-.52,2.154],.109,silver);
 b(x-.765,y-.254,1.731,1.58,.615,.258,grey);
 b(x-.349,y-.899,1.361,.739,.175,.53,0x425460);
 for(let j=0;j<3;j++){let u=x-.201+j*.219;
 rod([u,y-.899,1.691],[u,y-.932,1.691],.082,white,12);b(u-.066,y-.939,1.458,.117,.035,.06,j?teal:red)}
 }
function panel(x){let y=3.179;
 b(x-.559,y-.329,.094,1.116,.658,2.123,grey);
 b(x-.501,y-.396,.231,1.003,.065,1.908,0xe1dfcf);
 for(let k=0;k<5;k++)b(x-.328,y-.414,.593+.081*k,.656,.064,.03,grey)
 for(let m=0;m<3;m++){b(x-.379+.284*m,y-.451,1.612,.172,.08,.176,navy);b(x-.348+.284*m,y-.478,1.651,.104,.051,.094,m===0?red:teal)}
 }
 
function crate(x,y,z,w=1.32){
 b(x-w/2,y-.59,z,w,1.18,1.04,0xc58e5b);
 for(let xx of [x-w/2+.037,x+w/2-.103])b(xx,y-.621,z,.081,1.245,1.071,wood);
 for(let h of [z+.024,z+.944])b(x-w/2,y-.64,h,w,.078,.082,wood);
 bar([x-w/2+.04,y-.637,z+.07],[x+w/2-.04,y-.637,z+.98],.08,.067,0xe4b879);
 b(x+.06,y-.692,z+.135,.314,.03,.21,ivory)
}
function desk(x,y,s=1,c=wood){
 b(x-s*.63,y-.37,.74,s*1.26,.75,.079,c);
 for(let xx of [x-.53*s,x+.53*s])for(let yy of [y-.29,y+.29])post(xx,yy,0,.74,.043,grey);
}
function chair(x,y,c=seat,w=.69,dir=1){
 b(x-w*.5,y-.326,.412,w,.642,.139,c);b(x-w*.5,y+.26*dir-.058,.50,w,.117,.663,c);
 for(let xx of [x-w*.385,x+w*.385])for(let yy of [y-.214,y+.214])post(xx,yy,0,.432,.047,slate);
}
function win(x,w,h=1.58,z=1.015,y=B0-.088){
 b(x,y,z,w,.102,h,slate);b(x+.065,y-.02,z+.065,w-.13,.049,h-.13,pane);
 for(let u=.88;u<w-.28;u+=.95)b(x+u,y-.054,z,.041,.09,h,white);
 b(x-.05,y-.119,z-.027,w+.1,.215,.069,ivory);
 for(let u=.24;u<w-.71;u+=1.9)bar([x+u,y-.03,z+.082],[x+u+.624,y-.03,z+h-.092],.033,.016,0xd2f3f8)
}
function holdProps(f,r){let x=A[r],u=A[r+1],mid=(x+u)*.5;
 seg('艙室裝備',1);
 if(f===0&&(r===0||r===3)){
 for(let j of [-1.94,1.41])engine(mid+j);
 for(let col of [0,1])rod([x+.33,B0-.31,2.48+.29*col],[u-.31,B0-.31,2.48+.29*col],.088,col?yellow:metal,10);
 for(let t=0;t<3;t++)b(x+1.85+t*1.5,-1.927,.022,1.38,.93,.022,0xa5b6b9)
 }else if(f===0&&r===1){
 for(let j=0;j<3;j++)for(let k=0;k<(j===0?1:2);k++)crate(mid-2.31+1.67*j,2.36,k*1.07);
 crate(mid+1.70,.79,0);crate(mid+.15,.577,0);panel(u-1);
 }else if(f===0&&r===4){
 for(let j=0;j<4;j++)panel(x+1.036+j*1.706);
 for(let j=0;j<3;j++){let v=mid-1.68+j*1.732;vert(v,.39,.14,1.334,.612,teal,18);vert(v,.39,1.452,.083,.62,silver);vert(v,.39,1.54,.10,.268,grey)}
 }else{
 for(let j=0;j<3;j++){let xx=x+1.187+j*2.044;
 rod([xx,B0-.18,2.035],[xx,B0-.069,2.035],.47,slate,22);rod([xx,B0-.208,2.035],[xx,B0-.182,2.035],.365,pane,22)}
 if(f===2&&r===0){for(let t=0;t<2;t++)for(let p=0;p<2;p++){let xx=mid+1.265+t*1.384;
 chair(xx,.24+1.92*p,seat,.891);b(xx-.468,.456+1.92*p,.999,.934,.229,.29,0x167383);b(xx-.317,.301+1.92*p,1.098,.633,.13,.23,ivory)}}
 else if((f===1&&r===1)||(f===2&&r===4)){for(let t=0;t<2;t++){let xx=mid-1.46+2.932*t;desk(xx,1.287,1.47);for(let pp of [-1,1])for(let dy of [-1,1])chair(xx+pp*.466,1.287+dy*.923,0x936145,.604,dy)}}
 else{for(let j=0;j<3;j++)for(let t=0;t<2;t++){
 let xx=mid-1.811+j*1.66,yy=.128+t*1.974,cl=(r+f)%2?0x23637e:0x008e8b;
 chair(xx,yy,cl,1.113);b(xx-.546,yy+.20,.985,1.099,.237,.373,cl);b(xx-.37,yy+.16,1.207,.74,.066,.144,cream);
 for(let k of [-1,1])b(xx+k*.524-.053,yy-.25,.463,.11,.591,.271,0x8ba8a6)}}
 }
}
function classroom(f,r){
 let a=A[r],q=A[r+1],x=(a+q)*.5;
 seg('教室、走廊與窗戶',1);for(let j of [a+.49,q-2.998])win(j,2.507,1.49);
 if(f===2&&r===3||f===1&&r===0){win(x-1.119,2.238);for(let k=0;k<8;k++){let xx=a+.585+k*.83;
 b(xx,2.59,.04,.803,.702,1.314,0x518d91);b(xx+.061,2.559,.159,.693,.053,1.132,0x7cbcc0);
 b(xx+.139,2.507,.75,.104,.064,.104,slate)}return}
 if(f===1&&r===4){seg('圖書閱覽區',1);for(let i=0;i<3;i++){let xx=a+.866+i*2.377;
 b(xx,2.788,.06,2.294,.755,2.343,0x9f6440);
 for(let h=0;h<5;h++){let u=.169+.429*h;b(xx,2.617,u-.057,2.301,.31,.069,wood);
 for(let j=0;j<12;j++)b(xx+.083+.179*j,2.686,u,.151,.336,.30+rand()*.077,[teal,red,ivory,navy,yellow][(i+h+j)%5])}}
 desk(x,.217,2.017);return}
 b(x-1.393,B0-.149,.95,2.827,.133,1.622,cocoa);b(x-1.304,B0-.178,1.017,2.656,.059,1.487,board);
 for(let j=0;j<4;j++)b(x-1.016,B0-.196,2.162-j*.212,1.464+.42*sin(j),.018,.029,0xc2ddce);
 for(let i=-1;i<=1;i++)for(let j=0;j<2;j++){
 let xx=x+i*1.763,y=.13+j*1.806;
 desk(xx,y,.899);chair(xx,y-.646,j?0x418883:0x35677d,.634,-1);
 b(xx-.284,y-.162,.832,.51,.415,.057,(i+j)%2?ivory:0x83bbad)}
}

function sheet(x1,x2,y1,y2,height,stage,west,t){
 if(height<.014)return;
 let a=west?-7.379:X+.261,b1=west?2.049:-1.081;
 let nx=26,ny=15,w=x2-x1,d=y2-y1,prev;
 function wave(x,y){
 let r=Math.hypot(x-a,y-b1);
 return height+min(1,height*13)*(.035*sin(3.177*x+1.77*y+.16*cos(x)+t*4)*cos(5.59*y-x*1.889)+.016*sin(1.838*y+8.572*x+4*t)+.078*cos(r*8.72-2*t)*Math.exp(-r*.817));
 }
 seg(west?'破損艙積水':'相鄰艙積水',1,0,stage,20);
 for(let k=0;k<=ny;k++){
 let strip=[];
 for(let j=0;j<=nx;j++){let x=x1+w*j/nx,y=y1+d*k/ny;strip.push([x,y,wave(x,y)])}
 if(k>0)for(let i=0;i<nx;i++){let c=strip[i][2]+strip[i+1][2]-height*2;let m=c>.061?0x5ad9ee:c<-.052?0x008fc8:c>0?0x26c2e5:0x13b0dd;
 face(prev[i],prev[i+1],strip[i+1],strip[i],m)}
 if(k===0||k===ny){
 seg('剖面水位',1,0,stage,21);
 let f=(p,q)=>[p[0],p[1],p[2]*q];
 for(let i=0;i<nx;i++){let x=strip[i],y=strip[i+1];
 face(f(x,.0),f(y,.0),f(y,.51),f(x,.51),0x007db7);
 face(f(x,.51),f(y,.51),f(y,.901),f(x,.901),0x049fd5);
 face(f(x,.901),f(y,.901),y,x,0x40caed);
 if(k===0)face(f(x,.981),f(y,.981),y,x,0x8feafe);
 }
 seg(west?'破損艙積水':'相鄰艙積水',1,0,stage,20)
 }
 if(k>0){
 seg('水面側緣',1,0,stage,21);
 for(let j of [0,nx]){let f=prev[j],g=strip[j];face([f[0],f[1],.009],[g[0],g[1],.009],g,f,0x008ccb)}
 seg(west?'破損艙積水':'相鄰艙積水',1,0,stage,20);
 }
 prev=strip;
 }
 seg('水面波光',1,0,stage,23);
 for(let i=0;i<98;i++){
 let x=x1+rand()*(w-.36),y=y1+rand()*(d-.18)+.05,wid=.071+rand()*.348,z=wave(x,y)+.011;
 let l=[x,y,z],e=[x+wid,y-.022,wave(x+wid,y-.022)+.012],c=rand()>.52?0xb1f1fa:0x67dff5;tri(l,V(lerp(l,e,.45),[0,-.042,.003]),e,c);
 }
}
function burst(u,stage,H1,H2){
 if(u<=0)return;
 let bp=[-7.968,B-.023,1.891];let bx=bp[0],by=bp[1],bz=bp[2];
 seg('船殼破口',1,0,stage);
 let vs=[];
 for(let i=0;i<24;i++){let a=i*pi2/24,rr=i%2?.68+rand()*.23:.345+rand()*.19;vs.push([bx+1.14*rr*cos(a),by-.105*rand(),bz+rr*sin(a)])}
 for(let i=0;i<24;i++){let p=vs[i],q=vs[(i+1)%24];tri(p,q,bp,0x19303d);let tp=q=>[bx+(q[0]-bx)*.823,q[1]-.087,bz+(q[2]-bz)*.791];face(p,tp(p),tp(q),q,i%3===0?0x416977:0x618390)}
 seg('湧入的海水',1,0,stage,22);
 let reach=Math.sqrt(max(.093,(bz-H1)/1.712))*2.31;
 // Curved sheet of water entering from the breach.
 function jet(q,w){
 let dy=q*reach;
 let r=.44+q*.13+q*q*.201;
 return [bx+q*.23+w*r+.044*sin(w*8.6+q*13),by-.1-dy,bz+.12-.15*w*w-dy*dy*.32+.067*cos(w*14+q*7)+.037*sin(w*22+q*8.4)]
 }
 for(let j=0;j<16;j++)for(let k=0;k<16;k++){
 let t=j/16,a=t+1/16,u=k/8-1,v=u+1/8;
 let c=[0x59d7ff,0x219ad2,0x1cafdf,0x83e3ff,0x14ade3,0xd6faff,0x0989ce][k%7];
 face(jet(t,u),jet(t,v),jet(a,v),jet(a,u),c);
 for(let w of [-1,1]){let p=jet(t,w),q=jet(a,w);if(k===0)face(p,q,V(q,[0,.031,-.367]),V(p,[0,.031,-.367]),0x018bce)}
 }
 for(let i=0;i<75;i++){
 let t=rand(),v=jet(t,rand()*2-1);v[0]+=(rand()-.5)*.427;v[2]+=(rand()-.34)*.286;
 let r=.017+rand()**2*.057;
 if(i<38)rod(v,V(v,[.023,-.073,-.071*t]),r*.47,0xe9ffff,5);else oval(...v,r,r*1.22,r,rand()<.53?0xf3ffff:0x91eaff,5,3)
 }
 function spray(cx,cy,zz,dx,dy,n){
  for(let i=0;i<n;i++){
   let a=rand()*pi2,r=rand()**.66;let x=cx+dx*r*cos(a),y=cy+dy*r*sin(a);
   let h=zz+(.026+rand()**4*.46*(1-r*.42));
   let radius=.014+rand()**2*(h>zz+.13?.047:.139);let col=rand()<.54?0xf4ffff:rand()<.65?0x9eefff:0x56c9ee;
   oval(x,y,h,radius*1.49,radius,radius*.82,col,5,3)
  }
 }
 spray(bx+.223,by-.081-reach,H1,1.136,.941,86);
 if(stage===2&&H1>.137){
  seg('穿過門洞的水流',1,0,stage,22);
  let surf=(x,w)=>[X-.20+x*1.615,doorY+doorW*.5+w*(.99+.25*x*x),(.015+H1*(1-x)+H2*x+.144*sin(pi*x)+.034*cos(w*12.2+11.1*x))*min(1,H1*5.5)];
  for(let j=0;j<14;j++)for(let i=0;i<18;i++){
   let v=j/14,z=(j+1)/14,a=i/9-1,c=(i+1)/9-1;
   let col=[0x14aedb,0x46d2ef,0x0097d6,0x95e9ff,0x17b5ec][i%5];
   face(surf(v,a),surf(z,a),surf(z,c),surf(v,c),col);
   if(i===0||i===17){let p=surf(v,i?-1:1),q=surf(z,i?-1:1);face(p,q,[q[0],q[1],.085],[p[0],p[1],.085],0x14b7e4)}
  }if(H2>.046)spray(X+1.12,-1.09,H2,.63,1.21,142)
 }
}
function seaGate(a,e,open,k){const X=a,Y=Y0,B=B0,doorY=-2.66,doorW=1.94,doorH=2.45,Z=H-T;
 seg('水密艙壁',1);
 let lo=doorY,hi=doorY+doorW;
 b(X-.145,Y,0,.29,lo-Y,Z,0x738d9b);
 b(X-.145,hi,0,.29,B-hi,Z,0x8aa2ad);
 b(X-.145,lo,doorH,.29,doorW,Z-doorH,0x89a4ad);
 b(X-.145,lo,0,.29,doorW,.103,grey);
 b(X-.205,Y-.048,-.188,.41,.136,Z+.195,0x213e52);
 b(X-.14,Y-.126,-.137,.28,.113,Z+.131,e);
 for(let k=0;k<8;k++){rod([X,Y-.166,.105+.405*k],[X,Y-.206,.105+.405*k],.046,0x374953)}
 for(let s of [1,-1]){
 let q=X+s*.158;
 for(let y of [lo-.09,hi+.02])b(q-.047,y-.076,0,.094,.152,doorH+.08,navy);
 for(let y of [2.516,3.539])b(q-.067,y,0,.131,.081,Z,grey);
 b(q-.052,lo-.131,doorH-.038,.104,doorW+.21,.175,0x253f4b)
 b(q-.067,lo-.137,doorH+.158,.133,doorW+.272,.145,yellow);
 for(let i=0;i<9;i++)bar([q+.074*s,lo-.112+i*.254,doorH+.179],[q+.074*s,lo+.017+i*.254,doorH+.29],.019,.117,navy);
 }
 seg('滑軌與手輪',1);
 b(X+.19,lo-.233,3.154,.391,4.694,.209,slate);
 b(X+.28,lo-.168,3.193,.36,4.602,.1,light);
 b(X+.15,lo-.22,.048,.363,4.674,.092,slate);
 for(let x of [X+.296,X-.31]){let y=2.943;
 b(x-.08,y-.289,1.083,.16,.55,.64,0x324f5b);
 wheel(x+(x>X?.145:-.145),y,1.409,.332,0xffac32);
 }

 let mask=open?2:5;

 seg('橘紅色滑拉式水密門',1,0,mask);
 let yy=lo+doorW*.5+(mask===2?doorW+.23:0);
 let x=X+.298,w=doorW+.106;
 b(x-.093,yy-w/2,.102,.199,w,doorH-.051,red);
 for(let s of [-1,1]){
 b(x-.09,yy+s*.67-.071,.225,.25,.142,2.17,signal);
 b(x+s*.124-.034,yy-w*.5,.128,.068,w,.106,0xff692c);
 b(x+s*.124-.034,yy-w*.5,2.308,.068,w,.115,0xff692c);
 b(x+s*.115-.035,yy-.43,2.10,.07,.86,.192,white);
 b(x+s*.145-.04,yy-.36,2.13,.08,.72,.122,red);
 }
 for(let y of [yy-w*.5,yy+w*.5-.078])b(x-.14,y,.1,.283,.078,doorH-.051,0xe54a1e);
 for(let h of [.593,1.09,1.825,2.104])b(x+.092,yy-.978,h,.048,1.962,.08,0xf45721);
 for(let j of [-1,1]){
 for(let t of [.368,1.353,2.244])rod([x+.131,yy+j*.698,t],[x+.178,yy+j*.698,t],.041,0xffdbc2);
 b(x-.08,yy+j*.695-.098,doorH-.044,.17,.196,.396,slate)
 }
 rod([x+.132,yy-.855,1.175],[x+.162,yy-.855,1.958],.034,navy);

 rod([x+.102,yy,1.354],[x+.175,yy,1.354],.36,0xb0321d,15);
 wheel(x+.256,yy,1.354,.323,ivory);
}


const coal=0x36576a,ochre=0xf0a427,seaBlue=0x008caa,violet=0x8259bb,spice=0xc05129;
function stairs(a,q,base,h,y=-1.18,rails=true,n=10,cl=0xc38142,basecol=0x707f83){
 let w=q-a,mid=(a+q)/2,l=a+w*.125,k=q-w*.127,s=(k-l)/n;
 for(let j=0;j<2;j++){
 let yy=y+1.84*j,sign=j?-1:1,x=j?k:l,z=base+h*j/2;
 for(let i=0;i<n;i++){let dx=x+i*sign*s,zz=z+h*(i+1)/(2*n);
 b(dx+(sign<0?-s:0),yy,zz-.12,s+.012,1.72,.105,cl);b(dx+(sign<0?-s:0),yy-.008,zz-.19,s+.012,.069,.172,basecol)}
 for(let t of [yy+.035,yy+1.69]){bar([x,t,z-.12],[x+(k-l)*sign,t,z+h/2-.12],.092,.149,basecol);
 if(rails&&t<yy+.15){for(let i=0;i<=n;i+=2)post(x+i*sign*s,t,z+i*h/(2*n),.91,.052,coal);
 bar([x,t,z+.921],[x+(k-l)*sign,t,z+h/2+.921],.087,.066,coal)}}}
 b(k,y,base+h/2-.164,q-k,3.7,.164,light);
 b(a,y,base-.158,l-a,3.7,.158,light);
}
function seafall(x,y,z1,z2,r=.757){seg('向下流動的水',1,0,0,22);
 for(let j=0;j<10;j++){
 let p=x+(j/9-.5)*r*1.94;let last;
 for(let n=0;n<13;n++){
 let t=n/12,pt=[p+sin(j+t*7)*.056,y-.46*t+.197*sin(j*.5+t),z1+(z2-z1)*t];
 if(last)rod(last,pt,r*(.054+rand()*.096),[0x119ed6,0x57e3ff,0x49cff6,0x99ecff][j%4],5);
 last=pt}}
 for(let i=0;i<48;i++){let q=rand();oval(x+(rand()-.5)*r*2.6,y-.322+rand()*.49,z2+.32*q*q,.083,.076,.108,rand()<.7?0xe6ffff:0x58eaff,5,3)}}
function seaScene(){
 const {src,wet,stairs:wetLandings,open:portal,hatch:o2}=compartments(o);
 const from=src%10;
 o.affected=[...wet];o.shaftWet=wetLandings.size>0;
 if(!focus)hull();
 if(cam==='exterior')return;
 let e=Y0;
 for(let i=0;i<3;i++){
 if(only>=0&&only!==i)continue;
 current=i;
 let zz=FL(i);align(0,0,zz);
 seg('分艙甲板',1);
 let drop=(i===2&&o2);
 for(let r of [0,1,3,4]){
 let a=A[r],q=A[r+1];
 seg('艙內底板',1);
 if(drop&&r===0){
 b(a,e,-T,-16.11-a,B0-e,T,tile);b(-14.06,e,-T,q+14.06,B0-e,T,tile);b(-16.11,.19,-T,2.05,B0-.19,T,tile);
 b(-16.10,.175,.01,2.04,.151,1.524,metal);b(-16.05,.136,.491,1.94,.047,.095,yellow)
 }else b(a,e,-T,q-a,B0-e,T,tile);
 if(i===2&&r===0&&!drop){b(-16.11,e,.011,2.08,3.29,.061,metal);b(-16.11,e-.031,-T+.031,2.08,.071,T,teal)}
 b(a,B0,-.027,q-a,.144,H-T+.026,light);
 for(let p=a+.284;p<q;p+=1.396){b(p,B0-.119,0,.064,.155,H-T,metal);b(p,e+.19,.001,.013,B0-e-.32,.009,silver)}
 for(let p=e+.147;p<B0;p+=1.246)b(a,p,.001,q-a,.016,.009,metal);
 let trim=drop&&r===0;for(let [l,v] of trim?[[a,-16.11],[-14.06,q]]:[[a,q]]){
 b(l,e-.028,-T,v-l,.09,T,coal);b(l,e-.047,-T+.045,v-l,.064,T-.09,i>0?seaBlue:slate)}
 holdProps(i,r);
 }
 seg('左、右端部艙壁',1);
 for(let x of [A[0],A[5]]){b(x-.065,e,-.038,.13,B0-e,H-T+.038,light);b(x-.108,e-.11,-T,.216,.211,H,navy)}
 for(let k=1;k<=4;k++){
 let open=portal(i,k-1);
 // one stair breaks at the two landings only
 let col=[0,ochre,violet,violet,spice][k];
 seaGate(A[k],col,open,k);
 }
 seg('跨層梯間',1);b(A[2],B0,-T,A[3]-A[2],.16,H,0xc1cbcd);
 if(i===0)b(A[2],e,-T,A[3]-A[2],B0-e,T,slate);
 if(i>0)b(A[2],e,-T,A[3]-A[2],1.675,T,0xb5b7b1);
 if(i<2)stairs(A[2]+.11,A[3]-.124,0,H,-1.25,true,8,0xe4b276);
 else {b(A[2]+.04,-1.41,-T,.77,3.77,T,light);handrail([-1.891,-1.411,0],[2.631,-1.411,0],5,.905,slate)}
 if(i>0)b(A[2],e-.054,-T,A[3]-A[2],.082,.142,violet);
 for(let rr of [0,1,3,4]){let id=i*10+rr;if(!wet.has(id))continue;
 let high=(id===src),h=high?(wet.size===1?1.122:.725):.596;
 if(high&&((i===2&&from===0&&o2)||(i===2&&from===1&&portal(2,1))))h=.39;
 align(0,0,zz);sheet(A[rr]+.128,A[rr+1]-.13,e+.009,B0-.059,h,0,rr===0,1);
 if(high){
 let bx=A[rr]+2.038;
 align(bx+7.968,.424,zz);
 burst(1,0,h,0);
 align(0,0,zz);
 if(i===2){seg('上層破損供水幹管',1);
 for(let side of [-1,1])rod([bx+side*.54,B0-.16,1.89],[bx+side*1.621,B0-.16,1.89],.249,0x327898,13)}
 }
 if(rr<4&&portal(i,rr)){
 let x=A[rr+1];align(0,0,zz);seg('海水經開口橫流',1,0,0,22);
 for(let k=0;k<8;k++)rod([x-.89,e+.552+.196*k,h],[x+1.21,e+.571+.206*k,rr===1?.206:.578],.117,0x83e2fc,6)}
 }
 if(i===2&&o2&&wet.has(20)&&wet.has(10)&&!exploded&&only<0){align();seafall(-15.16,-1.478,zz+.264,FL(1)+.571,.801)}
 if(wetLandings.has(i)){
 align(0,0,zz);seg('樓梯口積水',1,0,0,20);
 b(A[2]+.136,e+.021,.005,5.28,1.715,i===0?.642:.189,0x04aece);
 if(i===0)sheet(A[2]+.136,A[3]-.136,e+.019,B0-.13,.607,0,0,1);
 if(i>0&&!exploded&&only<0){align();seafall(-.27,-1.182,zz+.156,zz-H+.203,.642)}
 }
 }
 current=-1;vmap=null;
}


const storyCount=16,hf=3.60,faceY=-2.04,baseY=-4.58,xf=[-36,-30,-22,-11,-5,-2,1,5.72,15.9,20.4,26.4,34.8,40.9],ff=Number.isFinite(o.f)?o.f:2;
const zoneColor=0x08746d,steelBlue=0x235076,carbon=0x183744,saffron=0xf29c19,brown=0xbf8c5c,concrete=0xb3c3c5,maroon=0xb63c2b,pumpkin=0xf96e3b,brass=0xe09942,skin=0xe9bc95;
function bviews(){
 let z=ff*3.6,rows=max(1,min(15,ff))*3.6;
 let ctr=ff<=0?5.4:ff>=15?52.2:z+1.8;
 if(cam==='stairs')ctr=min(ff,13)*hf+1.5*hf;
 return {main:[13,5,2.05,.0,29.46,81.2],elev:[0,1,1.95,0,29.39,80.31],cut:[26,12,1.54,.21,ctr,74.6],floor:[16,57,1.65,-.314,z+1.48,79.1],
 stairs:['read','safe'].includes(o.src)?[19,7,-27.78,-.42,ctr,20.8]:['lab','open'].includes(o.src)?[19,7,-13.66,-.42,ctr,21.2]:[24,8,-17.68,-.33,ctr,34.7],special:[19,9,23.51,-.264,ctr,39.34],
 network:[23,2.8,-1.891,-.47,ctr,28.57],wall:[25,12,-20.4,.12,z+1.54,19.87],
 plant:[27,10,-.61,-.755,z+1.44,16.05],balcony:[24,6,35.3,-1.75,ctr,21.6],
 exterior:[-17,9,2,0,29.3,82.32],roof:[27,23,2.7,-.31,56.24,77.9],
 demo:[22,10,-1.29,.2,2.02,11.43],shaft:[8,3,-3.77,0,29.06,37],
 specialview:[24,21,16.02,-.37,z+1.59,24.9],doorview:[27,15,5.6,-2.10,z+1.53,11.43],
 ventview:[28,15,.6,-.4,z+1.63,11.67]};
}
let gset=o.defects||{};
function bad(k){return gset[k]===true}
function choose(a,b,c){return a?b:c}
function doorFront(x,y,open,c=zoneColor,w=1.23){
 let h=2.333;b(x-.098,y-.049,0,.109,.186,h,navy);b(x+w-.021,y-.049,0,.109,.186,h,navy);b(x-.111,y-.049,h-.066,w+.213,.186,.113,navy);
 b(x+.084,y-.113,2.485,w-.168,.133,.253,white);b(x+.105,y-.128,2.506,w-.21,.035,.207,0x27a97e);
 b(x+.246,y-.155,2.554,w-.481,.034,.078,white);
 if(open){b(x+.01,y-.034,0,.082,w,2.25,c);b(x-.063,y+w*.81,.94,.227,.102,.09,grey)}
 else{b(x,y-.016,0,w,.127,2.25,c);b(x+.203,y-.053,1.29,w-.406,.073,.652,navy);b(x+.262,y-.076,1.351,w-.524,.051,.53,pane);
 b(x+.143,y-.114,.918,w-.29,.136,.112,metal);b(x+.08,y-.074,2.108,.385,.13,.108,slate)}
}
function wallDoor(x,y,w,open,cl=zoneColor,wallcl=0xbbcacc,yy=4.55){
 b(x-.093,baseY,0,.186,y-baseY,3.36,wallcl);b(x-.093,y+w,0,.186,yy-y-w,3.36,wallcl);
 b(x-.093,y,2.33,.186,w,1.035,wallcl);
 b(x-.139,baseY-.034,0,.277,.068,3.375,cl);
 for(let py of [y-.069,y+w])b(x-.131,py,0,.262,.071,2.346,carbon);
 b(x-.128,y-.03,2.266,.256,w+.106,.093,carbon);
 if(open){b(x,y+.025,0,w,.076,2.252,cl);b(x+.17,y-.024,1.35,w-.422,.05,.61,glass);b(x+.16,y-.071,.938,w-.336,.142,.105,ivory)}
 else{b(x-.047,y,0,.12,w,2.262,cl);b(x+.074,y+.19,1.346,.07,w-.38,.629,navy);b(x+.109,y+.232,1.389,.052,w-.47,.548,pane);b(x+.103,y+.139,.934,.091,w-.278,.113,ivory)}
}
function thinRail(l,r,y,z,h=.946){
 for(let i=0;i<=(r-l)/.815;i++)post(l+i*.815,y,z,h,.047,slate);
 b(l,y-.045,z+h-.044,r-l,.09,.088,zoneColor);
 b(l,y-.017,z+h*.47,r-l,.042,.043,silver);
}
function cupboard(x,y,n=3,c=0x588d91){
 for(let i=0;i<n;i++){
 let u=x+.88*i;b(u,y,.07,.838,.76,1.32,c);b(u+.042,y-.034,.173,.758,.089,1.122,0x81b5b5);
 b(u+.105,y-.095,.816,.104,.076,.126,grey);
 for(let k=0;k<2;k++)b(u+.131,y-.091,1.094+.078*k,.578,.032,.019,slate)}
}
function boardRoom(x,q,type,f){
 let mid=(x+q)*.5;seg(type===0?'圖書閱覽區':type===1?'實作教室':type===2?'一般教室':'鄰戶及陽臺區',1);
 for(let xx of [x+.51,q-3.12])win(xx,2.532,1.755,.931);
 if(type===0&&f%4!==3){for(let k=0;k<3;k++){
 let xx=x+.55+k*2.347;
 b(xx,3.16,.08,2.22,.77,2.25,0x91623e);
 for(let j=0;j<4;j++){
 b(xx,3.04,.1+j*.544,2.22,.36,.069,wood);
 for(let t=0;t<(o.lite?4:8);t++)b(xx+.08+t*(o.lite?.512:.26),3.082,.172+j*.544,o.lite?.461:.194,.38,.38+.063*((t+j)%3),[0x278c80,cream,0xab513a,0x4d5e77,0xd99342][(t+f+j)%5])}}
 desk(mid,.7,2.3);for(let j of [-1,1]){chair(mid+.838*j,.048,0x576d83,.681,-1);chair(mid+j*.838,1.38,0x3d897e)}
 }else if(type===1){
 b(mid-2.07,4.313,.96,4.128,.195,1.74,wood);b(mid-1.98,4.246,1.042,3.951,.093,1.573,board);
 for(let j=0;j<4;j++)b(mid-1.736,4.216,1.396+j*.271,2.021+sin(j)*.682,.051,.041,0xa0c6b4);
 for(let t of [-1,1]){
 let dx=mid+t*2.578;
 b(dx-1.557,.762,.066,3.177,1.087,.905,0xb28a68);
 b(dx-1.636,.704,.961,3.318,1.245,.095,ivory);
 for(let k=0;k<3;k++){b(dx-1.48+k*1.03,.735,.157,.957,.086,.697,0xd6ae78);
 b(dx-1.14+k*1.03,.66,.625,.273,.088,.046,slate)}
 for(let xx of [-.77,.66]){
 b(dx+xx-.071,1.58,1.06,.153,.119,.581,slate);b(dx+xx-.57,1.49,1.233,1.142,.088,.741,carbon);
 b(dx+xx-.502,1.466,1.287,1.022,.035,.623,0x3d7289);b(dx+xx-.408,.899,1.065,.793,.286,.045,grey);
 chair(dx+xx,.164,0x296577,.628,-1)}}
 cupboard(x+.309,3.4,2)
 }else if(type===3||type===0){
 for(let xx of [mid-2.19,mid+.15]){desk(xx,1.33,1.548);chair(xx,.631,steelBlue,.72,-1);
 b(xx-.52,1.435,.956,1.01,.099,.686,slate);b(xx-.46,1.399,1.003,.889,.048,.573,0x54869b);post(xx,1.493,.812,.155,.1,grey)}
 cupboard(q-1.903,2.99,2)
 }else{
 b(mid-1.946,4.324,.964,3.879,.176,1.646,wood);b(mid-1.868,4.246,1.046,3.711,.092,1.479,board);
 for(let j=0;j<4;j++)b(mid-1.635,4.219,1.336+j*.285,1.862+.371*sin(j),.041,.042,0xc8ded4);
 for(let j=0;j<2;j++)for(let t=-1;t<=1;t++){
 let xx=mid+t*2.039,yy=.017+j*1.861;
 desk(xx,yy,1.177);chair(xx,yy-.696,j?0x397684:0x258583,.741,-1);
 b(xx-.39,yy-.165,.827,.687,.43,.066,(j+t)%2?ivory:0xd58a51)}
 }
}
function alignedDoor(d){
 const {key,x,w,service,sill,head:h}=d,open=bad(key),y=d.y-w/2,y2=d.y+w/2;
 const paint=open?doorOpenColor:doorClosedColor,l=service?faceY:baseY,top=3.362;
 seg('門框與分隔 '+key,1);
 const end=key==='read'&&bad('low')?2.30:top;
 b(x-.079,l,0,.158,y-l,top,concrete);
 b(x-.079,y2,0,.158,4.566-y2,end,concrete);
 b(x-.079,y,h,.158,w,top-h,concrete);
 if(end<top)b(x-.1,y2,2.242,.2,4.56-y2,.061,ochre);
 if(service){
  b(x-.079,y,0,.158,w,sill,concrete);
  b(x-.11,y-.08,sill-.068,.22,w+.155,.068,slate)
 }
 for(const p of [y-.075,y2])b(x-.109,p,sill,.218,.075,h-sill,slate);
 b(x-.11,y-.08,h-.048,.22,w+.155,.093,slate);
 // The front edge identifies the door even when viewed edge-on.
 b(x-.157,l-.023,sill+.04,.314,.064,h-sill-.05,paint);
 b(x-.106,l-.025,h-.01,.212,.063,.12,ivory);
 b(x-.12,y,sill+.006,.24,w,.018,paint);
 seg('門扇 '+key+(open?' 開':' 關'),1);
 // +X for all hinged leaves. Hinge is always at the rear jamb.
 if(service){
  // Solid maintenance hatch, with a short latch and a continuous wall below.
  const mid=(sill+h)/2;
  if(open){
   b(x,y2-.109,sill+.02,w-.03,.103,h-sill-.08,paint);
   b(x+w-.28,y2-.15,mid-.031,.17,.18,.062,ivory)
  }else{
   b(x-.053,y,sill+.02,.106,w,h-sill-.08,paint);
   b(x-.092,y+.109,mid-.031,.184,.17,.062,ivory)
  }
 }else if(open){
  b(x,y2-.109,.02,w-.03,.103,2.227,paint);
  b(x+.21,y2-.122,1.29,.42,.137,.698,navy);
  b(x+.26,y2-.139,1.35,.32,.17,.584,0xb9cdd0);
  b(x+w-.486,y2-.194,.955,.387,.268,.066,ivory);
  b(x+.06,y2-.22,.015,w-.056,.087,.025,paint)
 }else{
  b(x-.053,y,.017,.106,w,2.231,paint);
  b(x-.067,y2-.666,1.29,.134,.438,.698,navy);
  b(x-.084,y2-.612,1.35,.168,.331,.59,0xb9cdd0);
  b(x-.114,y+.12,.94,.228,.396,.074,ivory)
 }
}

function stairOuterWall(){
 const {x,y,width,sill,head}=stairAirOpening;
 const front=y-width/2,back=y+width/2,blocked=bad('stairBlock');
 const trim=blocked?maroon:zoneColor;
 seg('戶外梯外牆與常開通氣口',1);
 // One void, bounded by two solid returns, a sill and a lintel. Leave
 // the entire clear section free of glass, louvres, frames and railings.
 b(x-.079,baseY,0,.158,front-baseY,hf,concrete);
 b(x-.079,back,0,.158,4.566-back,hf,concrete);
 b(x-.079,front,0,.158,width,sill,concrete);
 b(x-.079,front,head,.158,width,hf-head,concrete);
 for(const z of [sill-.075,head])b(x-.108,front-.04,z,.216,width+.08,.075,trim);
 if(blocked){
  seg('戶外梯通氣口封板',1);
  b(x-.089,front,sill,.178,width,head-sill,maroon);
  for(const side of [-1,1])bar([x+side*.099,front+.07,sill+.08],[x+side*.099,back-.07,head-.08],.018,.083,ivory)
 }
}

function landingCartons(k){
 const [x,y]=stairPiles[k];
 seg('樓梯紙箱 '+k,1);
 for(const [dx,z,w,d,h,color] of stairCartons){
  const l=x+dx,front=y-d/2,rear=y+d/2,top=z+h,u=l+w*.4,v=l+w*.6;
  b(l,front,z,w,d,h,color);
  // Wrap a single strip of tape over the lid and down both faces.
  face([u,front-.006,z],[v,front-.006,z],[v,front-.006,top],[u,front-.006,top],cartonTape);
  face([u,front,top+.003],[v,front,top+.003],[v,rear,top+.003],[u,rear,top+.003],cartonTape);
  face([v,rear+.006,z],[u,rear+.006,z],[u,rear+.006,top],[v,rear+.006,top],cartonTape)
 }
}

function towerFloor(i){gset=layerDefects(o,i);
 const closeUp=cam==='specialview';let active=i===ff,xv=xf,Y=baseY,Hh=hf-.227;
 current=i;align(0,0,i*hf);seg('樓板與區劃邊緣',1);
 for(let j=0;j<xv.length-1;j++){
 if(closeUp&&(j<7||j>9))continue;
 let a=xv[j],q=xv[j+1],w=q-a;
 let thru=[0,3,4,9,11].includes(j)&&i>0;
 // Vertical voids exist only inside the stairs and service riser.
 if(!thru)b(a,Y,-.23,w,9.16,.23,tile);
 else{b(a,Y,-.23,w,2.499,.23,tile);b(a,3.305,-.23,w,1.272,.23,tile)}
 b(a,Y-.111,-.262,w,.118,.27,thru?0x567681:0x93a7aa);
 b(a,Y-.133,-.103,w,.143,.079,(i%4===0||i===ff)?zoneColor:ivory);
 if(j<11)b(a,4.536,-.015,w,.213,3.413,[0,3,9].includes(j)?0xb7c8c8:j===4?0x71858e:frost);
 }
 for(let j=0;j<xv.length-1;j++){
 if(closeUp&&(j<7||j>9))continue;
 let x=xv[j],q=xv[j+1],m=(x+q)/2;
 if([1,2,7,10].includes(j))boardRoom(x,q,[1,2,7,10].indexOf(j),i);
 if([0,3,9,11].includes(j)){
 seg(({0:'室內安全梯',3:'一般樓梯',9:'特別安全梯',11:'戶外安全梯'})[j],1);
 if(i<storyCount-1)stairs(x+.22,q-.21,0,hf,-1.51,true,9,j===3?0xda8c42:j===11?0x688789:0xb6c3bd,0x4f6873);
 else{b(x+.21,-1.519,-.18,.91,4.85,.18,silver);thinRail(x+.882,q-.12,-1.851,0)}
 if(j!==11)win(x+1.17,q-x-2.34,1.33,1.61);
 if(j===11){for(let u of [x+.053,q-.163])post(u,2.98,0,hf,.167,grey);
 thinRail(37.92,q-.14,Y+.083,0,1.112);b(x+.032,-1.867,-.07,.15,5.26,.214,slate);
 stairOuterWall()}
 const stairKey=({0:'safe',3:'open',9:'inner',11:'outdoor'})[j];
 if(gset[stairFuels[stairKey]])landingCartons(stairKey)
 }
 if(j===8){seg('特別安全梯排煙室',1);
 b(x+.28,B0-.407,.186,q-x-.61,.321,2.673,0xb7d0d0);
 for(let k=0;k<11;k++)b(x+.811,B0-.479,1.401+k*.096,q-x-1.618,.103,.048,slate);
 b(x+.144,Y+.041,.005,q-x-.24,.05,.028,light)}
 }
 seg('防火牆與分間牆',1);
 for(const d of floorDoors)if(!closeUp||d.key==='outer'||d.key==='inner')alignedDoor(d);
 if(closeUp){
  seg('特別安全梯剖切範圍',1);
  for(let x of [5.72,26.4]){
   b(x-.071,Y,0,.142,9.163,3.373,concrete);
   b(x-.078,Y-.018,0,.156,.045,3.373,grey)
  }
  for(let x of [15.9,20.4]){
   for(let dx of [-.21,.16])b(x+dx,-4.15,.016,.055,1.752,.017,slate);
  }
  for(let y of [-2.42,-4.115])b(10.07,y,.004,11.48,.045,.006,0x8da3a7);
  b(20.4,-4.51,-.13,5.98,2.41,.131,tile);
  vmap=null;return
 }
 seg('端牆與分隔牆',1);
 for(let x of [-36,26.4])b(x-.079,Y,0,.158,4.566-Y,Hh,concrete);
 // The service access aisle is in front of the riser.
 {const x=-5,e=-2;
  b(x,faceY,.02,e-x,.102,.187,slate);
  b(x,faceY,3.16,e-x,.102,.193,concrete)
 }
 b(-4.9,Y+.123,.003,10.54,2.209,.009,0xc4d4d2);
 seg('管道間',1);
 for(let j=0;j<4;j++){
 let x=-4.664+j*.678;vert(x,.96,0,hf,.129+j*.019,[0xe1ac29,0x186278,0xbd4a2d,0x6a7c86][j],8);
 for(let z of [.35,2.891])vert(x,.96,z,.116,.196+j*.018,0xa5bcc1,8)
 }
 b(-4.903,.61,1.64,2.787,.17,.163,grey);

 seg('中央連通走廊',1);
 win(1.445,3.693,1.507,.971);
 b(1.71,.841,3.24,3.124,.507,.107,ivory);
 seg('區劃開口與設備',1);

 if(active||!o.lite){
 for(let xx of [-27,-16,-7,8,17,31]){
 vert(xx,-3.139,3.239,.16,.163,white,7);post(xx+.384,-3.193,3.207,.134,.083,red);
 b(xx-1.68,1.22,3.239,3.34,.511,.112,ivory)}}
 // Balcony on the east and projected band below selected facade openings.
 seg('外牆、陽臺與鄰戶外窗',1);
 b(26.43,-6.771,-.26,8.357,2.233,.26,0x9fadb0);
 thinRail(26.52,34.718,-6.596,0,1.118);
 b(26.492,-6.64,.91,.087,2.086,.089,slate);b(34.697,-6.64,.91,.087,.71,.089,slate);
 const yw=-4.492,trim=bad('window')?doorOpenColor:doorClosedColor;
 // The outside landing continues past the facade to the stair, beyond the stair door.
 b(34.8,-5.994,-.222,3.121,1.438,.222,0x9fadb0);
 thinRail(34.8,37.92,-5.94,0,1.06);b(37.875,-5.955,1.009,.091,1.579,.088,zoneColor);
 b(31.531,yw,.77,.359,.171,2.592,concrete);b(34.059,yw,.77,.741,.171,2.592,concrete);
 b(31.89,yw,2.531,2.169,.171,.831,concrete);b(31.89,yw,.77,2.169,.171,.1,concrete);
 b(31.861,yw-.052,2.397,2.222,.051,.138,trim);
 for(let dx of [31.89,32.94]){
 b(dx,yw,.87,1.089,.166,.114,carbon);b(dx,yw,2.423,1.089,.166,.118,carbon);
 b(dx,yw,.946,.076,.165,1.548,trim);b(dx+1.04,yw,.946,.076,.165,1.548,trim);
 if(!bad('window'))b(dx+.063,yw+.063,.939,1.01,.061,1.501,0x739ead)}
 if(!bad('edge'))b(26.352,-4.618,-.01,8.428,.298,.776,0xbdc8c8);
 for(let xx of [-35.8,26.38])b(xx-.113,baseY-.062,.032,.226,.351,3.361,xx===5.72?maroon:metClr(i));
 if(cam==='exterior'){seg('外牆窗帶',1);
 for(let k=0;k<=10;k++){let a=xv[k],w=xv[k+1]-a;
 b(a,-4.541,0,k===10?31.531-a:w,.221,3.391,ivory);
 if(k!==10)win(a+.287,w-.572,1.596,1.017,-4.608);
 else b(a+.311,-4.677,.063,2.011,.13,2.681,glass);
 b(a,-4.713,.035,w,.271,.326,k===8||k===9?0x766889:k===3?0xbe7043:0x32828c)}}
 vmap=null;
}
function metClr(i){return i%4===0?0x6c909b:0xbbcbcf}


function makeTower(){
 let isAll=['main','exterior','shaft','elev','roof'].includes(cam),isCut=['cut','stairs','special','network','balcony'].includes(cam);
 if(cam==='demo'){service();baseF=-.42;return}
 let st=isAll?0:isCut?min(13,max(ff-1,0)):ff,n=isAll?16:isCut?3:1;
 if(cam==='stairs')st=min(ff,13);
 if(cam==='roof'){st=14;n=2}
 o.start=st;o.end=st+n-1;baseF=st*hf-.313;
 for(let i=st;i<st+n;i++)towerFloor(i);
 current=-1;
 if(st===0&&cam!=='specialview'){seg('基座',0);
 b(-36.39,-4.92,-.526,77.418,10.21,.271,slate);
 for(let j=0;j<3;j++)b(-29.64,-6.893+.681*j,-.616,7.016,.692,.171*(j+1),light);
 }
 if(isAll){
 seg('屋頂與通風機房',2);let z=storyCount*hf;
 b(-36.325,-4.865,z-.206,71.209,9.677,.408,0xa7babe);
 b(-36.36,-4.918,z-.192,71.248,.126,.237,teal);
 b(-36.121,4.486,z+.186,70.947,.233,.794,light);
 for(let xx of [-36,34.729])b(xx,-4.549,z+.154,.153,9.273,.87,metal);
 b(-5.61,-2.44,z+.208,11.25,6.118,2.74,0xc0d0d1);b(-5.814,-2.616,z+2.903,11.658,6.463,.237,teal);
 for(let xx of [-4.4,-1.841,.772,3.248]){
 b(xx,-2.477,z+.841,1.596,.171,1.351,slate);for(let k=0;k<7;k++)b(xx,-2.534,z+.886+k*.183,1.594,.101,.055,light)}
 for(let xx of [-29.832,-26.19,-22.58]){
 vert(xx,1.019,z+.19,.353,1.477,grey,18);vert(xx,1.019,z+.52,2.69,1.373,0xb4c9cc,18);
 for(let h of [.931,2.627])vert(xx,1.019,z+h,.168,1.441,metal,18);pipe([xx,1.019,z+3.2],[xx,1.019,z+3.707],1.393,.316,0x748e97,18)}
 for(let xx of [10.1,15.07,20.048,25.078]){
 b(xx,-.533,z+.341,4.236,3.558,1.838,metal);b(xx+.111,-.608,z+.48,4.042,.136,1.588,grey);
 for(let k=0;k<8;k++)b(xx+.182,-.718,z+.58+k*.19,3.827,.187,.081,light);
 for(let no of [1.236,2.988]){vert(xx+no,1.1011,z+2.116,.23,.804,grey,18);vert(xx+no,1.101,z+2.33,.046,.684,navy,22)}}
 thinRail(-35.915,34.61,-4.571,z+.21,.973);
 for(let xx of [-33.72,32]){vert(xx,1.013,z+.128,4.608,.087,slate,7);vert(xx,1.013,z+4.69,.227,.141,signal,7)}
 }
}


function service(){
 let tall=4.11;
 seg('區劃牆與上下樓板剖面',1);b(-6.34,-1.742,-.284,10.1,3.89,.284,0x9aaab1);b(-6.336,-1.739,-.074,10.092,3.888,.087,tile);
 b(-6.34,.14,tall,10.1,1.988,.226,metal);b(-6.34,.111,tall,10.1,.1,.149,0x527285);
 function wall(x,y,z,w,h){b(x,y,z,w,.319,h,0xc4d4d6)}
 wall(-6.128,0,0,.66,tall);wall(-5.468,0,2.773,1.684,tall-2.773);wall(-3.784,0,0,1.16,tall);
 wall(-2.624,0,0,1.872,1.048);wall(-2.624,0,2.849,1.872,tall-2.849);wall(-.752,0,0,1.708,tall);
 wall(.956,0,0,1.819,.768);wall(.956,0,2.041,1.819,.58);wall(.956,0,3.676,1.819,tall-3.676);
 wall(2.775,0,0,.784,tall);
 for(let a of [-6.156,3.471])b(a,-.055,.016,.114,.436,tall,maroon);
 seg('常時關閉式防火門與門弓器',1);
 for(let xx of [-5.497,-3.818])b(xx,-.081,.01,.068,.459,2.792,carbon);
 b(-5.5,-.082,2.70,1.764,.457,.092,navy);b(-5.071,-.135,3.025,.966,.121,.289,teal);b(-4.914,-.178,3.127,.637,.063,.077,white);
 {
 let cs=bad('lab')?.37:1, sn=bad('lab')?.929:0;
 vmap=([x,y,z])=>[-5.427+cs*x+sn*y,cs*y-sn*x,z];
 b(.01,-.04,0,1.589,.134,2.687,bad('lab')?doorOpenColor:doorClosedColor);b(.337,-.071,1.418,.926,.081,.831,slate);
 b(.404,-.094,1.497,.793,.049,.689,0x8ed4da);b(.114,-.193,1.017,1.326,.176,.109,light);
 b(.056,-.085,2.448,.55,.157,.14,slate);
 b(.05,-.082,.057,1.499,.066,.202,metal);
 if(bad('lab'))b(1.165,-.244,0,.231,.231,.144,ochre);
 vmap=null;
 }
 bar([-5.339,-.022,2.757],[-5.058,-.409,2.752],.047,.05,carbon);
 bar([-5.058,-.409,2.752],[bad('lab')?-5.32:-4.94,bad('lab')?-.476:-.117,2.508],.056,.05,carbon);
 seg('固定式防火窗',1);
 for(let xx of [-2.691,-.826])b(xx,-.103,1.017,.139,.49,1.895,navy);
 for(let z of [1.017,2.742])b(-2.671,-.107,z,1.967,.491,.148,navy);
 if(!bad('window')){b(-2.539,-.013,1.161,1.717,.063,1.597,0x80b8cb);
 for(let j=0;j<=1;j++)bar([-2.4+j*.39,-.047,1.313],[-1.52+j*.39,-.047,2.602],.057,.023,0xd6edf2);
 b(-1.931,-.053,1.146,.085,.119,1.609,grey)}
 else{b(-2.512,-.023,1.135,.122,.039,.49,pane);b(-2.491,-.023,1.14,.432,.032,.191,pane)}
 seg('管線貫穿與周邊防火填塞',1);
 b(.92,.226,.754,1.882,.108,1.35,carbon);if(!bad('slab'))b(.966,-.046,.783,1.804,.292,1.264,0xa7513c);
 for(let k=0;k<3;k++){let x=1.301+.55*k,h=[1.127,1.524,1.17][k],w=[.197,.238,.153][k];
 rod([x,1.137,h],[x,-1.69,h],w,[0x407887,0xdc984b,0x517a9e][k],16);
 rod([x,-1.679,h],[x,-1.706,h],w*.836,0x24384b,16);
 for(let y of [-.138,-.919])rod([x,y,h],[x,y+.113,h],w+.043,silver,15)}
 seg('風管剖面與防火閘板',1);
 {
 const {x,y,z}=detailDuct,open=bad('duct'),width=1.819,height=1.055;
 for(const side of [-1,1]){
  b(x-width/2,y-1.42,z+side*(height/2-.034)-.034,width,2.84,.068,metal);
  b(x+side*(width/2-.034)-.034,y-1.42,z-height/2,.068,2.84,height,0xb9c6ca)
 }
 const pitch=(width-.136)/4;
 for(let k=0;k<4;k++){
  const cx=x+(k-1.5)*pitch,w=open?.067:pitch,d=open?pitch:.072;
  b(cx-w/2,y-d/2,z-(height-.136)/2,w,d,height-.136,open?doorOpenColor:doorClosedColor)
 }
 }
 vmap=null;
}


function modelStudio(){
 const {windowIsOpen,levelPassage}=typeof require==='function'&&typeof module!=='undefined'?require('./seminar'):{windowIsOpen:(a,b)=>b&&typeof a.upperWindow==='boolean'?a.upperWindow:!!(a.mask&1),levelPassage:(a,b)=>b?!!((a.extraLandings??7)&1<<(b-1)):!!(a.mask&1)};
 const s=(typeof plan==='function'?plan:require('./seminar').plan)(o),{zones:z,id}=s,k=o.mask,pl=0xd8d9d6,porc=0xe5e6e2,edgec=0x707d82,tint=0x267f7a,shine=0xf7f8f5,ink=0x35454a,sm=0x9fa9ab,sand=0xc5bbae,deepsea=0x125654,blue=0xa6b7b8;
 presets.studio=s.view;baseF=-.34;
 function plate(x,r,y=-2.16,d=4.32){let w=r-x;b(x,y,-.233,w,d,.23,sm);b(x,y,-.048,w,d,.048,porc);b(x,y-.012,-.24,w,.033,.06,edgec);
 for(let j=x+.87;j<r-.01;j+=.87)b(j,y,.001,.0061,d,.002,0xbec5c5);for(let j=y+.91;j<y+d-.01;j+=.91)b(x,j,.001,w,.0068,.001,0xbec5c5)}
 function back(a,school=true){let {l,r,d,h}=a,w=r-l;
 b(l,d-.063,0,w,.173,h,porc);b(l,d-.093,0,w,.056,.133,sm);b(l,d-.111,h-.118,w,.056,.118,sm);
 if(!school)return;
 for(let j=0;j<3;j++){let ww=(w-1.12)/3,x=l+.56+j*ww;
 b(x,d-.154,1.08,ww,.066,1.555,edgec);b(x+.036,d-.178,1.109,ww-.08,.04,1.472,0xb6c9cd);
 b(x+.031,d-.204,2.24,ww-.066,.03,.039,shine);b(x-.03,d-.263,1.035,ww+.08,.213,.06,shine)}
 }
 function cases3(x,y,w=1.03){for(let j=0;j<3;j++){let u=x+.07*j,h=.33; b(u,y,.33*j,w,.66,h-.01,j===1?0xbcb09e:sand);b(u+w*.47,y-.008,.33*j+.01,w*.073,.68,h-.013,0xa89881);b(u+.04,y-.019,.33*j+.08,.266,.023,.115,porc)}}
 function cupboard3(x,y){b(x,y,0,1.76,.504,1.687,sm);
 for(let j=0;j<3;j++){b(x+.015+j*.579,y-.03,.08,.566,.048,1.57,0xe3e3dc);for(let a=0;a<4;a++)b(x+.111+j*.579,y-.048,1.24+.065*a,.359,.019,.023,edgec); b(x+.451+j*.579,y-.062,.773,.047,.06,.18,ink)}}
 function entrance(x,flag,mode='',yy=-1.06){
 let l=yy-.723,r=yy+.723,h=2.351,tint=flag?doorOpenColor:doorClosedColor;
 if(mode==='bare'&&flag)return;
 b(x-.101,-2.16,0,.202,l+2.16,3.387,pl);b(x-.101,-2.172,0,.202,.04,3.387,edgec);b(x-.108,-2.187,.008,.216,.04,2.31,tint);b(x-.101,l,h,.202,r-l,3.387-h,pl);
 b(x-.101,r,0,.202,2.16-r,3.387,pl);
 b(x-.137,l,0,.263,.083,h,tint);b(x-.137,r-.08,0,.263,.08,h,tint);b(x-.137,l,h-.092,.278,1.45,.119,tint);
 b(x+.102,l+.33,2.545,.025,.816,.281,deepsea);
 for(let j=0;j<3;j++)b(x+.129,l+.48+j*.167,2.599,.034,.073,.168,shine);
 if(flag){b(x+.012,r-.14,.04,1.312,.091,2.199,tint);b(x+.992,r-.206,.97,.29,.118,.055,shine);b(x+.169,r-.168,1.315,.341,.063,.587,0xb6d3d0)}
 else{b(x-.024,l+.085,.01,.119,1.284,2.258,tint);b(x+.087,l+.171,1.199,.044,.44,.721,deepsea);b(x+.115,l+.212,1.251,.028,.353,.62,0xb2d0cb);b(x+.092,l+.175,.974,.123,.299,.054,shine)}
 }
 function stair(a,out=0){
 let l=a.l+.05,r=a.r-.19;seg(out?'外部樓梯':'樓梯梯段',1);stairs(l,r,0,3.6,-1.77,true,11,0xcaced0,edgec);
 b(l,-1.981,3.405,.81,3.918,.188,sm);b(l,-2.01,-.201,.81,3.942,.197,sm);
 if(out){for(let x of [l+.17,r-.11])post(x,1.94,0,4.05,.125,edgec);thinRail(l+.03,l+.831,-1.99,0,.98);thinRail(r-.753,r,-1.915,1.8,.956);handrail([r-.044,-1.722,1.81],[r-.044,1.795,1.81],8,.995,edgec)}
 else{back({...a,h:4.635},false);b(r-2.703,1.942,1.955,2.254,.164,1.393,edgec);b(r-2.65,1.92,2.012,2.15,.123,1.292,blue);b(r-1.659,1.885,2.008,.069,.159,1.331,shine)}
 }
 function bed3(x,y){b(x-.793,y-1.012,.28,1.63,2.003,.176,edgec);b(x-.768,y-.99,.447,1.579,1.987,.17,ivory);b(x-.74,y-.978,.574,1.535,1.292,.109,0x9bb4b3);b(x-.619,y+.403,.613,1.24,.467,.139,shine);b(x-.81,y+.993,.112,1.68,.105,.812,sm);for(let w of [-.699,.699])for(let h of [-.87,.87])post(x+w,y+h,0,.35,.053,edgec)}
 function desk3(x,y){desk(x,y,1.103,0xd4c9b8);chair(x,y+.69,0x7c9291,.662);b(x-.42,y-.198,.824,.48,.345,.047,porc);b(x+.07,y+.05,.819,.205,.116,.104,sm)}
 function liningRoom(a){
  const {l,r,h,d}=a,w=r-l,wood=o.proof==='a';
  // Remove the near faces of the model only, leaving the thermal zone intact.
  // The cut edge exposes the finish of the ceiling from above and below.
  const rear=d-.104,left=l+.117,right=r-.117,cut=.32,sideCut=.97,top=h-.11;
  const boards=[0xd49d69,0xe2ae7d,0xdca575,0xd6a06d,0xe4b485,0xdb9f68];
  const warm=0xae7144,cool=0xa7b4b8;
  function grain(p,span,len){
   // Tapered veneer streaks, deterministic across refreshes and both cameras.
   for(let k=0;k<3;k++){
    let mid=span*(.16+k*.31+.08*rand()),lo=len*rand()*.56,hi=min(len-.04,lo+len*(.27+.49*rand()));
    const delta=.012*(rand()-.5),cl=k===1?0xeab988:0xc58854;
    let u=p(mid,lo),v=u;
    for(let j=1;j<=6;j++){
     const t=j/6,slope=mid+delta*sin(6*t)+.009*sin(3*t),along=lo+(hi-lo)*t,half=.006*sin(pi*t);
     const m=p(slope-half,along),n=p(slope+half,along);
     face(u,v,n,m,cl);u=m;v=n
    }
   }
  }
  seg('中性地板',1);
  b(l,-d,-.236,w,2*d,.188,sm);b(l,-d,-.048,w,2*d,.048,0xe7e8e5);
  b(l,-d-.002,-.236,w,.012,.052,edgec);
  for(let j=1;j<6;j++)b(l+w*j/6,-d,.001,.008,d*2,.002,0xc6cfce);
  for(let j=1;j<4;j++)b(l,d*(j/2-1),.001,w,.008,.002,0xc6cfce);
  for(let [dep,cl] of [[.131,0xd9dad5],[.079,0xc4c7bf],[.041,0xa2ada9]]){
   const ht=.003+.0002/dep;
   b(left,rear-dep,.001,right-left,dep,ht,cl);
   b(left,-d,.001,dep,rear+d,ht,cl);
   b(right-dep,sideCut,.001,dep,rear-sideCut,ht,cl)
  }
  seg(wood?'木質牆面':'石膏板牆面',1);
  const seam=wood?warm:cool;
  b(l,rear+.033,0,w-.021,d-rear-.033,top,seam);
  b(l,-d,0,left-l-.033,rear+d+.033,top,seam);
  b(right+.033,sideCut,0,r-right-.054,rear-sideCut+.033,top,seam);
  b(r-.02,sideCut,0,.02,d-sideCut,top,0xc6cfd0);
  function wallBoards(side,from,to,count){
   const pitch=(to-from)/count,gap=wood?.012:.015;
   for(let j=0;j<count;j++){
    const u=from+j*pitch+gap/2,wide=pitch-gap,cl=wood?boards[Math.floor(rand()*boards.length)]:j%2?0xf2f4f4:0xeff2f2;
    if(!side)b(u,rear,0,wide,.036,top,cl);
    else b(side<0?left-.036:right,u,0,.036,wide,top,cl);
    if(wood)grain((q,t)=>side?[side<0?left+.002:right-.002,u+q,t]:[u+q,rear-.002,t],wide,top);
   }
  }
  wallBoards(0,left,right,wood?14:4);
  wallBoards(-1,-d,rear,wood?10:3);
  wallBoards(1,sideCut,rear,wood?2:1);
  // Recesses and a fine skirting keep the inside edges legible under smoke.
  b(left,rear-.027,0,right-left,.03,.078,edgec);
  b(left,-d,0,.024,d+rear,.078,edgec);
  b(right-.024,sideCut,0,.024,rear-sideCut,.078,edgec);
  b(l,-d-.004,0,left-l,.013,top,sm);b(right,sideCut-.004,0,r-right,.013,top,sm);
  for(const [dep,cl] of [[.092,wood?0xc59264:0xe3e8e9],[.047,wood?0xa4714b:0xc9d2d3],[.019,wood?0x834e30:0xa6b2b3]]){
   const ht=.001+.00021/dep;
   b(left,rear-ht,top-dep,right-left,ht,dep,cl);
   b(left,-d,top-dep,ht,d+rear,dep,cl);
   b(left,rear-ht,.078,dep,ht,top-.078,cl)
  }
  seg(wood?'PVC 天花板':'石膏板天花板',1);
  for(const [start,end,lo,n] of [[l,l+w/12,-d,wood?2:1],[l+w/12,r,cut,wood?22:4]]){
   const pitch=(end-start)/n,depth=d-lo,gap=wood?.016:.012;
   for(let j=0;j<n;j++){
    const x=start+j*pitch;
    b(x,lo,top,pitch,depth,h-top-.024,wood?0xb4a990:cool);
    b(x+gap*.5,lo-.009,top-.009,pitch-gap,depth+.009,h-top+.009,wood?0xf8ebd0:0xe8eeee);
    if(wood)b(x+.018,lo-.012,top-.012,.023,depth+.012,h-top+.019,0xfff9ee);
   }
  }
  // Metal gas burner. Its footprint follows the selected source in either pane.
  seg('起火源',1);
  let [px,py]=(o.exact||s.spots[o.point]||s.spots[0]).p;
  const x=min(right-.29,max(left+.29,px)),y=min(rear-.29,max(-d+.29,py));
  if(o.chair){
   const ax=min(right-1.20,max(left+.02,x-.57)),ay=min(rear-1.12,max(-d+.04,y-.49));
   b(ax,ay,.09,1.113,1.031,.393,sm);b(ax,ay+.855,.429,1.116,.256,.812,blue);
   for(let xx of [ax-.015,ax+.94])b(xx,ay+.053,.421,.156,.97,.382,blue)
  }else{
   for(const [rad,cl] of [[.29,0xcdd2cf],[.266,0xa4aba9]])b(x-rad,y-rad,.002,rad*2,rad*2,.004+.002*(.29-rad),cl);
   b(x-.25,y-.25,.008,.5,.5,.06,ink);
   b(x-.271,y-.271,.068,.542,.542,.17,edgec);
   b(x-.28,y-.28,.238,.56,.56,.041,sm);
   b(x-.235,y-.235,.279,.47,.47,.009,ink);
   for(let j=-2;j<=2;j++){
    b(x+j*.073-.017,y-.274,.135,.033,.007,.061,ink);
    b(x-.222,y+j*.074-.008,.288,.444,.016,.009,edgec);
   }
  }
 }
 for(let a of z){
 current=Math.floor(a.z/3.6);align(0,0,a.z);
 let {l,r,h,d}=a,w=r-l,c=(r+l)*.5;
 seg(a.label,1);
 if(id==='outside'){
  if(a.id===0){
   // A private living room. Only the window faces the stair landing.
   plate(l,0);back(a,false);
   b(l,-2.16,0,.15,4.32,h,pl);b(l,1.88,h-.14,-l,.28,.14,sm);
   b(l+.15,-2.16,h-.14,.11,4.32,.14,sm);
   b(-5.01,-1.29,.008,3.16,2.56,.013,0xd2c9ba);
   b(-5.14,.68,.12,3.13,1.13,.345,edgec);
   for(let i=0;i<3;i++){
    const x=-5.06+i*.977;
    b(x,.662,.429,.963,.944,.184,0x96b1b2);
    b(x,1.43,.56,.958,.347,.633,0x7a989a)
   }
   for(let x of [-5.19,-2.19])b(x,.648,.29,.213,1.184,.566,0x729092);
   b(-4.36,-.79,.419,1.76,.843,.092,sand);
   for(let x of [-4.28,-2.72])for(let y of [-.711,-.054])post(x,y,.022,.434,.065,ink);
   b(-4.0,-.59,.513,.49,.351,.033,shine);b(-3.95,-.61,.547,.46,.336,.019,sm);
   b(-4.41,1.954,1.69,1.81,.079,1.12,edgec);
   b(-4.36,1.919,1.74,1.71,.055,1.02,shine);
   b(-4.2,1.904,1.86,1.39,.048,.78,0xb4caca);
   b(-4.2,1.895,1.86,1.39,.029,.25,0x829ca0);
   seg('鄰戶外窗',1);
   const wc=k&2?doorOpenColor:doorClosedColor;
   b(-.1,-2.16,0,.2,4.32,1.03,pl);b(-.1,-2.16,2.55,.2,4.32,h-2.55,pl);
   b(-.1,-2.16,1.03,.2,.62,1.52,pl);b(-.1,.20,1.03,.2,1.96,1.52,pl);
   b(-.108,-2.17,0,.216,.042,h,edgec);
   for(let y of [-1.54,.13])b(-.131,y,1.018,.278,.07,1.551,wc);
   for(let ht of [.965,2.55])b(-.131,-1.56,ht,.278,1.78,.071,wc);
   b(-.181,-1.625,.903,.364,1.91,.063,edgec);
   if(!(k&2)){
    b(.034,-1.47,1.03,.037,1.60,1.52,0xaacacf);
    b(.065,-.701,1.03,.059,.067,1.52,wc);
    for(let y of [-1.32,-.51])bar([.087,y,1.7],[.087,y+.391,2.15],.028,.024,shine)
   }
  }else if(a.id===1){
   plate(0,2.73,-2.16,3.74);thinRail(.15,2.74,-2.052,0,1.026);
   seg('戶外安全梯',1);
   const start=2.73,end=7.47,dy=1.84,N=19,dd=(end-start)/N;
   for(let i=0;i<N;i++){
    let x=start+dd*i,ht=3.6*(i+1)/N;
    b(x,-2.054,ht-.187,dd+.007,dy,.181,sm);
    b(x-.023,-2.077,ht-.052,dd+.038,dy+.047,.052,porc)
   }
   for(let y of [-2.04,-.225]){
    bar([start,y,-.11],[end,y,3.49],.119,.194,edgec);
    handrail([start,y,0],[end,y,3.6],12,1.014,coal)
   }
   b(end,-2.104,3.411,r-end,1.968,.189,sm);
   for(let x of [end+.077,r-.113])post(x,-.245,0,3.46,.133,edgec);
   for(let y of [-2.045,-.208])thinRail(end,r,y,3.6,1.02);
   handrail([r-.035,-2.045,3.6],[r-.035,-.208,3.6],5,1.014,coal);
   handrail([start,-.211,.0],[start,1.465,.0],5,1.014,coal)
  }else{
   // The stair entrance is in the perpendicular return wall at the rear.
   plate(l,r,1.58,1.7);b(l,3.21,0,w,.111,h,porc);
   b(r-.113,1.57,0,.113,1.71,h,pl);b(l,1.57,0,.103,1.68,h,pl);
   const dc=k&1?doorOpenColor:doorClosedColor;
   b(l,1.424,0,.56,.163,h,pl);b(2.04,1.424,0,r-2.04,.163,h,pl);
   b(.66,1.424,2.286,1.38,.163,h-2.286,pl);b(l,1.39,h-.126,w,.259,.126,sm);
   b(r-.066,1.411,0,.069,.163,h,edgec);
   seg('入口防火門',1);
   for(let x of [.64,1.99])b(x,1.371,0,.071,.25,2.364,dc);
   b(.64,1.371,2.285,1.422,.251,.079,dc);
   b(1.015,1.385,2.61,.67,.053,.264,deepsea);
   for(let j=0;j<3;j++)b(1.151+j*.148,1.359,2.669,.076,.032,.153,shine);
   if(k&1){
    b(1.896,.132,.021,.094,1.28,2.24,dc);
    b(1.985,.254,.996,.104,.307,.052,shine)
   }else{
    b(.71,1.412,.016,1.28,.114,2.257,dc);
    b(.842,1.384,1.27,.363,.035,.639,0xb3cece);
    b(.833,1.296,.972,.293,.129,.061,shine)
   }
  }
  continue
 }
 if(id==='lining'){liningRoom(a);continue}
 if(id==='sofa'){
 plate(l,r,-d,d*2);back(a,false);b(l,-d,0,.105,2*d,h,pl);b(l,-d,h-.077,w,.07,.076,sm);
 b(-1.627,.37,.13,3.237,1.276,.439,sm);
 for(let j=0;j<3;j++){b(-1.52+j*1.031,.332,.421,1.01,1.154,.23,blue);b(-1.519+j*1.033,1.344,.587,.991,.274,.564,0x819796)}
 b(-1.642,.273,.33,.229,1.31,.544,sm);b(1.399,.273,.33,.219,1.31,.544,sm);
 b(.485,-.657,.1,1.124,1.027,.534,blue);b(-1.212,1.07,.68,.626,.271,.449,sand);
 b(-1.65,-1.475,.005,2.89,2.564,.017,0xd1cabb);b(-1.292,-.972,.404,1.637,.823,.059,sand);for(let x of [-1.189,.23])for(let y of [-.879,-.24])post(x,y,0,.421,.039,edgec)
 continue}
 if(['ordinary','floors','lift','pipe','window'].includes(id)){
 if(l<0){
 plate(l,r);back(a,id!=='pipe');b(l,-2.16,0,.151,4.24,3.551,pl);
 if(id==='pipe'){cupboard3(-7.298,1.119);if(a.id===0)cases3(-5.839,.03);
 if(a.id===0){b(-.1,-2.17,0,.2,4.33,2.28,pl);b(-.1,-2.17,2.95,.2,4.33,.61,pl);
  b(-.1,-2.17,2.28,.2,.54,.67,pl);b(-.1,-.38,2.28,.2,2.54,.67,pl);
  for(let h of [2.24,2.95])b(-.159,-1.681,h,.318,1.369,.057,sm);
  if(!(k&1))b(-.144,-1.63,2.28,.288,1.25,.67,tint);
  for(let y of [-1.32,-.749]){
   rod([-1.58,y,2.601],[1.37,y,2.601],.094,edgec,16);
   for(let x of [-.19,.15])rod([x,y,2.601],[x+.06,y,2.601],.129,sm,16)
  }}
 else{
  // An elevated, solid access hatch. Its frame and leaf surround the same
  // opening used by the smoke path and the interactive section.
  const {sill,head,width,route}=s.paths.at(-1),height=head-sill;
  const near=route[0][1]-width/2,far=near+width,mid=(sill+head)/2;
  const open=k&2,paint=open?doorOpenColor:doorClosedColor;
  b(-.1,-2.17,0,.2,4.33,sill,pl);
  b(-.1,-2.17,head,.2,4.33,3.43-head,pl);
  b(-.1,-2.17,sill,.2,near+2.17,height,pl);
  b(-.1,far,sill,.2,2.16-far,height,pl);
  for(const y of [near-.05,far])b(-.124,y,sill,.248,.05,height,paint);
  for(const z of [sill-.05,head])b(-.124,near-.05,z,.248,width+.1,.05,paint);
  if(open){
   b(.105,far-.067,sill+.012,width-.016,.067,height-.024,paint);
   b(width-.09,far-.098,mid-.074,.062,.042,.148,shine)
  }else{
   b(.045,near+.005,sill+.005,.069,width-.01,height-.01,paint);
   b(.115,near+.118,mid-.074,.033,.065,.148,shine)
  }
 }
 }else if(id==='window'){desk3(-4.693,.23);b(-.091,-2.168,0,.182,4.37,.921,pl);b(-.107,-2.16,2.511,.214,4.33,.914,pl);
 for(let y of [-2.017,.03,1.98])b(-.058,y,.875,.11,.13,1.663,tint);
 b(-.131,-2.18,.841,.25,4.241,.112,tint);if(!windowIsOpen(o,a.id>0))b(-.02,-2.038,.954,.068,4.099,1.587,blue);
 if(!(k&2))b(-.334,-2.21,3.231,.515,4.33,.37,edgec)
 }else{
 if(a.id===0){cupboard3(l+.623,1.522);cases3(l+1.779,-.17)}
 if(a.id>0||id==='floors')for(let xx of [l+3.19,l+4.87])b(xx,1.48,0,1.49,.532,.684,sm);
 entrance(0,id==='floors'?levelPassage(o,a.id/2):a.id===0?k&1:k&2,id==='floors'||id==='ordinary'?'bare':'')
 }
 if(a.z+h>=z[z.length-1].z+3.51)b(l,-2.15,3.431,w,4.27,.176,pl)
 }else if(id==='lift'||id==='pipe'){back(a,false);b(r-.097,-2.14,0,.125,4.31,3.6,sm);
 if(id==='lift'){for(let x of [.391,r-.36])b(x,.839,0,.141,.164,3.6,edgec);
 for(let i=0;i<4;i++)post(1.532+i*.22,.326,0,3.6,.041,ink);
 if(a.id===3){b(.557,-.27,.692,2.582,1.694,2.43,sm);b(.704,-.31,.793,2.231,.146,2.163,pl);b(1.798,-.33,.79,.054,.217,2.18,edgec)}
 }else{if(a.id===1)plate(0,r);
 for(let [x,rad] of [[.71,.117],[1.39,.189],[2.08,.148]]){
  vert(x,-.299,0,3.608,rad,edgec,20);for(let h of [.384,2.887])vert(x,-.299,h,.122,rad+.032,sm,16);
  for(let h of [.409,2.912])b(x-.039,-.236,h,.078,1.86,.067,edgec)
 }
 for(let h of [.402,2.906])b(0,1.562,h,w,.113,.093,sm);
 if(a.id===3){
  b(0,-2.16,-.22,.381,4.32,.22,pl);b(2.386,-2.16,-.22,w-2.386,4.32,.22,pl);
  b(.381,.438,-.22,2.005,1.722,.22,pl);b(.381,-2.16,-.22,2.005,1.02,.22,pl);
  b(.064,-2.201,-.221,w-.14,.071,.056,edgec);
  if(o.pipeFloor===false)b(.381,-1.14,-.223,2.005,1.578,.232,tint);
  else for(let x of [.382,2.315])b(x,-1.143,-.02,.074,1.578,.063,edgec)
 }}
 }else if(id==='window'){plate(0,r-1.582);handrail([r-1.62,-2,0],[r-1.62,2,0],7,1.05,edgec);thinRail(.014,r-1.62,-2.043,0,1.052)}
 else if(id==='ordinary') {if(!a.z)stair(a)}else if(a.z<10.7)stair(a);else{back(a,false);plate(0,r)}
 continue}
 if(!a.fuels&&a.label!=='排煙室'){stair(a);continue}
 plate(l,r);back(a,a.fuels&&id!=='bed');
 if(a.id===0)b(l-.087,-2.16,0,.151,4.39,3.39,pl);
 if(id==='bed'){bed3(a.id?2.6:-4.053,.498);cupboard3(a.id?4.218:-2.2,1.371)}
 else if(a.label==='排煙室'){
  for(let z of [3.05,.50]){seg(z>1?'排煙口':'進風口',1);
   b(-.612,1.886,z-.19,1.454,.20,.38,edgec);
   for(let j=0;j<4;j++)b(-.585,1.849,z-.142+j*.084,1.4,.045,.043,pl)
  }
 }
 else if(['inside','special'].includes(id)){cupboard3(l+.211,1.374);cases3(l+1.48,.031);desk3(l+3.71,.28)}
 else{for(let j of [l+1.38,l+3.264,l+5.04])desk3(j,.142);if(a.id===1)for(let j=0;j<2;j++)b(2.659+j*.456,-.277,.814,.411,.45,.073,sm)}
 }
 align();current=0;seg('主題分隔',1);
 if(id==='special'){entrance(-1.86,k&1);entrance(2.08,k&2)}
 if(id==='inside'||id==='area'||id==='vent')entrance(0,k&(id==='vent'?2:1));
 if(id==='low'||id==='bed'){b(-.108,-2.16,0,.216,4.31,k&1?2.491:3.42,sm);
 for(let x of [-6.58,.102]){b(x,-2.19,2.464,6.475,.085,.071,edgec);b(x,.912,2.464,6.475,1.26,.076,pl);for(let p=0;p<6;p++)b(x+.81+p*1.05,.113,2.542,.024,.024,.849,sm)}
 b(-6.583,1.891,3.362,13.117,.321,.132,edgec)}
 if(id==='vent'){b(-4.18,.253,2.802,8.153,.736,.521,sm);for(let i=-4;i<=4;i++)b(i-.053,.215,2.77,.087,.806,.583,edgec);
 for(let x of [-3.704,3.618]){b(x-.451,.21,2.541,.861,.818,.294,sm);b(x-.411,.143,2.541,.768,.121,.186,ink)}
 b(-.444,.092,2.631,.919,.187,.749,tint);b(-.371,.081,2.683,.772,.1,.617,ink);for(let j=0;j<4;j++)b(-.345,.027,2.74+j*.127,.69,.062,k&1?.044:.141,pl)}
 vmap=null;current=-1;o.start=0;o.end=3;
}

const presets=school?bviews():{main:[23.5,6,.84,0,8.846,55.4],doll:[23,8,0,.6,5.216,40.6],split:[29,14,0,.71,7.98,40.02],exterior:[28,14,.814,0,8.914,55.3],floor:[34,19,0,.69,FL(max(0,only))+1.04,39],door:[38,8,-10.61,-.52,FL(topic===1?0:2)+1.41,11.2]};
if(!school)seaScene();else if(cam==='studio')modelStudio();else{makeTower();let cmap=new Map();for(let g of mo.values())if(!g.name.startsWith('樓梯紙箱 '))for(let i=9;i<g.v.length;i+=10){let c=g.v[i],d=cmap.get(c);if(d==null){let r=c>>16,b=c&255,u=(c>>8)&255,m=Math.round((r*.265+b*.13+u*.605)*.784+46);d=((m-6)<<16)+(m<<8)+Math.min(255,m+2);if(c===doorOpenColor||c===doorClosedColor)d=c;if([0x08746d,0x106f68,0x795395,0x077169,0x389c98,0x457386,0xbc4934].includes(c))d=0x327e79;if([0xd56232,0xb63c2b].includes(c))d=0x596063;cmap.set(c,d)}g.v[i]=d}}
function visible(g,o){
 if(!school){if(cam!=='exterior'&&g.side===1||cam==='exterior'&&g.side===2)return false;if(focus&&g.l!==1)return false}return true}
function axes(yaw,el){let a=pi*yaw/180,t=pi*el/180,h=[Math.cos(a),Math.sin(a),0],eye=[Math.sin(a)*Math.cos(t),-Math.cos(a)*Math.cos(t),Math.sin(t)];return [h,cross(eye,h),eye]}

return {groups:[...mo.values()].filter(g=>g.v.length>0),puffs,visible,V,S,D,unit,cross,dot,axes,presets,baseF,opts:o,view:presets[only>=0&&!school?'floor':cam]||presets.main};}

const hvacNormal=40,hvacLimit=hvacNormal+28;
const allDoorPaths=typeof floorDoors!=='undefined'?floorDoors:require('./model.js').floorDoors;
const floorGates=typeof layerDefects==='function'?layerDefects:require('./model.js').layerDefects;
const N=16,DH=3.6;
const rnames={lab:'實作教室',read:'閱覽區',classroom:'東側教學區',office:'陽臺側鄰戶',open:'一般樓梯',hall:'中央連通走廊',pipe:'管道間',safe:'室內安全梯',outer:'排煙室',inner:'特別安全梯',outdoor:'戶外安全梯',window:'鄰戶外窗',edge:'外牆',low:'牆頂空隙',zone:'區劃門'};
const sources=['lab','read','classroom','office','open','hall','safe','outer','inner','outdoor','pipe'];
const defects=[
 ['lab','一般梯側連通門開著','門關妥'],['open','一般梯直通實作教室','梯口有完整分隔'],['low','分間牆未到頂','牆頂隔斷'],['zone','教室側區劃門開著','區劃門關妥'],
 ['slab','管線穿樓板未封堵','貫穿處完整'],['pipe','管道間維修門開著','維修門關妥'],['duct','風管閘板未關','風管分隔有效'],
 ['safe','室內安全梯門開著','安全梯門關妥'],['outer','排煙室外門開著','排煙室外門關妥'],['inner','排煙室內門開著','排煙室內門關妥'],['outdoor','戶外梯入口敞開','戶外梯入口已分隔'],
 ['window','鄰戶外窗開啟','鄰戶外窗關閉'],['edge','外牆層間縫隙未封','外牆交接完整'],
 ['read','閱覽區與實作教室連通','閱覽區與實作教室分隔'],
 ['stairBlock','戶外梯對外開口遭封堵','戶外梯對外開口暢通'],
 ['fuelOpen','一般樓梯堆放紙箱','一般樓梯已淨空'],['fuelSafe','室內安全梯堆放紙箱','室內安全梯已淨空'],
 ['fuelInner','特別安全梯堆放紙箱','特別安全梯已淨空'],['fuelOutdoor','戶外梯堆放紙箱','戶外梯已淨空']
];
const cases=[
 ['一般梯與垂直煙流','lab',2,'main',85,'lab open','實作教室的煙直接進入一般樓梯','先看起火層，再看上方樓層。煙到達梯間與進入走廊，是兩個不同時刻。','shaft'],
 ['面積區劃與防火門','hall',2,'cut',105,'zone','區劃門連接中央走廊和東側教室','從中央走廊向右看，開關區劃門，觀察東側教室的積煙。','area'],
 ['層間區劃與外牆','office',2,'main',25,'edge','煙沿外牆與樓板的接縫上竄','切換外牆層間縫，觀察上方鄰戶的變化。','edge'],
 ['未到頂的分間牆','lab',2,'wall',44,'low','煙可從牆頂越過分間牆','分間牆只隔到天花板下方。留意天花板內相通的空間。一般分間牆與法定區劃牆須分開認定。','partition'],
 ['管道間與維修門','hall',1,'network',88,'pipe','小小的維修開口可連通多層','觀察煙從走廊進入管道間，再通過上層的維修門。','pipe'],
 ['維修門與走廊','pipe',2,'network',31,'pipe','煙從管道間進入走廊','關閉維修門，觀察走廊的煙流變化。','pipe'],
 ['垂直井道','hall',1,'main',86,'pipe','維修門開口會影響垂直煙流','點選管道間的維修門，觀察上層是否受到煙流影響。','pipe'],
 ['室內安全梯','read',2,'stairs',90,'safe','樓梯間靠牆和門維持分隔','防火門被固定開啟時，閱覽區和梯間相通。改為門關妥，觀察進入梯間的煙流。','safe'],
 ['特別安全梯與排煙室','classroom',3,'specialview',120,'outer inner','教室、排煙室與梯間依序相連','先關內門，觀察煙進入排煙室後的位置。再關外門，對照第一道分隔的作用。','special'],
 ['戶外安全梯','office',3,'special',90,'outdoor','戶外梯每層都要保留對外開口','點對外開口，比較暢通和遭封堵時的煙流。','outdoor'],
 ['外牆、陽臺與防火窗','office',2,'balcony',81,'window edge','煙可能經外窗或樓板邊緣繞行','兩條路徑分別切換。陽臺和上下層窗距都可能影響延燒，不能只看有沒有陽臺。','edge'],
 ['多路徑綜合演練','lab',1,'main',109,'lab open low pipe zone outer inner','同一個起火點，煙可以從數條路徑傳遞','逐一關閉防護缺口。比較樓梯與管道間的垂直煙流。','shaft'],
 ['開口與設備構造特寫','lab',2,'demo',0,'lab window slab duct','同一道區劃牆上的門、窗、管線與風管','逐一切換門、窗、管線和風管。這是構造展示，切回建築剖面可播放煙流。','details'],
 ['直接觀察豎道上升','open',0,'shaft',8,'lab','相同秒數內，直通豎道讓煙跨越多層','在淨空的一般梯內放煙。關上梯間與走廊之間的門，只會限制煙外溢到樓層，不會封住梯間本身。','shaft'],
 ['指定樓層開口','lab',2,'main',93,'lab open','梯間煙流穿過中間樓層，只從開口進入走廊','只有起火層和指定層開口相通。點逐層到達時間，再對比各樓層的梯間與走廊。','shaft'],
 ['從起火到延燒','lab',2,'wall',28,'low','煙先越過分間牆，另一處火源由講師指定','預設在第 24 秒讓閱覽區也起火。這個時間是教學安排，沒有根據煙霧濃度推算引燃。','time']
];
const detailLesson=cases.findIndex(c=>c[3]==='demo'),pairedLesson=14,spreadLesson=15;
function makeDef(s){return Object.fromEntries(s.split(' ').filter(Boolean).map(k=>[k,true]))}
function initial(i=0){let [name,src,f,cam,time,ds]=cases[i];return {variant:'school',line:['main','elev'].includes(cam),lesson:i,src,f,cam,defects:makeDef(ds),time,vh:.8,vv:3.6,scope:i===pairedLesson?'pair':'all',targetFloor:15,secondary:i===spreadLesson?{src:'read',f:2,time:24}:null,labels:true,rate:1,topic:0,bits:15,dry:false}}
const sourcePos={lab:[-16.05,.19],read:[-26.01,.062],classroom:[10.736,.292],office:[30.34,.25],open:[-8.13,-.92],hall:[-.49,-3.27]};
const shaftAbbr=['open','pipe','safe','inner','outdoor','edge','window'];
function compute(o,raw=false){
 const vv=o.vv,vh=o.vh,fl=o.f,ns=[],lookup={},edges=[],starts=[],hkeys=[-3.56,-.5,3.16];
 function add(k,i,x,y,z,rad=1,label=''){
  let obj={id:ns.length,i,k,p:[x,y,i*DH+z],t:Infinity,prev:null,rad,adj:[],label:label||rnames[k]||'走廊'};ns.push(obj);lookup[k+iString(i)]=obj;return obj}
 function iString(i){return '/'+i}
 function node(k,i){return lookup[k+iString(i)]}
 function bridge(a,b,kind='h',both=true,port=null){
 if(!a||!b)return;let [x,y,z]=a.p,dx=b.p[0]-x,dy=b.p[1]-y,dz=b.p[2]-z;
 const crossing=port?.service?(port.sill+port.head)/2:2.13+(port?.rise||0);
 let aperture=port?[port.x,port.y,a.i*DH+crossing]:null;const range=(p,q)=>Math.hypot(...p.map((x,k)=>x-q[k]));let lead=port?range(a.p,aperture):0;let dist=port?lead+range(aperture,b.p):Math.hypot(dx,dy,dz),sec=kind==='v'?dist/vv:dist/vh;
 let pair={a,b,kind,sec,dist,both,port,aperture,fraction:lead/dist};edges.push(pair);a.adj.push([b,sec,pair]);if(both)b.adj.push([a,sec,pair]);
 }
 for(let i=0;i<N;i++){
 let gate=floorGates(o,i),g=(k)=>node(k,i);
 for(let [k,[x,y]]of Object.entries(sourcePos))if(k!=='hall')add(k,i,x,y,2.815,k==='open'?1.43:2.17);
 for(let j=0;j<hkeys.length;j++){let x=hkeys[j];add('h'+j,i,x,-3.27,2.704,.796);if(j)bridge(g('h'+(j-1)),g('h'+j))}
 lookup['hall/'+i]=g('h1');
 for(let [k,x,y,r] of [['safe',-33,.18,1.44],['pipe',-3.965,.28,.819],['outer',18.15,-3.27,1.441],['inner',23.104,-.948,1.436],['outdoor',37.921,-.638,1.191],['low',-22,.04,.724],['edge',29.099,-4.814,.699],['window',32.899,-5.783,1.00]]){
 add(k,i,x,y,k==='low'?3.018:2.716,r)}
 for(const d of allDoorPaths)if(gate[d.key])bridge(g(d.a),g(d.b),'h',true,d);
 if(gate.low){bridge(g('lab'),g('low'));bridge(g('low'),g('read'))}
 // The adjacent opening and the stair entrance are separate paths.
 // Once smoke is outside, closing the window cannot recall the released smoke.
 if(gate.window)bridge(g('office'),g('window'),'outside',true,{key:'window',x:32.899,y:-4.492});
 bridge(g('window'),g('outdoor'),'outside',false,{key:null,x:35.95,y:-5.14,rise:.72});
 if(gate.edge||i+1<N&&floorGates(o,i+1).edge)bridge(g('office'),g('edge'),'outside');
 if(i)for(let k of shaftAbbr){if(['edge','window'].includes(k)&&!gate[k])continue;
 bridge(node(k,i-1),g(k),'v',false)}
 }
 const addStart=(s,f,t)=>{let a=node(s,f);if(!a)return;let time=t+(a.p[2]-DH*f-.515)/vv;a.t=Math.min(a.t,time);starts.push({s,f,t,time,a,p:[a.p[0],a.p[1],DH*f+.515]})};
 addStart(o.src,fl,0);if(o.secondary)addStart(o.secondary.src,o.secondary.f,o.secondary.time);
 if(raw)return {ns,edges,node,starts};
 // Earliest travel time on the pedagogical path graph. There is no heat, CFD, tenability, or descent calculation.
 let queue=starts.map(q=>q.a);
 while(queue.length){
 queue.sort((a,b)=>b.t-a.t);let a=queue.pop();
 for(let [b,s,way]of a.adj){let t=a.t+s;if(t+.0000001<b.t){b.t=t;b.prev=a;queue.push(b)}}}
 let arrivals=Array.from({length:N},(_,i)=>{
 let a=ns.filter(x=>x.i===i&&Number.isFinite(x.t)).sort((a,b)=>a.t-b.t),hall=a.filter(x=>/^h\d/.test(x.k))[0],rooms=a.filter(x=>['lab','office','classroom','read'].includes(x.k))[0],vert=a.filter(x=>shaftAbbr.includes(x.k))[0];
 return {floor:i,first:a[0],hall,rooms,vert}
 });
 let active=ns.filter(x=>Number.isFinite(x.t)).sort((a,b)=>a.t-b.t);
 let connected=edges.filter(e=>isFinite(e.a.t)&&(e.both||e.a.t<e.b.t+.001));
 let spans=connected.filter(e=>e.kind==='v'&&Math.abs(e.a.t+e.sec-e.b.t)<.0001);
 let maxTime=Math.max(40,Math.ceil((Math.max(active.at(-1)?.t||0,o.secondary?.time||0)+8)/10)*10);
 return {ns,active,edges:connected,node,starts,arrivals,spans,maxTime,at(t){
 let top=1+fl,entry=Infinity,now=[],highest=null;
 for(let a of active){if(a.t>t)break;now.push(a);if(a.i+1>top)top=a.i+1}
 let lead=spans.filter(q=>q.a.t<=t&&q.b.t>t).sort((a,b)=>b.a.i-a.a.i||a.a.t-b.a.t)[0];
 for(let a of spans){entry=Math.min(entry,a.a.t);if(a.a.t>t)continue;let z=a.a.p[2]+Math.min(a.dist,(t-a.a.t)*vv);if(!highest||z>highest.z)highest={z,k:a.a.k,a}}
 return {top,entry,highest,lead,now,rooms:now.filter(x=>['read','lab','office','classroom'].includes(x.k)).length,levels:new Set(now.map(x=>x.i))}}};
}

const texts={
area:['面積區劃與防火門','第 75、76、79、79-1、83 條','同一層內分小區。牆、該處樓板及開口上的防火設備要共同形成分隔。開關走廊區劃門，觀察煙能否進入相鄰空間。','防火構造建築物總樓地板面積達 1,500 m² 時，一般依每 1,500 m² 區劃，牆及防火設備至少 1 小時，設備另須 1 小時阻熱性。有效自動滅火設備涵蓋的部分，得扣除該部分面積的一半。','D-3、D-4 教室、體育館等，只有列舉用途中無法分隔的部分，依第 79-1 條自成合格區劃，才可適用例外。第 11 層以上另依第 83 條。'],
slab:['層間區劃','第 79-3、85 條','把同一處樓板翻到上一層來看。樓板要連續，管線開孔也要與樓板一起提供所需的防火性能。','連跨多層而不能逐層分隔的垂直空間，改按第 79-2 條檢討。外牆與樓板邊緣的交接也要連續。'],
shaft:['垂直區劃與豎道','第 79-2、97、241、242 條','樓梯、昇降機道和管道間可能跨越多個樓層。先辨認火煙怎麼進去，再看上層有哪些開口讓煙離開豎道。','防火構造建築物的安全梯間、挑空、昇降階梯間、昇降機道、垂直管道間等，原則上以至少 1 小時的牆與防火設備配合該處防火構造樓板分隔。第 79-2 條對部分挑空等另有條件。','本模型刻意把不同形式的樓梯並置。法規要求的高層建築物至少要有兩座位在不同平面位置的特別安全梯，排煙室不得共用。通達 50 公尺以上或 16 層以上的直通樓梯應為特別安全梯。整棟敞開的一般梯用於示範風險。'],
partition:['分間牆與牆頂空隙','第 86、87 條','分間牆只做到天花板時，煙可能沿上方空隙進入鄰室。','D 類區劃內的分間牆依第 86 條第 1 項第 2 款採不燃材料，該款另有門窗但書。未到頂示範煙流繞行，是否違反法令應依牆的用途、圖說及適用條文判定。無窗戶居室另看第 87 條。'],
pipe:['管道間、維修門與管線貫穿','第 79-2、85 條','管道間的門和管線周邊是兩條不同的路徑。先把門關好，再檢查牆內、樓板邊及追加配線後的孔隙。','先看樓板是否連續。防火構造建築物內，屬第 79 條之 2 第 1 項的垂直貫穿樓板管道間，其維修門須具一小時以上防火時效及遮煙性能。若管道間內的防火構造樓板連續，風管或管線與貫穿部位合成的構造符合第 85 條且未形成樓板缺口，四周牆壁及維修門得免適用第 79 條之 2 第 1 項。依內政部營建署 111 年 7 月 12 日營署建管字第 1111144557 號函，請核對核准圖說與現場貫穿構造。'],
duct:['風管穿越區劃','第 85 條','風管內和風管周圍都可能成為繞行路徑。先辨認管內閘板，再追查周邊貫穿構造。','區劃牆或樓板被風管貫穿時，在貫穿處任一側的風管內設防火閘門或閘板，與貫穿處組成的構造應具至少 1 小時防火時效。防火、阻熱與遮煙要分別核對。本例為冷氣風管，依建築設備編第 94 條以正常運轉最高溫加 28°C 作為感溫作動條件。排煙室的進排風管另須核對《各類場所消防安全設備設置標準》第 189 條及其適用條件。'],
lift:['電梯井與昇降機間','第 79-2、242 條','井內有煙和樓層走廊有煙是兩件事。先看井道是否通到上層，再看上層的門廳能否分隔。','昇降機道開口防火設備原則上須具遮煙性能。有併同區劃的昇降機間時，按第 79-2 條第 2 項核對其入口條件。高層建築物另須核對第 242 條的昇降機間、出入口及連接走廊區劃。'],
safe:['室內安全梯','第 97 條第 1 款','看樓梯之前，先看人進入樓梯間要經過的那道門。若有門止或門扇無法關妥，區劃就留下通道。','室內安全梯出入口的防火門要有至少 1 小時防火時效、半小時阻熱性及遮煙性能，不設門檻，寬度至少 90 公分。並須核對梯間牆體、裝修及緊急照明。'],
special:['特別安全梯','第 97 條第 3 款、第 241 條','室內先進入排煙室或陽臺，再進樓梯間。兩個開口的要求不同。本例採機械進排風。上方排煙、下方進風，煙量變化以簡化混合模型示意。','由室內到陽臺或排煙室，防火門至少 1 小時防火時效及半小時阻熱性。由排煙室或陽臺進入梯間，防火門至少半小時防火時效。避難層出入口等另依規定核對。','高層建築的特別安全梯及與其連接的走廊，須再看第 241 條。示範中將兩道門分開操作，以辨認哪一段受到煙影響。'],
outdoor:['戶外安全梯','第 97 條第 1 項第 2 款','每層應保留一處淨空至少 2 m² 的對外開口，不計窗戶，也不能把數個小開口相加。此例為 1.25 × 1.60 m。封板是缺失示範，會阻礙該處自然散煙。梯間入口防火門與鄰戶外窗另行檢查。','一般與建築開口保持 2 公尺以上。面積不超過 1 m² 且有半小時以上防火設備的開口有例外。入口防火門原則為 1 小時以上防火時效及半小時以上阻熱性，另有室外走廊連接的例外。模型只比較相對煙量，未模擬風向、風壓或實際自然排煙量。'],
edge:['防火窗、外牆與陽臺','第 76、79、79-3、79-4、110 條','火煙可能從開口繞到外牆，再影響上層。區劃牆接外牆要看水平方向，樓板邊接外牆則看垂直方向。','依第 79、79-3 條，原則突出外牆面至少 50 公分。若採免突出方式，交接處的外牆長度或高度至少 90 公分，並具相應的同等以上防火時效。帷幕牆也須檢討交接。','防火窗須核對整組構造及性能。外牆另須檢查第 79-4 條與防火間隔等適用要求。畫面以連通路徑示意，未計風向、外部羽流、火焰輻射或玻璃破裂時機。'],
details:['防火門窗及其他開口','第 75、76、85 條','常時關閉式防火門不可裝門止，免用鑰匙即可開啟，人通過後可自行關閉。常時開放式防火門需有火災時能自動關閉的機制，平時能隨時關閉。','門扇、框、五金、嵌裝玻璃與配件都屬門窗組件。防火捲門也需依規定附設防火門。區劃開口用何種防護，須依各條文與核准資料判斷。','從防火區劃接到防火時效時，可以問自己要查的是遮焰、阻熱、承載，還是另外要求的遮煙。構件試驗的分鐘數不能換算成安全避難倒數。'],
high:['樓層與構造的差別','第 80 至 84-1、241、242 條','第 11 層以上除檢討垂直區劃外，依第 83 條，樓地板面積超過 100 m² 原則按每 100 m² 檢討。牆面自地板 1.2 公尺以上及天花板均耐燃一級時，可依 200 m²。室內牆面及天花板含底材均耐燃一級時，可依 500 m²。H-2、有效自動滅火設備及阻熱性另核對各款。','非防火構造另依主要構造材料檢討。第 80 條的不燃材料情形原則每 1,000 m²， 第 81 條木造等可燃材料情形原則每 500 m²，並有牆體、突出、開口等規定。第 82 條另有特定用途例外，第 84、84-1 條另涉及連棟、外牆及屋頂。'],
time:['從煙流回到避難時間','建築物防火避難安全性能驗證技術手冊','避難目標是讓人員完成避難所需的時間小於環境變得危險前可用的時間。防火區劃有助於延後其他空間受到火煙影響的時間。','人員需要的避難時間包括察覺、反應、移動等。可用時間要按能見度、熱、毒性等適用條件評估。本模型只標路徑和煙前緣，不給出任何空間的安全可用秒數。']
};
const refsList=[
 ['內政部營建署 111 年 7 月 12 日函　設有樓板的管道間如何區劃','https://www.nlma.gov.tw/ch/titlelist/interpcomp/16526'],
 ['各類場所消防安全設備設置標準第 189 條　排煙室','https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0120029&flno=189'],
 ['內政部建築研究所　建築材料著火性及燃燒性之研究','https://ws.moi.gov.tw/Download.ashx?n=Y29tcGxldGUucGRm&u=LzAwMS9VcGxvYWQvT2xkRmlsZV9BYnJpX0dvdi9yZXNlYXJjaC8yMDQyLzE0NDc5MzAwNzcxLnBkZg%3D%3D#page=9'],
 ['國土署　戶外安全梯各層對外開口及最低層位置','https://www.nlma.gov.tw/ch/titlelist/interpcomp/17537'],
 ['內政部　戶外安全梯單一開口淨空面積','https://www.nlma.gov.tw/ch/titlelist/interpcomp/12615'],
 ['內政部國土署　戶外安全梯與鄰近開口的距離','https://www.nlma.gov.tw/ch/titlelist/interpcomp/12610'],
 ...(typeof evidence==='undefined'?require('./seminar').evidence:evidence).map(x=>[x[0],x[1]]),
 ['美國消防署　火災動力學，煙層內著火與閃燃','https://apps.usfa.fema.gov/ax/sm/sm_r0204.pdf#page=61'],
 ['內政部建築研究所，區劃開口部防火技術創新與應用研究，圖 2-2','https://ws.moi.gov.tw/Download.ashx?n=Y29tcGxldGUucGRm&u=LzAwMS9VcGxvYWQvT2xkRmlsZV9BYnJpX0dvdi9yZXNlYXJjaC8yMjk1LzE0NDc5MzAxMzMxLnBkZg%3D%3D#page=26'],
 ['《建築技術規則》建築設計施工編現行條文','https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=D0070115'],
 ['基隆市消防局，居家防火與逃生常識','https://www.klfd.klcg.gov.tw/tw/klfd1/2097-106529.html'],
 ['內政部建築研究所，建築物防火避難安全性能驗證技術手冊','https://www.abri.gov.tw/News_Content_Table.aspx?n=862&s=39628&sms=9511'],
 ['階梯間開窗條件影響煙流的實驗及數值研究','https://www.sciencedirect.com/science/article/pii/S1290072919320666'],
 ['《船舶艙區劃分規則》第 26 至 28 條','https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=K0070012'],
 ['芝加哥天使聖母學校火災，1959 年 NFPA 調查報告重刊','https://olafire.com/NFPAReport.asp']
];
const boats=[
 ['三種區劃一起看','main',15,'同一處進水，分隔決定水能走多遠','左上供水管破裂。試著只封住甲板開口，再關同層水密門，觀察中間樓梯與底層的變化。','area'],
 ['面積區劃','doll',1,'同一層用艙壁分小區，開口由水密門保護','底層船殼破損。艙壁上的門打開，水便從第一艙流到第二艙。','area'],
 ['層間區劃','doll',2,'甲板開口讓水流到下一層','上層供水管破損。上方甲板有開口，水才能流到中層。對應校舍樓板周邊與穿孔的連續性。','slab'],
 ['豎道區劃','doll',4,'跨三層的樓梯讓不同樓層相通','比較梯間入口和下端出口。船中的水往下流，建築物受熱的煙常往上竄。','shaft'],
 ['乾艙與拆層','split',0,'三層甲板、十二個艙室和一座共用梯間','在拆層視角先找三片甲板和中間的樓梯。切回全船，再看進水路徑。','shaft']
];
const optsBoat=[['同層水密門開啟','同層水密門關妥'],['上層甲板開口未封','上層甲板完整'],['梯間上、下通道開啟','梯間端部已分隔'],['底層右側水密門開啟','底層右側水密門關妥']];
const camOpts={main:'全棟剖面',elev:'正面樓層',shaft:'垂直豎道',cut:'鄰近三層',floor:'單層俯視',stairs:'一般梯及室內安全梯',wall:'未到頂的牆',network:'管道間與維修門',plant:'維修門特寫',doorview:'走廊區劃門',special:'特別安全梯及戶外梯',specialview:'排煙室特寫',balcony:'陽臺與鄰戶外窗',exterior:'外觀透視',roof:'屋頂設備',demo:'開口構造特寫'};
const bCam={main:'整船剖面',doll:'移開上層建築',split:'分層拆解',floor2:'上層甲板',floor1:'中層甲板',floor0:'底層甲板',door:'門洞特寫',exterior:'船身外觀'};

function prepareGeometry(m){
 for(let g of m.groups){if(g.calc)continue;
 let raw=g.v,colors=new Uint32Array(raw.length/10),data=new Float32Array(raw.length);
 let xl=Infinity,yl=Infinity,zl=Infinity,xh=-Infinity,yh=-Infinity,zh=-Infinity;
 data.set(raw);
 for(let i=0;i<raw.length;i+=10){
 // Bound the actual Float32 coordinates used by the projector.
 for(let j=i;j<i+9;j+=3){
   const X=data[j],Y=data[j+1],Z=data[j+2];
   xl=Math.min(xl,X);xh=Math.max(xh,X);
   yl=Math.min(yl,Y);yh=Math.max(yh,Y);
   zl=Math.min(zl,Z);zh=Math.max(zh,Z)
 }
 let a=raw[i+3]-raw[i],b=raw[i+4]-raw[i+1],d=raw[i+5]-raw[i+2],e=raw[i+6]-raw[i],l=raw[i+7]-raw[i+1],h=raw[i+8]-raw[i+2];
 let x=b*h-d*l,y=d*e-a*h,z=a*l-b*e,t=1/(Math.sqrt(x*x+y*y+z*z)||1);
 x*=t;y*=t;z*=t;
 let f=.859+.139*z+.046*x+.117*Math.max(-y,0)+.092*Math.max(-.35*x-.5*y+.793*z,0);
 if(m.opts.variant==='school'&&m.opts.cam!=='exterior'){f*=1-.079*Math.max(0,Math.min(1,(raw[i+1]+1.94)/6.2))}
 let col=raw[i+9];
 colors[i/10]=(255<<24)+(Math.min(255,(f*(col&255)+.5)|0)<<16)+(Math.min(255,(f*(col>>8&255)+.5)|0)<<8)+Math.min(255,(f*(col>>16)+.5)|0)
 }
 g.calc=data;g.colors=colors;
 g.bounds={cx:(xl+xh)/2,cy:(yl+yh)/2,cz:(zl+zh)/2,rx:(xh-xl)/2,ry:(yh-yl)/2,rz:(zh-zl)/2}
 }}
function raster(m,o,view,w,h,textures,arr){if(!m.groups[m.groups.length-1].calc)prepareGeometry(m);
 const [r,u,d]=m.axes(view[0],view[1]),c=view.slice(2,5),s=w/view[5],ox=w*.5-m.dot(c,r)*s,oy=h*.5+m.dot(c,u)*s;
 // The caller may retain this depth buffer for smoke occlusion or a comparison pane.
 const px=new Uint32Array(arr.buffer,arr.byteOffset,w*h);px.fill(0xffffffff);const zbuf=new Float32Array(w*h);zbuf.fill(-100);
 const x1=r[0]*s,x2=r[1]*s,y1=-u[0]*s,y2=-u[1]*s,y3=-u[2]*s;
 for(const g of m.groups){
 if(!m.visible(g,o))continue;
 // Orthographic projection of a box is bounded by centre +/- the
 // absolute projected half-extents. Keep a pixel border for rounding.
 const box=g.bounds;
 const cx=box.cx*x1+box.cy*x2+ox,rx=box.rx*Math.abs(x1)+box.ry*Math.abs(x2);
 if(cx+rx < -1 || cx-rx > w)continue;
 const cy=box.cx*y1+box.cy*y2+box.cz*y3+oy,ry=box.rx*Math.abs(y1)+box.ry*Math.abs(y2)+box.rz*Math.abs(y3);
 if(cy+ry < -1 || cy-ry > h)continue;
 const v=g.calc,colors=g.colors;
 for(let n=0,ii=0;n<v.length;n+=10,ii++){
 // At small scales many thin details cover no pixel centre. Delay
 // the other coordinate and depth transforms until each test passes.
 const X=v[n],Y=v[n+1],X1=v[n+3],Y1=v[n+4],X2=v[n+6],Y2=v[n+7];
 const A=X*x1+Y*x2+ox,E=X1*x1+Y1*x2+ox,I=X2*x1+Y2*x2+ox;
 const x0=Math.max(Math.ceil(Math.min(A,E,I)),0),xm=Math.min(Math.max(A,E,I)|0,w-1);
 if(xm<x0)continue;
 const Z=v[n+2],Z1=v[n+5],Z2=v[n+8];
 const B=X*y1+Y*y2+Z*y3+oy,F=X1*y1+Y1*y2+Z1*y3+oy,J=X2*y1+Y2*y2+Z2*y3+oy;
 const y0=Math.max(Math.ceil(Math.min(B,F,J)),0),ym=Math.min(Math.max(B,F,J)|0,h-1);
 if(ym<y0)continue;
 let ux=E-A,uy=F-B,vx=I-A,vy=J-B,denom=ux*vy-uy*vx;
 if(Math.abs(denom)<.0001)continue;
 let qx=vy/denom,qy=-vx/denom,tx=-uy/denom,ty=ux/denom;
 let wb=(x0-A)*qx+(y0-B)*qy,wc=(x0-A)*tx+(y0-B)*ty;
 const C=X*d[0]+Y*d[1]+Z*d[2],G=X1*d[0]+Y1*d[1]+Z1*d[2],K=X2*d[0]+Y2*d[1]+Z2*d[2];
 const du=G-C,dv=K-C,col=colors[ii];
 for(let yy=y0;yy<=ym;yy++,wb+=qy,wc+=ty){
 let k=yy*w+x0,t=wb,j=wc;
 for(let xx=x0;xx<=xm;xx++,k++,t+=qx,j+=tx){
 if(t<-.00002||j<-.00002||t+j>1.00002)continue;
 let z=C+t*du+j*dv;
 if(z>zbuf[k]){zbuf[k]=z;px[k]=col}
 }}
 }}
 return zbuf
}

const col={ink:'#102f44',line:'#647982',sea:'#006d66',hot:'#bc3b10',water:'#006e9a',amber:'#98600a',purple:'#65478c'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),sl=s=>s==null?'—':Number(s).toFixed(1),toSec=s=>s==null?'未連通':sl(s)+' 秒';
const chinese='"PingFang TC","Microsoft JhengHei","Heiti TC",sans-serif';
const roundAt=(v,n=1)=>Math.round(v*10**n)/10**n;
const viewRatios={main:.82,elev:.818,exterior:.851,cut:.308,stairs:.553,special:.554,network:.565,shaft:1.682,balcony:.751,floor:.414,wall:.551,plant:.555,demo:.531,doorview:.586,specialview:.485,ventview:.566,roof:.419};
function ratioFor(o){if(o.cam==='stairs'&&['safe','read','lab','open'].includes(o.src))return .715;if(o.cam==="studio")return plan(o).ratio;return o.variant==='ship'?({main:.448,exterior:.521,split:.529,doll:.419,door:.551}[o.cam]||.354):viewRatios[o.cam]||.82}
const isV=k=>shaftAbbr.includes(k);
function shotFor(o,shots){if(o.variant==="school")return null;if(o.valves!=null||o.wetSource!=null||o.dry&&o.bits)return null;if(o.gateRows&&Object.keys(o.gateRows).length)return null;if(o.variant==='school'&&o.scope&&o.scope!=='all'&&o.cam!=='demo')return null;
 let test=o.variant==='school'?(d=>d.variant==='school'&&d.cam===o.cam&&(o.cam==='demo'||o.cam==='exterior'||d.f===o.f)&&Object.keys(d.defects||{}).filter(k=>d.defects[k]).sort().join(',')===Object.keys(o.defects).filter(k=>o.defects[k]).sort().join(',')):(d=>d.variant!=='school'&&d.cam===o.cam&&!!d.dry===!!o.dry&&(o.dry||(d.bits===o.bits&&d.topic===o.topic)));
 return shots.find(test)?.name
}
function camera(m,o,cameraState,w,h){
 let v=[...(cameraState.view||m.view)],ra=ratioFor(o),overview=['main','exterior','elev','shaft'].includes(o.cam);
 let label=o.labels&&!cameraState.moved&&cameraState.scale<=1.041&&Math.abs(cameraState.panX)<.045&&Math.abs(cameraState.panY)<.045;
 let ft=Math.min(w*.029,h*.041),side=(o.labels&&o.variant==='school'&&overview?Math.min(w*.082,h*.077):0);
 let available=h-(o.cam==='studio'&&o.unit===14?h*.035:o.labels?ft*(overview?3.89:4.85):h*.012);
 let board=Math.min(w-side*2,available/ra)*cameraState.scale;
 let ww=board,hh=board*ra,dx=w/2+cameraState.panX*w,dy=h/2+cameraState.panY*w;
 let sc=board/v[5];v[5]=w/sc;
 let [r,u,d]=m.axes(v[0],v[1]);for(let k=0;k<3;k++)v[k+2]+=(-r[k]*cameraState.panX+u[k]*cameraState.panY)*v[5];
 let center=v.slice(2,5);
 const project=p=>{let y=m.D(p,center);return [w*.5+m.dot(y,r)*sc,h*.5-m.dot(y,u)*sc,m.dot(y,d)]};
 return {project,v,sc,w,h,ft,side,ww,hh,dx,dy,label};
}
function emptyCamera(){return {scale:1,panX:0,panY:0,view:null,moved:false}}
function background(canvas,m,o,cs,w,h,img,fast=false){
 let f=camera(m,o,cs,w,h),g=canvas.getContext('2d');if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 let {ww,hh,dx,dy,v}=f;
 let occlude=o.variant==='school'&&!['demo','roof'].includes(o.cam),Z;
 if(!cs.moved&&img&&img.complete&&img.naturalWidth>0){
 let ah=ww*img.naturalHeight/img.naturalWidth;g.fillStyle='#fff';g.fillRect(0,0,w,h);g.imageSmoothingQuality='high';g.drawImage(img,dx-ww/2,dy-ah/2,ww,ah);if(occlude)Z=raster(m,o,v,w,h,null,new Uint8ClampedArray(w*h*4))}
 else{let frame=g.createImageData(w,h);Z=raster(m,o,v,w,h,null,frame.data);g.putImageData(frame,0,0)}
 if(occlude)prepareSight(f,m,Z);
 return f;
}
function trace(g,x1,y1,x2,y2,w,cl){g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.lineWidth=w;g.strokeStyle=cl;g.stroke()}
function dotOn(g,x,y,r,cl){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=cl;g.fill()}
function printOn(g,t,x,y,size,c,align='center',wt=700,w=2000,outline=true){
 g.save();g.font=(wt>=650?'bold ':'normal ')+Math.round(size*10)/10+'px '+chinese;g.textAlign=align;g.textBaseline='middle';g.lineJoin='round';if(outline){g.lineWidth=size*.211;g.strokeStyle='#fff';g.strokeText(t,x,y,w)}
 g.fillStyle=c;g.fillText(t,x,y,w);g.restore()
}
function annotations(o){
 if(o.cam==='studio')return plan(o).labels;
 let ship=o.variant==='ship',f=o.f*3.6,c=o.cam,K=col;
 if(ship){
 let z=o.topic===1?0:7.08,wet=isFlooding(o);
 if(c==='exterior')return [[],[]];
 if(c==='door')return [[['水密艙壁',[-10.62,-3.22,z+2.15],K.amber]],[[(o.bits&1)?'門洞敞開':'水密門關妥',[-10.32,-1.68,z+1.25],K.hot]]];
 if(c.startsWith('floor')){let z=+c.at(-1)*3.54;return [[['左側艙室',[-14,1,z+1]],['中央梯間',[0,-1,z+1]],['右側艙室',[13.6,1,z+1]]],[['水密門',[-10.37,-1.69,z+1.41]],['艙壁',[10.62,-3.14,z+1.71]]]]}
 let top=c==='split'?11.82:7.08;
 if(o.topic===1)return [[[wet?'船殼破口':'破口封閉',[-17.45,4,1.87],K.water],['分隔艙壁',[-10.62,-3.211,2.49],K.amber]],[[o.bits&1?'門洞敞開':'水密門關妥',[-10.32,-1.67,1.345],K.hot],[o.affected?.includes(1)?'隔艙進水':'隔艙乾燥',[-5.7,-2.25,o.bits?.57:.06],K.water]]];
 if(o.topic===2)return [[[wet?'上層進水':'停止進水',[-17.42,4,top+1.82],K.water],['甲板開口',[-15.07,-1.45,top],K.hot]],[[o.affected?.includes(10)?'水流到下一層':'下層乾燥',[-14.20,-2.32,top/2+.29],K.water],['完整甲板',[-6.53,-3.11,top/2-.18],K.sea]]];
 if(o.topic===3)return [[[wet?'上層進水':'停止進水',[-8.57,4,top+1.85],K.water],['梯間入口',[-2.53,-1.72,top+1.34],K.purple]],[['跨層梯間',[-.83,-.61,2.77],K.purple],[o.affected?.includes(3)?'底層相鄰艙進水':'底層相鄰艙乾燥',[7.41,-1.91,.53],K.water]]];
 return [[[wet?'上層進水':'停止進水',[-17.39,4,top+1.84],K.water],['同層艙壁',[-10.62,-3.25,top+2.44],K.amber],['跨層梯間',[.02,-1.179,top-.48],K.purple]],[['分層甲板',[-15.125,-2.433,top-.163],K.water],['水密門',[-10.294,-1.55,1.27],K.hot],['右側水密門',[10.62,-3.19,1.34],K.hot]]]
 }
 K={ink:'#293d40',purple:'#33484c',hot:'#293d40',sea:'#166960',amber:'#405154',water:'#364b51'};let p=(x,y,z)=>[x,y,f+z];
 if(c==='demo')return [[['防火門與門弓器',[-5.04,-.186,2.628],K.sea],['風管防火閘門',[detailDuct.x,detailDuct.y,detailDuct.z],K.sea]],[['固定式防火窗',[-1.639,-.033,1.586],K.water],['管線與貫穿部位',[1.94,-.235,1.312],K.hot]]];
 if(c==='shaft')return [[['一般樓梯',[-8,0,56]],['中央連通走廊',[3.09,-3.27,55]]],[['管道間',[-3.547,.041,1.4]]]];
 if(c==='wall')return [[['分間牆頂',p(-22,-2,o.defects.low?2.265:3.32),K.amber]],[['閱覽區',p(-26.1,1,.899)],['實作教室',p(-18.84,.335,.725)]]];
 if(c==='doorview')return [[['區劃牆',p(5.738,-4.377,2.974),K.hot]],[['走廊防火門',p(5.804,-3.338,1.32),K.sea]]];
 if(c==='specialview')return [[['教室',p(11.7,2.4,1.01)],['排煙室',p(18,1.03,2.27),K.purple],['樓梯間',p(23.31,.411,1.743),K.sea]],[['第一道門',p(15.9,-3.27,1.34),K.sea],['第二道門',p(20.4,-3.27,1.34),K.purple]]];
 if(c==='stairs'&&['safe','read'].includes(o.src))return [[['室內安全梯',p(-34.6,-2,(Math.min(o.f,13)+2-o.f)*DH+1.93),K.sea],['閱覽區',p(-24.8,1,(Math.min(o.f,13)+2-o.f)*DH+2.64)]],[['安全梯門',p(-30,-3.3,1.03)]]];
 if(c==='stairs'&&['lab','open'].includes(o.src))return [[['實作教室',p(-16.34,.8,(Math.min(o.f,13)+2-o.f)*DH+2.58)],['一般樓梯',p(-8.4,-1.65,(Math.min(o.f,13)+2-o.f)*DH+2.12),K.sea]],[['一般梯入口',p(-11,-3.3,1.03)]]];
 if(c==='stairs')return [[['室內安全梯',p(-34.997,-2,1.48),K.sea],['分間牆頂',p(-22,-2,o.defects.low?2.265:3.32),K.amber]],[['閱覽區',p(-26.1,1,.899)],['實作教室',p(-16.546,.566,.649)],['一般樓梯',p(-8.495,-1.5,.887),K.hot]]];
 if(c==='network'||c==='plant'||c==='ventview'||c==='doorview')return [[['管道間',p(-3.714,.895,2.45),K.sea],['區劃牆',p(5.715,-4.511,2.929),K.hot]],[['維修門',p(-2,-1.12,1.45)],['中央連通走廊',p(2.9,-3.27,1.452),K.water],['防火門',p(5.804,-3.33,1.264),K.hot]]];
 if(c==='special'||c==='specialview')return [[['排煙室',p(18.26,.804,2.37),K.purple],['特別安全梯',p(23.572,1.16,1.79),K.purple],['戶外安全梯',p(38.217,-1.212,1.85)]],[['第一道門',p(15.9,-3.27,1.34),K.sea],['第二道門',p(20.4,-3.27,1.34),K.sea],['鄰戶外窗',p(32.899,-4.492,1.81),K.water]]];
 if(c==='balcony'){
  const {x,y,head,sill}=stairAirOpening,blocked=floorGates(o,o.f).stairBlock;
  return [[['鄰戶外窗',p(32.899,-4.492,1.81)],['戶外安全梯',p(37.86,-.72,2.45)],
   [blocked?'對外開口遭封堵':'對外開口 ≥ 2 m²',p(x+.11,y,(head+sill)/2),blocked?col.hot:col.sea]],
   [['陽臺',p(30.021,-6.733,.286),K.sea],['梯間防火門',p(34.8,-3.27,1.22),floorGates(o,o.f).outdoor?col.hot:col.sea]]]
 }
 if(c==='main'||c==='elev')return [[['室內安全梯',[-33,-1,55]],['一般樓梯',[-8.12,.48,55]],['特別安全梯',[22.998,-1,55]],['戶外梯',[38.04,-1.14,55]]],[['管道間',[-3.655,-.08,1.3]],['排煙室',[17.456,-1.093,1.2]],['鄰戶外窗',p(32.899,-4.492,1.81)]]];
 if(c==='exterior'||c==='roof')return [[['屋頂水箱',[-26,1,59.76]],['機房',[.3,-2.47,59.199]],['空調設備',[22.16,.61,58.72]]],[['外牆',[-21.35,-4.716,2.03]],['陽臺',[30,-6.59,1.351]]]];
 let top=c==='main'||c==='elev'?55:f+2.835,low=c==='main'||c==='elev'?1.2:f+.35;
 return [[['室內安全梯',[-33,-1,top],K.sea],['一般樓梯',[-8.12,.48,top],K.hot],['特別安全梯',[22.998,-1,top],K.purple],['戶外梯',[38.04,-1.14,top],K.sea]],[['分間牆',[-22,-2,low+.6],K.amber],['管道間',[-3.655,-.08,low+.49],K.sea],['區劃門',[5.764,-3.23,low+.54],K.hot],['排煙室',[17.456,-1.093,low+.338],K.purple],['鄰戶外窗',p(32.899,-4.492,1.81),K.sea]]];
}
function airDuctLabel(g,x,y,size,width){
 const target=typeof hvacLimit==='number'?hvacLimit:68;
 printOn(g,'冷氣風管 '+target+'°C 關閉',x,y,size,'#134558','center',730,width);
}
function drawMarks(g,o,f){
 let {w,h,ft,project,dx,dy,ww,hh}=f;g.save();g.lineJoin='round';g.lineCap='round';
 f.gateLabels=[];
 for(let [side,items] of annotations(o).entries()){
 let y=side?Math.min(h-.6*ft,dy+hh/2+1.19*ft):Math.max(.61*ft,dy-hh/2-1.19*ft);
 let tap=items.map(([text,p,color])=>[text,project(p),color||col.ink]).filter(([t,[x,y]])=>x>w*.018&&x<w*.982&&y>ft*1.16&&y<h-ft*1.16);
 let n=tap.length,sz=Math.min(ft,w/(n*5.7)),band=Math.min(w,Math.max(ww*1.083,w*.657));
 for(let [idx,[t,[a,b],cl]] of tap.entries()){
 const doorKey=o.cam==='studio'?({'教室側防火門':1,'梯間側防火門':2,'入口防火門':1,'梯間防火門':1,'上層維修門':2,'區劃門':o.unit===6?2:1})[t]:({'安全梯門':'safe','一般梯入口':'open','第一道門':'outer','第二道門':'inner','維修門':'pipe','走廊防火門':'zone','防火門':'zone','防火門與門弓器':'lab','區劃門':'zone','鄰戶外窗':'window','風管閘門':'duct','風管防火閘門':'duct'})[t];
 if(doorKey==='duct')cl='#134558';
 else if(doorKey&&o.variant!=='ship')cl=gateUnit(o,doorKey,o.f).shut?'#b84904':'#006d72';
 let x=w*.5+band*((idx+.5)/n-.5);
 if(x<sz*t.length*.5)x=sz*t.length*.5;
 let ty=y+(side?-1:1)*sz*.672,yy=y+(side?-1:1)*sz*1.432;
 for(let side of [0,1]){g.strokeStyle=side?cl:'#ffffff';g.lineWidth=sz*(side?.075:.19);g.beginPath();g.moveTo(a,b);g.lineTo(x,yy);g.lineTo(x,ty);g.stroke();if(!/門|梯口/.test(t))dotOn(g,a,b,(side?.132:.208)*sz,side?cl:'#fff')}
 const duct=doorKey==='duct',width=band/n-.37*sz;
 f.gateLabels.push({t,x,y,sz,tip:[a,b],width:Math.min(sz*(duct?9:t.length),width)});
 if(duct)airDuctLabel(g,x,y,sz*.86,width);else printOn(g,t,x,y,sz,cl,'center',720,width);
 }}
 g.restore()
}
// Stratified smoke stops at the wall and follows the same layer-height
// and soot samples in both views. The moving shaft jet is drawn separately.
function towerLayers(g,f,G,o,t,m,tex,mist){
 if(!G.flow?.sample)return;
 const lo=m.opts.start??0,hi=m.opts.end??15;
 for(const n of G.active){
  if(n.t>t)break;
  const a=n.bin;
  if(n.i<lo||n.i>hi||a.jet||a.outside||o.cam==='specialview'&&(n.p[0]<5.72||n.p[0]>26.4))continue;
  const layer=G.flow.sample(a,t),geo=a.geo,H=a.H;
  if(layer.c<.001||layer.opacity<.002)continue;
  const z=geo.z+H,depth=H*layer.c;
  // Do not draw a stationary curtain over a moving plume. Storage becomes
  // visible when smoke gathers under the roof, or the next flight is full.
  if(a.shaft&&depth<.075)continue;
  const seed=a.fire&&t>=a.fire.t?a.fire.p[0]:n.p[0],extent=.35+Math.max(0,t-n.t)*o.vh;
  const l=Math.max(geo.l,seed-extent),r=Math.min(geo.r,seed+extent);
  if(l>=r)continue;
  const opacity=layer.opacity*(a.shaft?clamp((depth-.075)*4,0,.87):1);
  if(mist){
   mist.fill(geo,l,r,H,depth,opacity,{seed,shaft:a.shaft});continue
  }
  if(!f.line)continue;
  const [x,y]=f.project([l,0,z]),[x1,y1]=f.project([r,0,z-depth]);
  if(x1<0||x>f.w||y>f.h||y1<0)continue;
  const d=y1-y,sc=f.sc;
  g.save();g.beginPath();g.rect(x,y,x1-x,d);g.clip();
  const tint=g.createLinearGradient(x,y,x,y1);
  tint.addColorStop(0,'#1a232a');tint.addColorStop(.78,'#35424b');tint.addColorStop(1,'#8b9498');
  g.fillStyle=tint;g.globalAlpha=opacity*.79;g.fillRect(x,y,x1-x,d);
  // Billows turn outwards on either side of the source, without crossing
  // the layer base. Use world coordinates so zoom never changes the flow.
  const width=r-l,num=Math.max(4,Math.ceil(width/.51));
  for(let i=0;i<num;i++){
   const phase=t*.8+i*2.71+a.id,dx=(i+.5)/num*width;
   const [u,v]=f.project([l+dx+.24*Math.sin(phase),0,z-depth*(.56+.22*Math.cos(phase))]);
   const k=(i+a.id)%12,rx=sc*(1.17+.26*Math.sin(phase)),ry=Math.min(.89*d,sc*1.34);
   g.globalAlpha=opacity*.45;
   g.drawImage(tex,(k%4)*224,Math.floor(k/4)*224,224,224,u-rx,v-ry,rx*2,ry*2)
  }
  g.restore()
 }
}
function towerPlume(s,t,o,puff){
 const power=towerFirePower(s,t);
 const intensity=s.smokeOnly?.63:Math.sqrt(power/(power+250));
 const floor=s.f*DH,head=floor+3.35,base=s.p[2],rise=head-base;
 const flight=rise/o.vv,count=14,phase=t*count/flight,index=Math.floor(phase);
 for(let j=0;j<count;j++){
  const u=(j+phase-index)/count;
  if(u*flight>t-s.t)continue;
  const id=index-j,seed=id*5.77+s.a.id*.31;
  const x=s.p[0]+u*(.21*Math.sin(seed)+.12*Math.cos(seed*.28+u*3));
  const y=s.p[1]+.12*Math.cos(seed*.42);
  const r=(.28+u*.88)*(.44+.68*intensity);
  puff([x,y,base+u*rise],r,intensity*(.24+.47*u),1.28,seed,1,0)
 }
 if(!s.a.bin.room)return;
 // Roll outward below the ceiling. Motion continues even if the layer
 // is already deep and little change of the stored fraction is visible.
 const a=s.a.bin,age=t-s.t-flight;
 for(const side of [-1,1]){
  const reach=side>0?a.geo.r-s.p[0]:s.p[0]-a.geo.l;
  const length=reach-.16;
  if(length<=.1)continue;
  const speed=o.vh,count=Math.ceil(length/.32),phase=age*speed*count/length;
  for(let i=0;i<count;i++){
   const d=(i+phase-Math.floor(phase))/count;
   if(d*length>age*speed)continue;
   const seed=(Math.floor(phase)-i)*4.93+side;
   const x=s.p[0]+side*d*length;
   puff([x,s.p[1]+.32*Math.cos(seed),head-.14-.08*Math.sin(t+d*2)],.79+.29*intensity,
    intensity*(1-d**3)*.32,.22+.15*intensity,seed,1,.43)
  }
 }
}

function volume(o,G,t,m,draw){
 const factor=G.vent?.modulation?G.vent.modulation(t):null;let weight=1;
 let lo=m.opts.start||0,hi=m.opts.end??15;
 const cells=towerCells(m);
 function puff(p,r,op,z,seed,style=0,motion=1){
  if(o.cam==='specialview'&&(p[0]<5.8||p[0]>26.3))return;
  const u=seed*17.12,y=4.872*t+u,sz=r*Math.pow(weight,.34)*(1+motion*.081*Math.sin(y*.526));
  const pos=[p[0]+motion*sz*.108*Math.sin(y),p[1]+motion*sz*.081*Math.cos(y),p[2]+motion*sz*.063*Math.sin(y*.673)];
  // A sprite belongs to its original compartment. Sub-pixel animation
  // must not reassign it to the other side of a closed door or a slab.
  if(style!==2){
   const zone=cells.rows[Math.floor(p[2]/DH)]?.find(q=>p[0]>=q.l&&p[0]<q.r&&p[1]>=q.y0&&p[1]<q.y1);
   if(zone){
    pos[0]=clamp(pos[0],zone.l+.025,zone.r-.025);
    pos[1]=clamp(pos[1],zone.y0+.025,zone.y1-.025);
    pos[2]=clamp(pos[2],zone.z+.025,zone.z+zone.h-.025)
   }
  }
  const angle=seed*4.326+(style===3?motion*.45*Math.sin(.86*t+u):t*(.163+.17*Math.sin(u)));
  draw(pos,sz,op*weight,Math.abs(Math.floor(1+seed*7.13))%12,angle,z,style)
 }
 if(G.flow)towerTraces(G,t,m,puff);
 else for(let e of G.edges){
 let a=e.a,b=e.b;
 if(a.t>t&&b.t>t||Math.max(a.i,b.i)<lo||Math.min(a.i,b.i)>hi)continue;
 let line=e.kind==='v',fume=e.kind==='duct',ext=e.kind==='outside',n=Math.max(2,Math.ceil(e.dist/(fume?.447:line?.55:.842)));
 if(line&&e.a.t>t)continue;
 let d1=clamp((t-a.t)/e.sec,0,1),d2=e.both?clamp((t-b.t)/e.sec,0,1):0;
 for(let i=0;i<=n;i++){
 let s=i/n;
 if(s>d1&&s<1-d2)continue;
 if(factor)weight=factor(a)*(1-s)+factor(b)*s;
 let k=a.id*19.41+b.id*3.475+i*1.866;
 let age=t-Math.min(a.t+s*e.sec,e.both?b.t+(1-s)*e.sec:Infinity);
 if(age<0)continue;
 let r=line?Math.min(1.864,a.rad*1.462):fume?.573:ext?.953:1.203;
 let fat=.71+.289*clamp(age/2,0,1),seed=k*.173;
 let p=[0,1,2].map(l=>a.p[l]+(b.p[l]-a.p[l])*s);
 if(p[2]<lo*3.6-.1||p[2]>(hi+1)*3.6+.009)continue;
 if(!line&&!fume)p[2]-=Math.min(.49,.04*age);
 if(line){p[1]-=.49;p[2]+=Math.sin(5.61*t+k)*.107}
 puff(p,r*fat,(line?.91:fume?.619:.76)*Math.min(.98,.28+age*.74),line?1.41:fume?.78:.763,seed);
 if(line&&i%2===0){let rel=(i+((t*.97+seed)%1))/n;if(rel<=d1){let q=[a.p[0]+Math.sin(seed)*.328,a.p[1]-.531,a.p[2]+rel*e.dist];if(q[2]<(hi+1)*3.6)puff(q,r*.91,.649,1.196,seed+3.31)}}
 }
 for(let h of [d1,d2?1-d2:-1]){if(h<=0||h>=1)continue;if(factor)weight=factor(a)*(1-h)+factor(b)*h;let p=[0,1,2].map(l=>a.p[l]+(b.p[l]-a.p[l])*h);if(p[2]>=lo*3.6&&p[2]<=(hi+1)*3.6)puff(p,line?1.189:fume?.43:.891,.709,.843,b.id*.759)}
 }
 for(let a of G.active){
 if(t<a.t)break;if(a.i<lo||a.i>hi)continue;
 if(factor)weight=factor(a);
 let motion=1;
 if(G.flow?.sample){
  // Rooms, corridors and landings use towerLayers instead. Do not paint
  // the old, time-independent point clouds over the simulated smoke.
  if(!a.bin.jet||a.k==='low')continue;
  weight=Math.sqrt(clamp(cellLoad(a.bin,t),0,1));if(weight<.005)continue
 }
 let age=t-a.t,sz=a.rad,room=sz>1.78,ss=isV(a.k),n=room?14:ss?4:2;
 for(let k=0;k<n;k++){
 let g=a.id*4.102+k*7.771,w=clamp(age*.245,0,1);
 let px=a.p[0]+(room?3.46:sz*.484)*Math.cos(g)*w,py=a.p[1]+Math.sin(g)*(room?1.61:sz*.361)*w,pz=a.p[2]-(G.flow?(room?2.1:ss?1.66:1.08)*clamp(cellLoad(a.bin,t),0,1):Math.min(age*.071,room?1.076:ss?.684:.337))*(.531+.508*Math.sin(g));
 if(a.k==='read')px=clamp(px,-29.66,-22.34);if(a.k==='office')px=clamp(px,26.75,34.48);if(a.k==='outer')py=clamp(py,-4.1,4);
 let r=room?1.856:ss?Math.min(1.718,sz*1.559):sz*1.19;
 puff([px,py,pz],r*(.63+w*.481),(.426+.301*w)*clamp(age*1.36,0,1),room?.751:ss?1.26:.844,g,3,motion)}
 }
 weight=1;
 if(G.flow?.outdoorAt&&o.cam!=='specialview'){
  const {x,y,head,sill}=stairAirOpening;
  for(let i=lo;i<=hi;i++){
   const a=G.node('outdoor',i);
   if(a.t>t)continue;
   const z=i*DH+(head+sill)/2;
   const {load}=G.flow.outdoorAt(t,i);
   if(load>.004){
    const density=Math.min(1,Math.sqrt(load)),extent=.73+.69*load;
    for(let j=0;j<17;j++){
     const v=(j/17+t*.37)%1;
     const px=35.9+3.52*v,py=-2.22-.63*Math.sin(j*2.72);
     puff([px,py,z+.63-.99*load*(1+Math.sin(t+j))*.56],extent*.92,.62*density,.75,31.64+j)
    }
   }
   // The part trapped at the landing must remain on the inside of the wall.
   for(let j=0;j<11&&load>.0005;j++){
    const u=(t*.63+j/11)%1;
    puff([37.9+u*2.7,-.9-u*2.35,z+.23*Math.sin(j*2.3)],.63+.39*load,
     Math.min(.9,Math.sqrt(load)*.89),.84,5.6+j)
   }
   // Each puff samples the outflow when it actually left. A new board
   // prevents further discharge without erasing the detached wisps.
   for(let j=0;j<24;j++){
    const u=(t*.49+j/24)%1,age=u*2.04;
    if(t-age<a.t)continue;
    const q=G.flow.outdoorAt(t-age,i).outflow;
    if(q<.0004)continue;
    const k=Math.min(1,Math.sqrt(q/.56)),d=6.5*u;
    const a0=.80*k*(1-u)**1.08;
    puff([x+.23+d,y+.2*Math.sin(j*4.31),z+.12+u*u*3.01+.22*Math.cos(3.24*j)],
     .40+1.00*u,a0,.89,16.75+j*2.8,2)
   }
  }
 }
 for(let a of G.starts){if(a.t>t||a.f<lo||a.f>hi||t>=a.ends)continue;
 if(G.flow?.sample){towerPlume(a,t,o,puff);continue}
 let delta=t-a.t;for(let j=0;j<10;j++){
 let s=(t*1.536+j/10)%1;if(s*2.345>o.vv*delta)continue;
 puff([a.p[0]+Math.sin(j*.73+delta)*.262,a.p[1],a.p[2]+.19+s*2.019],.482+.946*s,.693,1.18,j+2.135,1)
 }}
}
function towerCells(m){
 if(m.zoneCells)return m.zoneCells;
 const q=[],X=[-36,-30,-22,-11,-5,5.72,15.9,20.4,26.4,34.8,40.9];
 for(let i=m.opts.start??0;i<=(m.opts.end??15);i++){
  const cell=(l,r,y0=-4.56,y1=4.56)=>q.push({z:i*3.6,l,r,h:3.6,d:4.58,y0,y1});
  for(let k=1;k<X.length;k++){
   const l=X[k-1],r=X[k];
   if(l===-5){
    // The foreground aisle is continuous, the riser behind it is enclosed.
    cell(-5,5.72,-4.56,-2.04);cell(-5,-2,-2.04,4.56);
    cell(-2,5.72,-2.04,4.56)
   }else if(l===26.4){
    cell(l,r,-4.492,4.56);cell(l,37.92,-6.77,-4.492)
   }else if(l===34.8)cell(l,r,-4.492,4.56);
   else cell(l,r)
  }
 }
 q.rows=[];for(const cell of q)(q.rows[Math.round(cell.z/DH)]??=[]).push(cell);
 return m.zoneCells=q
}
function plume(g,f,G,o,t,tex,m){
 let {w,h,project,sc}=f;if(!tex||!tex.complete||!tex.naturalWidth)return;
 if(f.eye){
   const mist=smokePass(f,g,t,tex,towerCells(m));
   towerLayers(g,f,G,o,t,m,tex,mist);
   volume(o,G,t,m,(p,r,a,id,angle,sy)=>mist.puff(p,r,a,id,sy,angle,id));
   mist.finish();return
 }
 // A section has no depth buffer. Crop each group of puffs to its actual
 // compartment, leaving only the outside landing continuous past the door.
 towerLayers(g,f,G,o,t,m,tex,null);
 const zones=f.line?towerCells(m):null,groups=new Map();
 const exterior={l:stairAirOpening.x,r:stairAirOpening.x+10,z:0,h:DH*N+6};
 volume(o,G,t,m,(p,r,a,id,an,z,kind)=>{
 let [x,y,depth]=project(p),s=r*sc;if(x<-s||x>w+s||y<-s||y>h+s||s<.66)return;
 let zone=kind===2?exterior:zones?.find(q=>p[0]>=q.l&&p[0]<q.r&&p[1]>=q.y0&&p[1]<q.y1&&p[2]>=q.z&&p[2]<q.z+q.h);
 if(zones&&!zone)return;
 if(!groups.has(zone))groups.set(zone,[]);
 groups.get(zone).push([x,y,s,a,id,an,z,depth])});
 for(const [zone,dots] of groups){
  dots.sort((a,b)=>a[7]-b[7]);g.save();g.imageSmoothingQuality='low';
  if(zone){
   const [x,y]=project([zone.l,0,zone.z+zone.h]);
   g.beginPath();g.rect(x,y,(zone.r-zone.l)*sc,zone.h*sc);g.clip()
  }
  for(let [x,y,s,a,id,ang,z]of dots){
   let c=Math.cos(ang),sn=Math.sin(ang);g.setTransform(c,z*sn,-sn,z*c,x,y);g.globalAlpha=a;g.drawImage(tex,(id%4)*224,Math.floor(id/4)*224,224,224,-s,-s,2*s,2*s)
  }
  g.restore()
 }
}
function towerFireScale(a,t,G){
 if(!G.flow?.sample)return 1;
 const q=towerFirePower(a,t);
 if(a.landing||a.pile)return clamp(fireLength(q)/2.74+.155,.47,a.pile?.82:.98);
 const cap=1.09;
 return clamp(fireLength(q)/2.74,.14,cap)
}
function flame(g,f,a,time,scale=1){
 let {project,sc}=f;const base=[a.p[0],a.p[1]-.524,a.f*3.6+(a.pile?stairFlameZ:.118)];let [x,y]=project(base),age=time-a.t;if(age<0)return;
 // Match the plume and flashover textures. The cut is schematic, so
 // retain a faint view of the source through a deep obscuring layer.
 const bin=a.a?.bin;
 g.save();
 if(bin?.geo){
  towerFlameClip(g,f,bin.geo);
  const v=cellLoad(bin,time);
  g.globalAlpha=1-.32*clamp((v-.5)*2,0,1);
 }
 insetFire(g,f,base,time,scale*clamp(.48+age, .48,1),1.15,a.f+1);
 if((a.landing||a.pile)&&age>.4){
  for(let side of [-1,1])insetFire(g,f,[base[0]+side*.47,base[1],base[2]],time,scale*.74,.88,a.f*7+side+2)
 }
 g.restore()
}
function overlay(canvas,back,frame,m,o,G,t,tex,q={}){
 let {w,h,label,project,ft,sc}=frame;if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 let c=canvas.getContext('2d');c.drawImage(back,0,0);
 let active=o.variant==='school'&&o.cam!=='demo'&&o.cam!=='roof',live=active?G.at(t):null;
 if(active&&roomView!=='smoke')observeGas(c,frame,o,G,t,m,live);
 else if(active&&o.smoke!==false)plume(c,frame,G,o,t,tex,m);
 if(active&&roomView!=='heat'){
 for(let s of G.starts){if(s.smokeOnly||s.pile&&!floorGates(o,s.f)[stairFuels[s.s]])continue;if(o.cam==='specialview'&&(s.p[0]<5.8||s.p[0]>26.3))continue;if(s.f>=m.opts.start&&s.f<=m.opts.end&&t>=s.t)flame(c,frame,s,t,towerFireScale(s,t,G))}
 }
 if(active&&roomView!=='heat')towerFlashDraw(c,frame,m,o,G,t);
 if(active&&G.vent&&o.cam!=='balcony')towerFan(c,frame,o,G,t);
 if(label&&!q.fast)drawMarks(c,o,frame);
 if(active&&o.labels&&!q.fast){
 let overview=['main','elev','exterior','shaft'].includes(o.cam),z=m.opts.start,base=o.cam==='shaft'?-18.41:-36.2;
 if(o.cam==='stairs'&&frame.label&&['safe','read','lab','open'].includes(o.src)){
  const left=['safe','read'].includes(o.src)?-36:-22;
  const size=Math.min(ft*.93,sc*1.168);
  for(let i=m.opts.start;i<=m.opts.end;i++){
   const [x,y]=project([left,-4.52,i*DH+1.91]);
   printOn(c,(i+1)+'F',Math.max(size*1.98,x-size*.36),y,size,i===o.f?col.hot:col.ink,'right',735)
  }
 }
 if(overview&&frame.label){
 let fs=Math.min(sc*1.685,w*.03);
 if(o.showArrivalTimes&&(o.cam==='main'||o.cam==='elev')){
 let xx=project([40.95,-1.85,.06])[0]+fs*1.54;
 if(w-xx>fs*6.47){
 let top=project([40.95,-1.9,56.5])[1],bot=project([40.95,-1.9,1.45])[1],r=fs*.154;
 printOn(c,'煙流到達',xx+3.391*fs,top-1.522*fs,fs*.94,col.sea,'center',700);
 for(let j=0;j<16;j++){
 let q=G.arrivals[j],active=q.first&&q.first.t<=t,y=bot-(bot-top)*j/15,cl=active?col.hot:'#779198';
 dotOn(c,xx,y,r*1.268,cl);printOn(c,(j+1)+'F',xx+.481*fs,y,fs*.871,cl,'left',active?720:510);
 printOn(c,q.first?sl(q.first.t)+'s':'—',xx+6.113*fs,y,fs*.888,cl,'right',active?730:510)
 }
 }
 }
 for(let i=0;i<16;i++){
 let [x,y]=project([base,-4.82,i*3.6+1.658]);let known=live.levels.has(i)||i===o.f;
 let hue=o.f===i?col.hot:known?'#414754':'#718391';
 printOn(c,(i+1)+'F',x-fs*.768,y,fs,hue,'right',i===o.f?900:630);
 dotOn(c,x-.326*fs,y,fs*.185,known?hue:'#b8c5c8')
 }}
 for(let a of G.starts){
 if(t>=a.ends||a.spread&&a!==live.latestSpread)continue;
 if(live.latestSpread?.pile&&a!==live.latestSpread)continue;
 if(a.pile&&!floorGates(o,a.f)[stairFuels[a.s]])continue;
 if(o.cam==='specialview'&&(a.p[0]<5.8||a.p[0]>26.3))continue;
 if(a.f<m.opts.start||a.f>m.opts.end||t<a.t)continue;
 let [x,y]=project(a.p);if(x<0||x>w||y<0||y>h)continue;
 let fs=Math.min(ft*.94,sc*2.05),txt=a.spread?(a.f+1)+'F 延燒':G.flow?.roomHeat?.rooms.some(r=>r.source===a&&t>=r.flashAt)?'閃燃示意':t>=a.smokeAt?'達標引燃':a===G.starts[0]?'起火點':'第二起火點',side=x>w*.61?-1:1;
 if(live.latestSpread&&a===G.starts[0])side=-1;
 if(a.s==='classroom')side=-1;
 if(a.s==='outdoor'&&o.cam==='balcony'){side=1;txt=(a.f+1)+'F 起火點'}
 if(a.landing&&!a.pile)txt=(a.f+1)+'F 平台起火';
 if(a.pile){
  txt=(a.f+1)+'F 紙箱起火';side=a.s==='safe'||a.s==='inner'?-1:1;
  if(o.cam==='stairs'){txt='紙箱起火';side=a.s==='safe'?-1:1}
 }
 if(o.cam==='stairs'&&a.s==='read')side=1;
 if(o.cam==='stairs'&&a.s==='lab')side=-1;
 if(a.smokeOnly)txt='放煙點';
 let tx=x+side*fs*1.575,ty=y+(a.spread&&a.f>o.f?-1.35:a.s==='classroom'?-1.45:1.076)*fs;
 if(ty>h-fs*.82)ty=y-fs*1.136;
 if(a.pile&&overview){
  ty=y+fs*.88;
  if(a.s==='safe')tx=project([base,-4.82,0])[0]-2.28*fs
 }
 if(side===1&&tx+(txt.length+.5)*fs>w||side===-1&&tx-(txt.length+.5)*fs<0)tx=x-side*fs*1.46;
 trace(c,x,y,tx,ty,fs*.212,'#fff');trace(c,x,y,tx,ty,fs*.095,col.hot);
 dotOn(c,x,y,fs*.203,'#fff');dotOn(c,x,y,fs*.123,col.hot);let sign=tx>x?1:-1;
 printOn(c,txt,tx+sign*fs*.197,ty,fs,col.hot,sign>0?'left':'right',780)
 }
 if(roomView!=='heat'&&overview&&live.highest&&o.smoke!==false&&frame.label){
 let v=live.highest,xv=v.a.a.p[0],yv=v.a.a.p[1],[x,y]=project([xv,yv,v.z]),sz=Math.min(sc*1.598,ft*.923);
 let sign=v.k==='inner'?1:x<w*.61?1:-1,tx=x+sign*sz*2.282;
 dotOn(c,x,y,sz*.364,'#fff');dotOn(c,x,y,sz*.222,'#cd4210');
 trace(c,x,y,tx,y,sz*.135,'#fff');trace(c,x,y,tx,y,sz*.067,col.hot);
 printOn(c,'煙前緣 '+v.z.toFixed(1)+' m',tx+sign*sz*.143,y,sz,col.hot,sign>0?'left':'right',770)
 }
 }
 return live
}
// All the sprites for one room share this bounded depth test. Cache the
// visible runs on the camera frame, which changes with every geometry edit.
function towerFlameClip(g,f,a){
 if(!f.eye){clipCell(g,f,a,a.l+.12,a.r-.12,.065,a.h-.05);return f}
 const {D,O,dx,dy,Z}=f.eye,cache=f.eye.fireRuns??(f.eye.fireRuns=new Map());
 const key=a.l+'/'+a.z;
 let runs=cache.get(key);
 if(!runs){
  const L=[a.l+.14,a.y0??-2.1,a.z+.06],H=[a.r-.14,a.y1??.06,a.z+a.h-.04];
  let x0=f.w,y0=f.h,x1=0,y1=0;
  for(let x of [L[0],H[0]])for(let y of [L[1],H[1]])for(let z of [L[2],H[2]]){
   const [u,v]=f.project([x,y,z]);
   x0=Math.min(x0,Math.floor(u));x1=Math.max(x1,Math.ceil(u));
   y0=Math.min(y0,Math.floor(v));y1=Math.max(y1,Math.ceil(v))
  }
  x0=Math.max(x0,0);x1=Math.min(x1,f.w);y0=Math.max(y0,0);y1=Math.min(y1,f.h);
  const inv=D.map(d=>1/(Math.abs(d)>1e-8?d:1e-8));
  const front=L.map((v,i)=>((inv[i]>0?H[i]:v)-O[i]-dx[i]*x0)*inv[i]);
  const [sx,sy,sz]=dx.map((d,i)=>-d*inv[i]),row=dy.map((d,i)=>-d*inv[i]);
  const [wx,wy,wz]=L.map((v,i)=>Math.abs((H[i]-v)*inv[i]));
  runs=[];
  for(let y=y0;y<y1;y++){
   let xF=front[0]+y*row[0],yF=front[1]+y*row[1],zF=front[2]+y*row[2],start=-1;
   for(let x=x0,k=y*f.w+x0;x<x1;x++,k++,xF+=sx,yF+=sy,zF+=sz){
    const near=Math.min(xF,yF,zF),far=Math.max(xF-wx,yF-wy,zF-wz,Z[k]+.01);
    if(near>far){if(start<0)start=x}
    else if(start>=0){runs.push(start,y,x-start);start=-1}
   }
   if(start>=0)runs.push(start,y,x1-start)
  }
  cache.set(key,runs)
 }
 g.beginPath();
 for(let i=0;i<runs.length;i+=3)g.rect(runs[i],runs[i+1],runs[i+2],1);
 g.clip();
 return {...f,eye:null}
}
// Show whole-room fire from either cue without inferring window flame
// or a thermal flashover from the smoke threshold. Clip flames at furnishing
// height. The section clip and the 3D depth buffer keep fire in its room.
function towerFlashDraw(g,f,m,o,G,t){
 for(const room of G.flow?.roomHeat?.rooms||[]){
  const {geo:a,source,flashAt}=room;
  if(source.f<(m.opts.start??0)||source.f>(m.opts.end??15)||t<source.t)continue;
  if(o.cam==='specialview'&&source.s!=='classroom')continue;
  const state=room.thermalAt(t);
  const involved=state.smokeInvolved||state.flashed;
  const hot=involved?1:clamp((state.upperC-420)/180,0,1);
  const size=clamp((atSample(room.power,t-source.t)-1500)/3500,0,1);
  if(!hot&&!size)continue;
  const age=t-Math.min(flashAt,room.smokeAt),w=a.r-a.l,n=Math.ceil(w/1.2);
  const tx=source.p[0],z=a.z;
  g.save();const pane=towerFlameClip(g,f,a);
  // Footprint of the local fire grows with prescribed heat release, even
  // if ventilation keeps the upper layer below the flashover indicator.
  if(size>0&&!involved)for(let dir of [-1,1])for(let j=1;j<=3;j++){
   const extent=clamp(3.6*size-j+.75,0,1);
   if(!extent)continue;
   const x=tx+dir*j*.49;
   if(x<=a.l+.4||x>=a.r-.4)continue;
   insetFire(g,pane,[x,-1.24,z+.18],t,extent*(1.06-.136*j)*(.91+.09*Math.sin(t*3+j)),1.16,6+dir*j)
  }
  // The hot ceiling is not a separate fire.

  const p=[tx,-.88,z+a.h-.24],[cx,cy]=f.project(p),rad=f.sc*w*.58;
  g.save();
  g.translate(cx,cy);g.scale(1,.39);
  let glow=g.createRadialGradient(0,0,0,0,0,rad);
  glow.addColorStop(0,'rgba(255,124,19,'+hot*.60+')');
  glow.addColorStop(.58,'rgba(246,73,8,'+hot*.39+')');
  glow.addColorStop(1,'rgba(246,73,8,0)');
  g.fillStyle=glow;g.fillRect(-rad,-rad,2*rad,2*rad);g.restore();
  if(involved)for(let k=0;k<n;k++){
   const x=a.l+(k+.5)*w/n,dist=Math.abs(x-tx)/(w*.5);
   const swell=.88+.12*Math.sin(k*5.3+t*4.12);
   const end=clamp((age+.24-.38*dist+.04*Math.sin(k*2.45))/.72,0,1);
   const ceiling=clamp((hot-.36*dist)*1.2,0,1);
   if(ceiling>.02)insetFire(g,pane,[x,-.7,z+a.h-.09],t,(.24*ceiling+.25*end)*swell,1.82,-1-k);
   if(end>.01)insetFire(g,pane,[x,-1.27+.71*Math.sin(k*3.85),z+.22+.36*(k%2)],t,end*swell*(.69+.34*Math.sin(k*4.65)**2),1.04,k+1)
  }
  g.restore()
  // Only an open neighbour's exterior window can emit this illustrative
  // tongue. The stair door has no bearing on its direction or onset.
  const jetAge=room.windowAge(t);
  if(jetAge>0){
   g.save();
   const outside=towerFlameClip(g,f,{l:31.78,r:36.53,d:6.67,z:z+.98,h:2.36,y0:-6.64,y1:-4.52});
   for(let i=0;i<6;i++){
    const u=i/5,reach=clamp((jetAge-.92*u)/.58,0,1);
    const p=[32.65+3.15*u,-4.65-1.40*Math.sin(u*1.73),z+1.32+.65*u];
    insetFire(g,outside,p,t,reach*(.51-.16*u),1.34,8+i)
   }
   g.restore()
  }
 }
}


// Monochrome architectural sections. All dimensions correspond to teaching geometry, not permit drawings.
const carbon='#222c32',greyline='#839096',slabInk='#26363c',pencil='#647277',jadeline='#196b66',burnt='#b13b0b';
function sheetView(o,cs,G,w,h){
 let L=G.layout,{zones:z,id}=L,l=Math.min(...z.map(a=>a.l)),r=Math.max(...z.map(a=>a.r)),H=Math.max(...z.map(a=>a.z+a.h));
 let yMax=['inside','special','outside'].includes(id)?4.32:H;
 let ft=Math.min(w*.0333,h*.047),m=id==='floors'?ft*2.5:ft*1.02;
 let sc=Math.min((w-2*m)/(r-l),(h-ft*(o.labels?5.74:1.33)-.1*h)/yMax)*cs.scale;
 let x=w*.5-sc*(r+l)*.5+cs.panX*w,y=h*.5+sc*yMax*.5+cs.panY*h+(o.labels?ft*.11:0);
 return {project:p=>[x+p[0]*sc,y-p[2]*sc,p[1]],w,h,sc,ft,x,y,ww:sc*(r-l),hh:sc*yMax,dx:w*.5+cs.panX*w,dy:h*.5+cs.panY*h,label:o.labels&&!cs.moved,line:true,l,r,yMax}
}
function draft(g,f,o,G,front=false){
 let {sc:s,x:X,y:Y,w,h,ft}=f,{id,zones,spots}=G.layout,mask=o.mask,nv=mask&1,nw=mask&2;
 let scaleW=clamp(ft*.049,.86,3.6);
 function line(x,y,u,v,wt=1,cl=carbon,dash=[]){g.setLineDash(dash.map(v=>v*scaleW));trace(g,X+x*s,Y-y*s,X+u*s,Y-v*s,scaleW*wt,cl);g.setLineDash([])}
 function box(x,z,w,h,col='#fff',weight=.94,cl=carbon){g.fillStyle=col;g.fillRect(X+x*s,Y-(z+h)*s,w*s,h*s);if(weight){g.strokeStyle=cl;g.lineWidth=weight*scaleW;g.strokeRect(X+x*s,Y-(z+h)*s,w*s,h*s)}}
 function floor(a,r,z=0){box(a,z-.172,r-a,.172,'#e4e8e7',1.55);line(a,z,r,z,1.9)}
 function wall(x,z,h){box(x-.069,z,.138,h,'#eceeed',1.11);line(x,z,x,z+h,1.26,slabInk)}
 function door(x,y,open,label,mode=''){
 let ht=mode==='slot'?1.66:2.285;
 wall(x,y+ht,3.6-ht);
 if(!open){box(x-.05,y,.1,ht,jadeline,1.96,jadeline);line(x-.139,y+1,x+.147,y+1,1.93,jadeline)}
 else{line(x,y+.04,x,y+ht,2.65,'#df6915',[4.8,3.6]);line(x-.12,y+ht-.09,x+.12,y+ht-.09,2.6,'#df6915')}
 if(f.label&&label&&id!=='special'){
 let text=label;printOn(g,text,X+x*s,Y-(y+ht+.36)*s,ft*.858,open?'#ac4104':jadeline,'center',750,Math.min(3.2*s,w*.223))
 }
 }
 function stair(x,r,z,one=false){
 let a=x+.709,b=r-.65,n=one?17:10,bottom=z;
 let dirs=one?1:2;
 for(let f=0;f<dirs;f++){
 let delta=(b-a)/n*(f?-1:1),y=bottom+3.6*f/dirs,step=3.6/(n*dirs),xx=f?b:a;
 for(let j=0;j<n;j++){let p=xx+delta*j,u=y+step*j;line(p,u,p,u+step,1.15);line(p,u+step,p+delta,u+step,1.15)}
 line(xx,y-.143,xx+n*delta,y+3.6/dirs-.143,1.21);
 for(let j=0;j<=n;j+=2)line(xx+j*delta,y+j*step,xx+j*delta,y+j*step+.857,.79,pencil);
 line(xx,y+.857,xx+n*delta,y+3.6/dirs+.857,1.15,pencil);
 }
 floor(x,a,z);floor(b,r,z+3.6/dirs);if(!one)floor(x,a,z+3.6)
 }
 function desk2(x,z){line(x-.746,z+.757,x+.743,z+.757,1.644,pencil);for(let j of [-.599,.612])line(x+j,z,x+j,z+.733,.92,pencil);
 line(x-.34,z+.45,x+.21,z+.45,.964,greyline);line(x+.21,z,x+.21,z+1.037,.969,greyline);line(x-.27,z+.442,x-.27,z,.925,greyline)}
 function pile(x,z){for(let j of [0,1,2]){let q=x-.643+j*.069;box(q,z+.362*j,1.146,.362,'#f6f7f5',1,pencil);line(q+.517,z+.362*j,q+.517,z+.362*(j+1),.71,greyline)}}
 function flatwin(z,open){
 wall(0,z,1.03);wall(0,z+2.547,1.05);
 line(-.14,z+1.032,.14,z+1.032,1.62);line(-.127,z+2.546,.127,z+2.546,1.62);
 if(open)line(0,z+1.041,0,z+2.543,1.07,pencil,[3,4]);else for(let q of [-.029,.029])line(q,z+1.051,q,z+2.513,1.07,jadeline)
 }
 g.save();g.lineCap='square';g.lineJoin='round';
 let A=zones[0],a=A.l,r=zones.at(-1).r,H=A.h;
 if(!front){
 g.fillStyle='white';g.fillRect(0,0,w,h);
 if(id==='pipe'){
  g.fillStyle='#edf1f0';g.fillRect(X,Y-s*7.2,r*s,s*7.2);
  for(let h of [.42,2.97,4.02,6.57])line(.2,h,r-.19,h,1.4,'#a5b1b1');
  for(let [x,q]of [[.71,.116],[1.39,.19],[2.08,.145]]){
   box(x-q,0,2*q,7.2,'#fff',.98,pencil);
   line(x+q-.052,0,x+q-.052,7.2,1.03,'#cad3d3');
   for(let h of [.42,2.97,4.02,6.57])box(x-q-.048,h-.069,2*q+.096,.138,'#c3cecf',.76,pencil)
  }
  for(let h of [0,3.6]){box(-7.46,h,1.13,1.92,'#f6f8f8',.8,pencil);line(-6.89,h,-6.89,h+1.92,.81,greyline)}
 }
 for(let area of zones){
 let {l,r,z,h}=area,c=(l+r)*.5;
 if(['ordinary','floors','lift','pipe','window'].includes(id)&&l<0){
 if(id==='window')desk2(c,z);else if(!z)pile(a+(id==='floors'?2.31:2.49),z)
 }
 if(['area','low','vent'].includes(id)){for(let x of [l+1.66,l+4.58])desk2(x,z)}
 if(id==='bed'){let x=l<0?-4.02:2.72;box(x-1.14,z+.379,2.25,.22,'#f4f7f6',1.02,pencil);for(let j of [-1.052,1.019])line(x+j,z,x+j,z+.74,1.04,pencil);box(x-.999,z+.61,.44,.089,'#fff',.787,pencil)}
 }
 if(id==='special'||id==='inside'){pile(a+2.04,0);
 if(id==='special'){for(let z of [.50,3.05])box(-.595,z-.175,1.42,.35,'#fff',1,greyline)}}
 if(id==='outside'){
  // A transverse view through the window, looking at the return wall.
  box(-5.18,.22,2.96,.34,'#e9efee',1.11,pencil);
  box(-5.09,.56,2.78,.55,'#f1f5f4',1,pencil);
  for(let x of [-5.19,-2.32])box(x,.10,.20,.75,'#e3ebea',1,pencil);
  for(let x of [-4.2,-3.21])line(x,.23,x,1.11,.8,greyline);
  box(-4.45,.4,1.77,.10,'#fff',.88,pencil);
  for(let x of [-4.37,-2.76])line(x,0,x,.4,.81,pencil);
  box(.09,0,2.64,3.6,'#f1f5f4',.98,greyline);
  box(.66,0,1.38,2.285,nv?'#fff':'#c3e5e2',2.25,nv?'#df6915':jadeline);
  if(!nv){box(.79,1.26,.38,.65,'#fff',1.12,jadeline);line(.84,.98,1.16,.98,1.8,jadeline)}
  else line(.66,.02,2.04,2.28,1.82,'#df6915',[5,5])
 }
 if(id==='sofa'){box(-1.511,.116,2.984,.319,'#e6eceb',1.062);box(-1.453,.441,2.873,.539,'#fafbf9',1,pencil);
 for(let x of [-1.597,1.261])box(x,.071,.326,.663,'#edf1ef',1);for(let x of [-.57,.367])line(x,.441,x,.954,.9,pencil);line(-1.498,0,-1.498,.194);line(1.424,0,1.424,.192)}
 if(id==='lining'){
 let x=clamp(G.src.p[0],a+.28,r-.28);
 box(x-.254,0,.508,.241,'#a3b0b3',1,pencil);box(x-.266,.241,.532,.049,'#536368');
 line(x-.199,.107,x+.199,.107,.9,pencil)
 }
 }else{
 if(id==='outside'){
  floor(a-.07,2.73);floor(a-.07,.07,3.77);wall(a,0,3.6);
  flatwin(0,nw);
  if(nw)line(0,1.04,0,2.54,2.24,'#df6915',[4,4]);
  if(f.label){
   printOn(g,nw?'鄰戶外窗開':'鄰戶外窗關',X-.98*s,Y-2.94*s,ft*.815,nw?'#ac4104':jadeline,'center',730,2.51*s);
   printOn(g,nv?'梯門開':'梯門關',X+1.36*s,Y-2.67*s,ft*.82,nv?'#ac4104':jadeline,'center',730,1.78*s)
  }
  stair(2.02,zones[1].r,0,true)
 }else if(id==='special'||id==='inside'){
  let dx=A.r,v=id==='special'?zones[2].l:0;
  floor(a-.07,v);floor(a-.07,v,3.77);wall(a,0,3.6);
  door(dx,0,nv,id==='special'?'第一道門':'梯門');if(id==='special')door(v,0,nw,'第二道門');
  stair(v,r,0,true);
  wall(r,0,4.191);line(v,4.197,r,4.197,1.05,greyline,[5,5])
 }else if(['ordinary','floors','lift','pipe','window'].includes(id)){
 let n=zones.length/2;wall(a,0,n*3.6);floor(a,id==='window'||id==='pipe'?0:r,n*3.6+.143);if(id==='pipe')line(.02,n*3.6,r,n*3.6,1.05,greyline,[5,5]);
 for(let i=0;i<n;i++){let z=i*3.6;floor(a,0,z);
 if(id==='ordinary'||id==='floors'){
 if(id==='floors'?levelPassage(o,i):i===0?nv:nw){line(-.044,z+3.611,-.044,z+3.052,1.84)}
 else door(0,z,false,'');
 if(i<n-1)stair(0,r,z);if(i===n-1)floor(0,r,z);
 if(f.label&&id==='floors'){let tt=[156,390,366,372][i],xx=i?-5.676:-.652;
 printOn(g,(4+i)+'F',X+(a-.33)*s,Y-(z+1.64)*s,ft*.78,carbon,'right');
 if(o.real){dotOn(g,X+xx*s,Y-(z+2.61)*s,ft*.123,burnt);printOn(g,stamped(tt),X+xx*s,Y-(z+1.63)*s,ft*.837,carbon,i?'center':'right')}}
 }else if(id==='window'){flatwin(z,windowIsOpen(o,i));floor(0,1.37,z);line(1.316,z,1.316,z+.932);line(.167,z+.933,1.316,z+.933,.955,pencil);if(nw&&i===1)box(-.546,z-.238,.34,.309,'#fff',.946,greyline)}
 else if(id==='lift'){door(0,z,i?nw:nv,'');for(let j of [1.58,1.746,1.936])line(j,z,j,z+3.59,.88,greyline);
 if(i===1){box(.581,z+.44,2.46,2.179,'#f8faf9',1.416,pencil);line(.58,z+.649,3.029,z+.649,1,pencil)}}
 else{
 if(i===0){
  wall(0,0,2.278);wall(0,2.954,.646);
  if(!nv)box(-.112,2.278,.224,.676,jadeline,.9,jadeline);
  box(-1.58,2.52,2.963,.174,'#d6dfe0',.849,pencil);
  for(const h of [2.263,2.982])line(-.171,h,.171,h,1.2,pencil)
 }else{
  const {sill,head}=serviceHatch,low=z+sill,high=z+head;
  wall(0,z,sill);wall(0,high,3.6-head);
  for(const edge of [low,high])line(-.128,edge,.128,edge,1.61,slabInk);
  if(nw)line(0,low+.03,0,high-.03,2.65,'#df6915',[4.8,3.6]);
  else{
   box(-.054,low,.108,head-sill,jadeline,1.95,jadeline);
   line(-.132,(low+high)/2,.132,(low+high)/2,1.89,jadeline)
  }
  floor(0,.38,z);floor(2.39,r,z);
  if(o.pipeFloor===false)box(.38,z-.189,2.01,.205,jadeline,.671,jadeline);
  else for(let x of [.38,2.39])line(x,z-.172,x,z+.12,1.97,pencil);
 }
 for(let x of [.71,1.39,2.08])line(x,z,x,z+3.59,.566,'#718487')
 }
 }
 if(id!=='window')wall(r,0,n*3.6);
 if(id==='lift'||id==='pipe')floor(0,r,0)
 }else{
 floor(a-.067,r+.067,0);floor(a-.067,r+.067,H+.176);wall(a,0,H);wall(r,0,H);
 if(id==='lining'){
 const pvc=o.proof==='a',tone=pvc?'#946442':'#728589';
 box(a,H-.086,r-a,.084,pvc?'#ede0c6':'#f8fafb',1,tone);
 if(pvc)for(let x=a+.12;x<r;x+=.145)line(x,H-.083,x,H,.58,tone);
 for(let x of [a,r-.106])box(x,.003,.106,H-.089,pvc?'#e0b082':'#ebefed',.9,tone);
 }
 if(id==='lining'&&o.proof==='a')for(let x of [a+.116,r-.121]){line(x,.002,x,H,1.17,pencil);for(let j=.08;j<H;j+=.147)line(x-.059,j-.052,x+.055,j+.05,.71,pencil)}
 if(id==='low'||id==='bed'){wall(0,0,nv?2.529:3.605);line(a,2.53,r,2.53,1.107,pencil,[6,4]);for(let x=a+.737;x<r;x+=2.158)line(x,2.53,x,3.6,.573,greyline)}
 if(id==='area'||id==='vent')door(0,0,id==='vent'?nw:nv,id==='area'?'防火門':'');
 if(id==='vent'){for(let j of [2.808,3.261])line(-3.745,j,3.745,j,1.46,carbon);for(let v of [-3.715,3.699])line(v,2.698,v,3.254,1.26);
 line(nv?-.382:0,nv?3.015:2.786,nv?.382:0,nv?3.015:3.271,2.962,nv?carbon:jadeline)}
 }
 }
 g.restore()
}
function floorWords(g,o,f,G,t){
 if(!f.label)return;let {zones:z,id}=G.layout,{x,y,sc:s,ft,w,h}=f;
 let one=['lining','sofa'].includes(id),r=z.at(-1).r;
 const tag=(text,xx,yy,cl=carbon,sz=1,max=w*.48)=>printOn(g,text,x+s*xx,yy,ft*sz,cl,'center',740,max);
 let ty=y-s*f.yMax-ft*1.59,by=y+ft*1.403;
 if(one){
 tag(id==='lining'?(o.proof==='a'?'PVC 天花板':'石膏板天花板'):'相同棉混紡表布',0,ty,pencil,.886,w*.887);
 tag(id==='lining'?(o.proof==='a'?'木質牆面':'石膏板牆面'):o.real?condition(o):z[0].label,0,by,carbon,1,w*.9);return
 }
 if(id==='floors'){
 tag('四至七樓走廊',-5.123,ty);tag('一般樓梯',2.72,ty);tag(o.real?'起火層　4F':'自由選點',-6.3,by,burnt,.955);return
 }
 if(['ordinary','pipe','lift','window'].includes(id)){
 tag(z[2].label,(z[0].l+.2)/2,ty,carbon,.942);tag(id==='ordinary'?'一般樓梯':id==='pipe'?'管道間':z[1].label,r/2,ty,carbon,.94);
 tag(z[0].label,z[0].l/2,by,carbon,.934);tag(id==='window'?'陽臺':id==='pipe'?'樓板貫穿處':id==='lift'?'井道開口':'下層梯口',r/2,by,pencil,.92);return
 }
 if(id==='outside'){
  tag('鄰戶客廳',-3.52,by);tag('戶外平台',1.36,by,carbon,.95,2.64*s);tag('戶外安全梯',5.85,by);
  tag('側牆開窗，梯門在後方牆面',-1.74,ty,pencil,.83,7.63*s);return
 }
 if(['special','inside'].includes(id)){
 for(let b of z){let center=(b.l+b.r)/2;tag(b.label,center,by,carbon,1,Math.min(w*.45,(b.r-b.l)*s*1.19))}
 return
 }
 tag(z[0].label,z[0].l*.5,by);tag(z[1].label,z[1].r*.5,by);
 tag(id==='bed'||id==='low'?(o.mask&1?'分間牆未到頂':'牆頂完整分隔'):id==='vent'?(o.mask&1?'風管閘板開啟':'風管閘板關閉'):'防火區劃牆',0,ty,carbon,.914,w*.859)
}

// Per-room geometry and state. Upper layers and transfer paths are
// populated by studioTransit after this scene description is constructed.
function study(o){
 const layout=plan(o),{zones,spots}=layout,src=o.exact||spots[o.point];
 const hits=zones.map(a=>({t:Infinity,z:a.id,p:null,link:null}));
 return {layout,hits,src,routes:[],maxTime:180,at(t){
   const ms=hits.map((a,i)=>({...a,age:t-a.t,first:i===src.z,zobj:zones[i],depth:0,op:0,cx:a.p?.[0]||0,start:zones[i].l,end:zones[i].r}));
   return {ms,fire:0,ceiling:0,stage:0,limit:Infinity,smoked:[],t}
 }}
}

function teachKey(){return null}
function classroomBack(canvas,m,o,G,cs,w,h,img,quick=false){
 if(!o.line)return background(canvas,m,o,cs,w,h,img,quick);
 let f=sheetView(o,cs,G,w,h);if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;draft(canvas.getContext('2d'),f,o,G);return f
}
function clipCell(g,f,a,lo=a.l,hi=a.r,bottom=0,cap=Math.min(a.h,4.21)){
 let pts=[];for(let x of [lo,hi])for(let y of [-a.d,a.d])for(let z of [bottom,cap])pts.push(f.project([x,y+(a.cy||0),a.z+z]));
 let start=pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),sides=[];
 let cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 for(let i=0;i<2;i++){let side=[];for(let p of pts){while(side.length>1&&cross(side.at(-2),side.at(-1),p)<=0)side.pop();side.push(p)}side.pop();sides.push(...side);pts.reverse()}
 g.beginPath();sides.forEach(([x,y],j)=>{if(j)g.lineTo(x,y);else g.moveTo(x,y)});g.closePath();g.clip()
}
const noiseField=(()=>{let t=19;return Float32Array.from({length:65536},()=>((t=Math.imul(t,1664525)+1013904223>>>0)/4294967295))})();
function turbulent(x,y){
 let a=Math.floor(x),b=Math.floor(y),r=x-a,s=y-b;r=r*r*(3-2*r);s=s*s*(3-2*s);
 let k=(b&255)*256+(a&255),u=noiseField;
 return (u[k]*(1-r)+u[(k+1)&65535]*r)*(1-s)+(u[(k+256)&65535]*(1-r)+u[(k+257)&65535]*r)*s
}
let flameMaps=[],flameFrame=-1;
function plumeSprite(t,j){
 let tm=Math.floor(t*22);
 if(flameFrame!==tm){flameFrame=tm;flameMaps.length=0}
 j=(j*13|0)%4;if(flameMaps[j])return flameMaps[j];
 const W=83,H=112,c=typeof document==='object'?document.createElement('canvas'):createCanvas(W,H);c.width=W;c.height=H;
 let ctx=c.getContext('2d'),a=ctx.createImageData(W,H),raw=a.data,ii=0;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++,ii+=4){
 let h=1-y/H,lat=(x/W-.5)*2,u=lat*2+37*j,v=h*2.89-tm*.118;
 let bend=(turbulent(u*.87,v*.88)-.5)*.664;
 let n=.61*turbulent(u*1.69+bend,v*1.16)+.28*turbulent(u*4.6+bend,v*2.75)+.11*turbulent(u*9.4,v*6.3);
 let heat=1.06-Math.abs(lat+bend*(.25+.56*h))*.974-h*1.157+(n-.5)*(1.22+h*.483);
 let alpha=clamp((heat+.108)*3.21,0,1)*clamp(h*8.5,0,1)*clamp(7*(1-Math.abs(lat)),0,1)*clamp((1-h)*5.04,0,1);
 raw[ii]=255;raw[ii+1]=56+heat*232;raw[ii+2]=10+Math.pow(Math.max(0,heat),3)*157;raw[ii+3]=255*alpha
 }
 ctx.putImageData(a,0,0);return flameMaps[j]=c
}
function insetFire(g,f,p,age,factor,width=1,seed=0,lean=0){
 if(factor<=.018)return;let [x,y]=f.project(p),s=f.sc*factor,w=s*2.61*width,h=s*(2.741+.385*Math.sin(7.51*age+seed*4.133));
 g.save();if(f.eye)visibleFire(g,f,p,4.2,f.eye.windowFire?Math.hypot(w*.5,h*1.02)+3:Infinity);g.translate(x,y);if(lean)g.rotate(lean);if(seed<0){g.scale(1,-1);seed=-seed;g.globalAlpha=.787}let glow=g.createRadialGradient(0,-h*.29,.021,0,-h*.29,h*.666);
 glow.addColorStop(0,'rgba(255,137,8,.68)');glow.addColorStop(.44,'rgba(254,89,7,.30)');glow.addColorStop(1,'rgba(241,74,9,0)');
 g.fillStyle=glow;g.fillRect(-h,-1.29*h,h*2,h*2);g.drawImage(plumeSprite(age,seed),-.5*w,-h,w,h*1.02);g.restore()
}
function paintStudio(canvas,back,f,m,o,G,t,tex,args={}){
 const {w,h,ft,sc:s,project}=f,{id,zones,spots}=G.layout;
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 let g=canvas.getContext('2d'),st=G.at(t),{src}=G,room=zones[src.z],hot=st.fire;
 let capOf=a=>Math.min(a.h,4.16),active=!!(tex&&tex.complete&&tex.naturalWidth);
 let sec=t*(o.real?.076:1);g.drawImage(back,0,0);
 if(id==='lining'&&!args.picking){
   if(roomView!=='smoke'){classroomHeat(g,f,o,G,st,t,room);return st}
   drawRug(g,f,room)
 }
 const slicing=roomView!=='smoke'&&!args.picking&&G.flow?.layerModel;
 if(slicing)observeGas(g,f,o,G,t,m,st);
 const volumeMask=!slicing&&f.eye&&o.smoke!==false?smokePass(f,g,sec,tex,zones):null;
 function haze(p,r,a,j,sy=1){
 if(volumeMask){volumeMask.puff(p,r,a,j,sy);return}
 if(!active||a<=0||r<=.02)return;
 let [x,y]=project(p),k=Math.abs(Math.round(j*5.795))%12;
 g.save();g.translate(x,y);g.scale(1,sy);g.rotate(sec*.25+j*5.6);g.globalAlpha=clamp(a,0,.995);g.drawImage(tex,(k%4)*224,Math.floor(k/4)*224,224,224,-r*s,-r*s,r*2*s,r*2*s);g.restore()
 }
 if(!slicing&&o.smoke!==false){
 for(let layer of st.ms){
 if(layer.op<=0||G.flow?.bins?.[layer.z]?.riser)continue;let a=layer.zobj,u=layer.start,v=layer.end,top=capOf(a),dep=layer.depth*top;
 if(a.cy&&f.line&&!layer.first)continue; // The rear lobby is behind the projected stair door.
 if(volumeMask&&!(id==='outside'&&a.id===1||id==='window'&&a.l===0)){
   volumeMask.fill(a,u,v,top,dep,layer.op);continue
 }
 if(!G.flow&&(id==='outside'&&a.id===1||id==='window'&&a.l===0)){
 let door=id==='outside'&&!(o.mask&2),max=Math.min(3.38,.52+layer.age*o.vv);
 for(let j=0;j<29;j++){let d=(j/29+sec*.37)%1,z=d*3.4;if(z>max)continue;
 haze([.27+d*1.94+Math.sin(8*d+sec)*.166,door?-1.39:.61,a.z+1.56+z],.489+1.18*d,.61*(1-d*.6),j,1.07)}continue}
 let rise=(!G.flow&&!a.fuels&&a.label!=='排煙室'&&!layer.first);
 if(id==='floors'&&o.real&&a.id>0){if(a.id%2===0)u=Math.max(a.l,-6-(t-layer.t)*.2);else{u=a.l;v=a.r}}
 if(layer.layer&&G.flow?.layerModel){
   const out=G.flow.bins[a.id].outside;
   if(out&&!layer.first)continue;
   g.save();clipCell(g,f,a,u,v,Math.max(0,top-dep),top);
   const [x0,y0]=project([u,0,a.z+top]),[x1,y1]=project([v,0,a.z+top-dep]);
   const tint=g.createLinearGradient(x0,y0,x0,Math.max(y0+1,y1));
   tint.addColorStop(0,'#1a2630');tint.addColorStop(.69,'#364049');tint.addColorStop(.97,'#606971');tint.addColorStop(1,'#838b90');
   g.fillStyle=tint;g.globalAlpha=layer.op*(f.line?.82:.64);g.fillRect(0,0,w,h);g.globalAlpha=1;
   const n=Math.ceil((a.r-a.l)/.24);
   for(let j=0;j<=n;j++){
    const dx=a.l+(a.r-a.l)*j/n;if(dx<u-.45||dx>v+.45)continue;
    const phase=sec*.61+j*4.41+a.id;
    const z=a.z+top-dep*(.51+.26*Math.cos(phase));
    const r=.77+Math.min(.88,dep*.44);
    haze([dx,.35*Math.sin(phase),z],r,layer.op*.44,j*.68+a.id,Math.min(1,.76*dep/r+.075))
   }
   g.restore();
   if(f.line&&dep>.025){
    const wave=Math.min(dep*.24,.058)*s;g.save();
    g.beginPath();g.moveTo(x0,y1-1);
    for(let x=x0;x<=x1;x+=Math.max(1,s*.035)){
      const d=(x-x0)/s;
      g.lineTo(x,y1+wave*(Math.sin(d*6+sec*2.15)*.41+Math.cos(d*13-sec*2.68)*.28+.28*Math.sin(d*21+sec*1.97)))
    }
    g.lineTo(x1,y1-2);g.closePath();g.globalAlpha=.56*layer.op;g.fillStyle='#7a848a';g.fill();g.restore()
   }
   continue
 }
 g.save();clipCell(g,f,a,Math.max(a.l,u-(G.flow?.39:.75)),Math.min(a.r,v+(G.flow?.39:.75)),rise?0:Math.max(0,top-dep-.389),top);
 for(let j=0,n=Math.max(5,Math.ceil((G.flow?a.r-a.l:v-u)/.258));j<=n;j++){
 let dx=G.flow?a.l+j/n*(a.r-a.l):u+j/n*(v-u),theta=sec*.762+j*5.117+a.id;
 if(G.flow&&(dx<u-.119||dx>v+.119))continue;
 let z=a.z+top-dep*(.391+.108*Math.cos(theta)),p=[dx,Math.cos(theta)*.643,z];
 let size=Math.max(.498,Math.min(1.978,dep*1.352));
 haze(p,size,.721*layer.op,j*.57+a.id,Math.min(1,(dep*.886+.158)/size));
 if(j%2===0)haze([dx,-.463,a.z+top-.17],Math.max(.84,size*.963),.66*layer.op,j*.374+a.id,.616)
 }
 if(rise)for(let n=0;n<15;n++){
 let d=((n/15+sec*.42)%1)*top;if(!o.real&&d>layer.age*o.vv+1.9)continue;
 haze([a.l+.42+.31*d+.27*Math.cos(n*4.77),-.466,a.z+d],(.648+d*.198)*Math.pow(layer.exhaustFactor??1,.47),layer.op*.726,n+a.id,1.025)}
 g.restore()
 }
 if(st.rise)risingPlume(g,f,zones[st.rise.id],st.rise,t,haze,id==='pipe');
 if(G.flow)drawReleases(g,f,o,G,t,haze);
 else for(let r of G.routes){
 let {s:path,line,link}=r;
 for(let j=1;j<path.length;j++){
 if(t<line[j-1])continue;
 let origin=path[j-1],last=path[j],len=Math.hypot(...last.map((q,i)=>q-origin[i])),n=Math.ceil(len/.184),width=link.kind==='duct'?.236:link.kind==='hole'?.204:link.kind==='gap'?.366:.52;
 for(let k=0;k<=n;k++){let u=k/n;if(t<line[j-1]+(line[j]-line[j-1])*u)continue;
 let p=origin.map((q,i)=>q+(last[i]-q)*u);if(link.kind==='duct'&&f.line)p[2]=3.025;
 haze(p,width,.73*(st.fan&&r.from===1?(st.ms[r.to].exhaustFactor??st.fan.ratio):1),k+j,.72)}
 }}
 if(id==='bed'&&o.mask&&o.real&&t>=208)for(let n=0;n<13;n++)haze([-.39+n*.084,.13,3.033],.456,.636,n,.788);
 if(t>0){let zheight=capOf(room)-src.p[2]+room.z,amount=o.real?Math.min(1,.112+t/110):G.flow?.layerModel?clamp(atSample(G.flow.power,t)/130,.004,1)*.82:clamp(t*.83,0,1);
 g.save();clipCell(g,f,room);
 for(let j=0;j<16;j++){let beta=(j/16+sec*.57)%1,v=beta*zheight;if(v>t*o.vv)continue;
 haze([src.p[0]+.154*Math.cos(j*4.1+sec),src.p[1],src.p[2]+v],.067+beta*.653+hot*.301,amount*(id==='lining'?.22:.71)*(id==='sofa'&&o.real&&st.ms[0].depth<=.014?.1:1),j,1.238)}
 g.restore()}
 }
 if(volumeMask)volumeMask.finish();
 if(f.eye){f.eye.lining=id==='lining';f.eye.windowFire=id==='outside'&&st.ceiling<=0}
 let at=id==='lining'?[src.p[0],src.p[1],src.p[2]+.28]:src.p;
 if(!slicing||roomView!=='heat'){
 g.save();clipCell(g,f,room);
 if(id==='lining')burnSurfaces(g,f,o,G,t,st,room);
 insetFire(g,f,at,sec,hot*.917,id==='lining'?.51:.757);
 if(st.ceiling>0&&id!=='lining'){
 let n=Math.ceil((room.r-room.l)*1.718),strength=st.ceiling;
 for(let j=0;j<n;j++){
 let x=room.l+(room.r-room.l)*(j+.5)/n,dist=Math.abs(x-at[0])/(room.r-room.l);
 let a=clamp((strength-dist*(o.real?.41:1.46))*1.772,0,1),uplift=.51+.52*Math.abs(Math.cos(j*2.31+sec*.523));
 if(o.real||id==='lining'||room.fuels&&dist<.318)insetFire(g,f,[x,.01,room.z+.016],sec,a*uplift*(o.real?1.049:.565),.846,.59*j);
 insetFire(g,f,[x,.24,room.z+capOf(room)+.053],sec,a*(o.real?.608:.476)*uplift,1.46,-1-j*4.75)
 }}
 g.restore();
 if(id==='outside'&&G.flow&&o.heat!==false&&src.z===0){
  // Flames at the opening are a visual cue, not a new fire in the stair.
  // Require outward flow plus a nearby tall flame or room flashover.
  const e=G.flow.links.find(e=>e.raw.kind==='jet');
  if(e?.q){
   const reach=clamp((2.51*hot-1.51)*.96,0,1)*clamp((2.5-Math.hypot(src.p[0],src.p[1]+.67))*.9,0,1);
   const strength=Math.max(reach,clamp(st.ceiling*.61,0,1));
   g.save();clipCell(g,f,zones[1]);
   const east=project([1,0,0])[0]-project([0,0,0])[0];
   for(let j=0;j<5;j++){
    const tFlight=e.delay+.15*j,q=streamAt(e,t-tFlight);
    const bend=j/4,v=strength*tracerWeight(q*.72)*(1+.09*Math.sin(j*9.2+sec*3.61));
    if(v<.01)continue;
    const angle=east/s*(1.13-.85*bend+.106*Math.sin(j*8+sec*3.8));
    insetFire(g,f,[.137+bend*(.4+strength*1.01),-.67+.18*Math.cos(sec*5+j),1.71+.25*bend+.62*bend*bend],
     sec,v*(.656-.25*bend),.92,3.71*j,angle)
   }
   g.restore()
  }
 }
 if(!G.flow&&!o.real&&o.heat&&(room.id===0||id==='special'&&room.id===1)){
 for(let r of G.routes){
 let {s:path,line,link}=r,from=path[0],kind=link.kind;
 if(!['h','jet'].includes(kind)||r.from!==room.id||id==='lift'||id==='pipe')continue;
 let amount=clamp((t-Math.max(14,line[0]+5))/6,0,1);if(!amount)continue;
 let edge=kind==='jet';
 for(let i=0;i<(edge?6:4);i++){let dx=(edge?.276:.207)*i;
 insetFire(g,f,[from[0]+dx,from[1],from[2]-.696+dx*.481],sec,amount*(edge?.776:.386)*(1-.082*i),.721,i*3.91)}
 }}
 }
 if(id==='lining'&&f.eye&&f.v[1]>0){
  // The two exposed ceiling panels sit in front of the room's gas volume.
  const {l,r,h,d}=room,k=l+(r-l)/12;
  g.save();g.beginPath();
  for(let [x,y] of [[l,-d],[k,-d],[k,.32],[r,.32],[r,d],[l,d]]){
   let pt=project([x,y,h]);if(x===l&&y===-d)g.moveTo(pt[0],pt[1]);else g.lineTo(pt[0],pt[1])
  }
  g.closePath();g.clip();g.drawImage(back,0,0);g.restore()
 }
 if(f.line){draft(g,f,o,G,true);if(!args.quick)floorWords(g,o,f,G,t)}
 else if(f.label&&!args.quick)drawMarks(g,o,f);
 if(o.labels&&!args.quick){
 if(id==='bed'&&o.real&&t>=390){let [x,y]=project([3,.22,1.8]);trace(g,x-s*2.7,y,x+s*2.7,y,ft*.067,jadeline);printOn(g,'離地 1.8 m',x,y+ft*.78,ft*.914,jadeline)}
 if(!o.real||id==='floors'||id==='bed'){
 let [x,y]=project([at[0],at[1],at[2]+.203]),dir=x>w*.62||id==='outside'&&src.z===0&&src.p[0]>-3?-1:1,xx=x+dir*1.29*ft,yy=y-1.29*ft;
 if(yy<ft)yy=y+1.06*ft;
 if(x>0&&x<w&&y>0&&y<h){
 trace(g,x,y,xx,yy,ft*.166,'#fff');trace(g,x,y,xx,yy,ft*.069,burnt);dotOn(g,x,y,ft*.189,'#fff');dotOn(g,x,y,ft*.124,burnt);printOn(g,'起火點',xx+.166*ft*dir,yy-ft*.03,ft*.85,burnt,dir===1?'left':'right')}
 }}
 if(id!=='lining'&&roomView==='smoke'&&f.line&&G.flow?.layerModel&&o.labels&&o.smoke!==false&&f.label&&!args.picking){
   for(const l of st.ms){
    const a=l.zobj,b=G.flow.bins[a.id],u=l.layer;
    if(!u||b.outside||b.riser||l.age<0||u.vol<.15||a.r-a.l<3.55||l.end-l.start<.55||id==='floors')continue;
    let [left,y]=project([a.l,0,a.z+u.h]),[right,bot]=project([a.r,0,a.z]);
    const width=right-left,fs=Math.min(ft*.85,Math.max(ft*.62,width/5.75));
    let x=(id==='pipe'&&a.l<0||l.first&&l.cx>(a.l+a.r)/2)?left+.23*s+fs*1.71:right-.23*s-fs*1.71;
    if(width<fs*4.21||y<fs||y>h-fs*.6)continue;
    g.save();g.lineWidth=1.36;g.setLineDash([.082*s,.067*s]);g.strokeStyle='rgba(255,255,255,.92)';
    g.beginPath();g.moveTo(left+.08*s,y-1);g.lineTo(right-.08*s,y-1);g.stroke();
    g.strokeStyle='#0a5a57';g.beginPath();g.moveTo(left+.08*s,y);g.lineTo(right-.08*s,y);g.stroke();g.setLineDash([]);
    const ty=Math.min(bot-.67*fs,Math.max(project([a.l,0,a.z+b.H])[1]+fs*.73,y));
    g.fillStyle='#006963';g.beginPath();g.roundRect(x-fs*1.74,ty-fs*.66,fs*3.48,fs*1.32,fs*.21);g.fill();
    printOn(g,u.h.toFixed(2)+' m',x,ty,fs*.94,'#fff','center',710,fs*3.16,false);
    g.restore()
   }
 }
 if(st.fan)drawVent(g,f,o,G,st,t,args.quick);
 if(st.rise&&o.smoke!==false&&!args.picking&&!args.quick)riseLabel(g,f,zones[st.rise.id],st.rise,t,id==='pipe');
 if(args.picking)spots.forEach((spot,i)=>{
 let [x,y]=project([spot.p[0],spot.p[1],spot.p[2]+.28]);
 dotOn(g,x,y,ft*.861,'white');dotOn(g,x,y,ft*.733,i===o.point&&!o.exact?burnt:jadeline);printOn(g,String(i+1),x,y+.01,ft*.94,'#fff','center',750,w,false)});
 return st
}

// Front-elevation symbols of openings outside the literal cutting plane.
// World rectangles align hit areas with symbols in the section.
const floorSymbols=[
 ['window',31.82,33.81,.96,2.45],['edge',27.01,28.71,-.22,.5]
];
function drawFloorParts(o,i,z,line,gate){
 const hot=i===o.f,quiet=hot?'#59777a':'#a4b2b5';
 for(const [k,l,r,b,t] of floorSymbols){
  const open=gate[k];
  const ink=k==='window' ?(open?'#c4580e':'#00777a'):open?(hot?'#a4411d':'#816658'):quiet,c=(l+r)*.5;
  const q=(x1,y1,x2,y2,w=.84)=>line(x1,z+y1,x2,z+y2,w,ink);
  if(k==='edge'){
   q(l,.08,l,.38);q(r,.08,r,.38);
   if(!open)q(l,.17,r,.17,1.54);
   else{q(l,.11,c-.11,.54,1.33);q(r,.11,c+.11,.54,1.33)}
   continue
  }
  q(l,b,l,t);q(l,t,r,t);q(r,t,r,b);
  q(l,b,r,b);
  if(!open)q(c,b,c,t,1.43);else q(l,t,r,t,2.7)
 }
}
function elevationView(m,o,cs,w,h){
 let a=cs.panX*w+xmid(),b=h*.5+cs.panY*h;
 function xmid(){return w*.5}
 let sc=Math.min(w*.90/80,h*(o.labels?.817:.934)/58.7)*cs.scale;
 return {w,h,sc,ft:Math.min(w*.028,h*.033),side:0,ww:77.5*sc,hh:57.6*sc,dx:a,dy:b,label:o.labels&&!cs.moved,line:true,project:p=>[a+(p[0]-2.36)*sc,b-(p[2]-28.8)*sc,p[1]]}
}
function floorBadge(f,i){
 const [x,y]=f.project([-36.68,0,3.6*i+1.7]);
 const size=Math.min(f.sc*1.78,f.ft),edge=Math.max(x,size*2.48);
 return {x:edge,y,size,pinned:x<edge}
}
function elevationDraw(g,f,o,fore){
 let {ft,w,h,sc,project:p}=f;
 function line(x,z,x1,z1,wt,cl){let[a,b]=p([x,0,z]),[c,d]=p([x1,0,z1]);trace(g,a,b,c,d,Math.max(.54,Math.min(ft*.129,sc*.106))*wt,cl)}
 if(!fore){g.fillStyle='#fff';g.fillRect(0,0,w,h);
 for(let j=0;j<16;j++){
 let z=j*3.6;
 for(let [a,b] of [[-36,-30],[-11,-5],[20.4,26.4],[34.8,40.9]]){
 if(j===15)continue;
 for(let i=0;i<9;i++){let x=a+.69+.509*i,t=z+i*.4;line(x,t,x,t+.4,.85,'#647178');line(x,t+.4,x+.509,t+.4,.85,'#647178')}
 line(a+.653,z-.104,b-.721,z+3.47,.86,greyline)}
 for(let x of [-4.05,-3.48])line(x,z,x,z+3.6,.61,'#97a5a5');
 line(-36,z,40.9,z,1,greyline);
 }}else{
 // Draw openings last so smoke cannot hide their state.
 for(let j=0;j<16;j++){
 let z=j*3.6,gate=floorGates(o,j);
 line(26.4,z,26.4,z+3.6,1.35,slabInk);
 const {x:east,sill:low,head:high}=stairAirOpening;
 line(east,z,east,z+low,1.24,slabInk);
 line(east,z+high,east,z+3.6,1.24,slabInk);
 const trim=gate.stairBlock?'#ad3e2b':'#00777a';
 for(const h of [low,high])line(east-.23,z+h,east+.23,z+h,1.75,trim);
 if(gate.stairBlock)line(east,z+low,east,z+high,3.8,trim);
 for(const {key,x,w,sill,head,service} of floorDoors){
  const clr=gate[key]?'#c4580e':'#00777a';
  const top=key==='read'&&gate.low?2.42:3.6;
  if(sill>0)line(x,z,x,z+sill,1.16,'#4f6466');
  line(x,z+head+.01,x,z+top,1.16,'#4f6466');
  if(gate[key]){line(x,z+head-.01,x+(service?w:1.48),z+head-.01,3.12,clr)}
  else{
   const latch=service?.19:.31,mid=z+(service?(sill+head)/2:1.08);
   line(x,z+sill+.03,x,z+head,3.02,clr);line(x-latch,mid,x+latch,mid,1.31,clr)
  }
 }
 drawFloorParts(o,j,z,line,gate)
 }
 for(let j=0;j<=16;j++){
 let z=j*3.6,ink=j===o.f?burnt:slabInk;
 if(j===0||j===16)line(-36,z,40.9,z,1.727,slabInk);
 else for(let [x,x1] of [[-30,-11],[-2,20.4],[26.4,34.8]])line(x,z,x1,z,1.13,ink);
 if(j<16&&f.label){let {x,y,size,pinned}=floorBadge(f,j);
 if(pinned&&y>size*.5&&y<h-size*.5){
  g.save();g.fillStyle='#fffffff5';g.fillRect(0,y-.692*size,x+size*.24,1.384*size);g.restore()
 }
 if(!pinned||y>size*.5&&y<h-size*.5)printOn(g,(j+1)+'F',x,y,size,ink,'right',690)}}
 line(-36,0,-36,57.6,1.66,slabInk);
 if(f.label){
 for(let [x,t,top]of [[-32,'室內安全梯',1],[-8.11,'一般樓梯',1],[22.67,'特別安全梯',1],[38.16,'戶外梯',1],[-3.7,'管道間',0],[16.77,'排煙室',0],[32.899,'鄰戶外窗',0]]){
 let [a,b]=p([x,0,top?57.6:0]),tx=a+(t==='鄰戶外窗'?ft*.18:0),ty=b+ft*(top?-1.57:1.647);
 const key=t==='鄰戶外窗'?'window':null;
 trace(g,a,b,tx,(ty+b)/2,ft*.066,pencil);
 printOn(g,t,tx,ty,Math.min(ft*.816,sc*2.02),key?(floorGates(o,o.f)[key]?'#b84904':'#006d72'):carbon)}
 }}
}
function towerBack(canvas,m,o,cs,w,h){let f=elevationView(m,o,cs,w,h);canvas.width=w;canvas.height=h;elevationDraw(canvas.getContext('2d'),f,o,false);return f}
function fullLine(o){return !!o.line&&['elev','main'].includes(o.cam)&&o.variant==='school'}
function drawLandingCartons(g,f,o){
 const {sc,project:p}=f;
 g.save();g.lineWidth=Math.max(.5,sc*.056);g.strokeStyle='#745232';
 for(let i=0;i<16;i++){
  const gate=floorGates(o,i);
  for(const k in stairFuels){
   if(!gate[stairFuels[k]])continue;
   const [x,y]=p([stairPiles[k][0],0,i*3.6]);
   for(const [dx,z,w,,h,color] of stairCartons){
    const l=x+dx*sc,top=y-(z+h)*sc;
    g.fillStyle='#'+color.toString(16);g.fillRect(l,top,w*sc,h*sc);
    g.fillStyle='#'+cartonTape.toString(16);g.fillRect(l+w*sc*.4,top,w*sc*.2,h*sc);
    g.strokeRect(l,top,w*sc,h*sc)
   }
  }
 }
 g.restore()
}
function towerStroke(canvas,back,f,m,o,G,t,tex,q){
 let {w,h,ft,sc,project:p}=f;canvas.width=w;canvas.height=h;
 let g=canvas.getContext('2d');g.drawImage(back,0,0);
 if(roomView!=='smoke')observeGas(g,f,o,G,t,m,null);
 else if(o.smoke!==false)plume(g,f,G,o,t,tex,m);
 drawLandingCartons(g,f,o);
 const cleared=a=>a.pile&&!floorGates(o,a.f)[stairFuels[a.s]];
 if(roomView!=='heat')for(const a of G.starts){
  if(a.t>t||a.smokeOnly||cleared(a))continue;
  const pile=stairPiles[a.s],x=pile?pile[0]:a.p[0],z=a.f*3.6+(pile?stairFlameZ:.05);
  const scale=Math.min(1.1,.5+.36*(t-a.t))*towerFireScale(a,t,G);
  g.save();
  if(a.a?.bin?.geo)towerFlameClip(g,f,a.a.bin.geo);
  insetFire(g,f,[x,0,z],t,pile?Math.min(.8,scale):scale,1.194);
  g.restore()
 }
 if(roomView!=='heat')towerFlashDraw(g,f,m,o,G,t);
 let v=G.at(t);
 elevationDraw(g,f,o,true);if(G.vent)towerFan(g,f,o,G,t);
 if(roomView!=='heat'&&f.label&&v.highest&&o.smoke!==false){let a=v.highest,[x,y]=p([a.a.a.p[0],0,a.z]),sg=a.k==='inner'?1:x>w*.55?-1:1;
 trace(g,x,y,x+sg*ft*1.45,y,ft*.1,burnt);dotOn(g,x,y,ft*.163,burnt);printOn(g,a.z.toFixed(1)+' m',x+sg*ft*1.61,y,ft*.89,burnt,sg>0?'left':'right')}
 if(f.label&&G.starts.length){
  const a=v.latestSpread&&!cleared(v.latestSpread)?v.latestSpread:G.starts[0],smoke=a.smokeOnly||cleared(a);
  const [x,y]=p([a.pile?stairPiles[a.s][0]:a.p[0],0,a.f*3.6+1]);
  if(x>0&&x<w){
   const fs=Math.min(ft*.82,sc*1.91);
   const label=smoke?'放煙':a.pile?'紙箱起火':a.landing?(a.f+1)+'F 平台起火':a.spread?(a.f+1)+'F 延燒':G.flow?.roomHeat?.rooms.some(r=>r.source===a&&t>=r.flashAt)?'閃燃示意':t>=a.smokeAt?'達標引燃':'起火點';
   printOn(g,label,x,y-(a.f<15?1.94:-1.52)*fs,fs,smoke?pencil:burnt,'center',760,sc*5.31)
  }
 }
 return v
}

// glTF 2.0 uses y-up. Convert (east,north,height) to (east,height,-north).
function buildGLB(model,fogBytes,o){
 const {groups,puffs,visible}=model;
 const doc={asset:{version:"2.0",generator:"Fire compartmentation | Education",copyright:"Teaching model. See included references."},scene:0,scenes:[{name:o.title||"水密艙剖面",nodes:[]}],nodes:[],meshes:[],buffers:[],bufferViews:[],accessors:[],materials:[],extensionsUsed:['KHR_materials_unlit'],extras:{sources:o.refs||["https://law.moj.gov.tw/LawClass/LawAll.aspx?PCode=K0070012"],note:"Illustrative cutaway for teaching compartmentation. Geometry only. Not an approved design or an engineering simulation."}};
 const chunks=[];let total=0;
 function align(){if(total%4){let pad=new Uint8Array(4-total%4);chunks.push(pad);total+=pad.length}}
 function blob(arr,target){align();let ix=doc.bufferViews.length;let v=new Uint8Array(arr.buffer,arr.byteOffset,arr.byteLength);chunks.push(v);doc.bufferViews.push({buffer:0,byteLength:v.byteLength,byteOffset:total,...(target?{target}:{})});total+=v.byteLength;return ix}
 function store(a,num,idx=false,range=false){
 let v=idx?(a.length<65534?new Uint16Array(a):new Uint32Array(a)):new Float32Array(a);
 let out={bufferView:blob(v,idx?34963:34962),componentType:idx?(a.length<65534?5123:5125):5126,count:a.length/num,type:idx?'SCALAR':'VEC'+num};
 if(range){let m=[Infinity,Infinity,Infinity],M=[-Infinity,-Infinity,-Infinity];for(let i=0;i<v.length;i++){let k=i%num;m[k]=Math.min(m[k],v[i]);M[k]=Math.max(M[k],v[i])}out.min=m;out.max=M}
 doc.accessors.push(out);return doc.accessors.length-1}
 const floorNames=o.floors||['船體','水密艙室','主甲板及上層建築'];let floorMap=new Map();
 for(let i=0;i<3;i++){if(!groups.some(g=>g.l===i&&visible(g,o)))continue;floorMap.set(i,doc.nodes.length);doc.scenes[0].nodes.push(doc.nodes.length);doc.nodes.push({name:floorNames[i],children:[],translation:[0,(o.split||0)*i,0]})}
 function add(l,name,attributes,material,indices){
 let prim={attributes,material,mode:4};if(indices)prim.indices=store(indices,1,true);
 doc.nodes[floorMap.get(l)].children.push(doc.nodes.length);
 doc.nodes.push({mesh:doc.meshes.length,name});doc.meshes.push({name,primitives:[prim]})}
 doc.materials.push({name:"剖面模型",doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:.89}},{name:"設備",doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:1},extensions:{KHR_materials_unlit:{}}})
 const linear=n=>{let p=n/255;return p<.04045?p/12.92:((p+.055)/1.055)**2.4}
 const toYUp=([x,y,z])=>[x,z,-y];
 for(let g of groups){if(!visible(g,o))continue;
 let name=(g.fl>=0?(g.fl+1)+"F ":"")+g.name;
 let pos=[],N=[],C=[],idx=[],used=new Map(),v=g.v;
 for(let i=0;i<v.length;i+=10){
 const a=v.slice(i,i+3),b=v.slice(i+3,i+6),c=v.slice(i+6,i+9),n0=model.cross(model.D(b,a),model.D(c,a));
 if(Math.hypot(...n0)<1e-10)continue;
 let n=toYUp(model.unit(n0));let k=v[i+9],l=[linear(k>>16),linear(k>>8&255),linear(k&255)];
 for(let q of [a,b,c]){let s=q.map(x=>Math.round(x*100000)).join(',')+'|'+n.map(x=>Math.round(4000*x)).join(',')+'|'+k;let j=used.get(s);if(j===undefined){j=pos.length/3;pos.push(...toYUp(q));N.push(...n);C.push(...l);used.set(s,j)}idx.push(j)}
 }
 if(pos.length)add(g.l,name,{POSITION:store(pos,3,false,true),NORMAL:store(N,3),COLOR_0:store(C,3)},g.kind===1?1:0,idx)
 }
 const v=model.view;
 const [rr,uu,dd]=model.axes(v[0],v[1]),center=v.slice(2,5);
 const matrix=[rr[0],uu[0],dd[0],0,rr[2],uu[2],dd[2],0,-rr[1],-uu[1],-dd[1],0,-model.dot(rr,center),-model.dot(uu,center),-model.dot(dd,center),1];
 const ids=doc.scenes[0].nodes;
 doc.scenes[0].nodes=[doc.nodes.length];
 doc.nodes.push({name:o.title,children:ids,matrix});
 align();doc.buffers=[{byteLength:total}];let str=new TextEncoder().encode(JSON.stringify(doc));let j=(str.byteLength+3)&~3;
 let out=new Uint8Array(28+j+total),dv=new DataView(out.buffer);
 function put(i,v){dv.setUint32(i,v,true)}
 put(0,0x46546c67);put(4,2);put(8,out.length);put(12,j);put(16,0x4e4f534a);out.fill(32,20,20+j);out.set(str,20);put(20+j,total);put(24+j,0x004e4942);
 let f=28+j;for(let b of chunks){out.set(b,f);f+=b.byteLength}return out;
}

// Orthographic viewer. Pointer coordinates are always CSS pixels, including
// during low-resolution drag rendering. Never let model edits reset the view.
const orbitModes={tower:'pan',studio:'pan',ship:'pan'};
let orbitBarNodes,orbitDrag=null;
const orbitKey=()=>isBoat()?'ship':inStudio()?'studio':'tower';
const orbitFlat=()=>!!opt.section||!isBoat()&&!!opt.line&&(inStudio()||fullLine(opt));
const orbitMode=()=>orbitFlat()?'pan':orbitModes[orbitKey()];
function orbitCursor(cv){
 if(!cv.style)return;
 const mode=orbitDrag?.cv===cv?orbitDrag.mode:null;
 const cursor=mode?(mode==='rotate'?'grabbing':'move'):picking?'crosshair':cv.style.cursor==='pointer'&&hoveredGate?'pointer':orbitMode()==='rotate'?'grab':'move';
 if(cv.style.cursor!==cursor)cv.style.cursor=cursor
}
function orbitChoose(mode){
 orbitModes[orbitKey()]=mode;dropGate();syncOrbit()
}
function syncOrbit(){
 if(!orbitBarNodes){
  const n=orbitBarNodes={};
  for(const k of ['Bar','Pan','Rotate','Front','Minus','Plus','Home','Scale','Angles','Hint'])n[k]=$('orbit'+k);
  if(n.Pan)n.Pan.onclick=()=>orbitChoose('pan');
  if(n.Rotate)n.Rotate.onclick=()=>orbitChoose('rotate');
  if(n.Front)n.Front.onclick=()=>{dropGate();orbitTurn($('cv'),0,0,true);request()};
  if(n.Minus)n.Minus.onclick=()=>zoom(1/1.23);
  if(n.Plus)n.Plus.onclick=()=>zoom(1.23);
  if(n.Home)n.Home.onclick=restoreCamera
 }
 const n=orbitBarNodes,flat=orbitFlat(),mode=orbitDrag?.mode||orbitMode();
 const write=(el,s)=>{if(el&&el.textContent!==s)el.textContent=s};
 const hide=(el,b)=>{if(el&&el.hidden!==b)el.hidden=b};
 const press=(el,b)=>{if(el&&el.getAttribute?.('aria-pressed')!==String(b))el.setAttribute('aria-pressed',String(b))};
 hide(n.Bar,false);hide(n.Rotate,flat);hide(n.Front,flat);hide(n.Angles,flat);
 press(n.Pan,mode==='pan');press(n.Rotate,mode==='rotate');
 if(n.Plus)n.Plus.disabled=cs.scale>=5.55;
 if(n.Minus)n.Minus.disabled=cs.scale<=.5;
 write(n.Scale,Math.round(100*cs.scale)+'%');
 if(!flat){
  const v=cs.view||panes[0]?.m?.view;
  if(v){const a=Math.round(v[0]),b=Math.round(v[1]);write(n.Angles,(a?(a<0?'左':'右')+Math.abs(a)+'°':'正面')+' · 俯視 '+b+'°')}
 }
 const touch=typeof window.matchMedia==='function'&&window.matchMedia('(pointer:coarse)').matches;
 write(n.Hint,picking?'點選起火位置，拖曳仍可調整視角':touch?(mode==='rotate'?'單指旋轉，雙指平移或縮放':'單指平移，雙指縮放'):flat?'拖曳平移，滾輪或雙指縮放':mode==='rotate'?'拖曳旋轉，右鍵平移，滾輪縮放':'拖曳平移，中鍵旋轉，滾輪縮放');
 orbitCursor($('cv'));orbitCursor($('cvB'))
}
function restoreCamera(){
 dropGate();cs=emptyCamera();orbitModes[orbitKey()]='pan';
 if(canTouchGate())gateLabel(gateHint());
 syncOrbit();request()
}
// Orthographic screen transform. Keep the original world point under the
// pointer (or between the two fingers) throughout a pinch and a pan.
function orbitTransform(cv,x,y,endX,endY,mult){
 const rc=cv.getBoundingClientRect(),w=rc.width,h=rc.height;
 if(!w||!h||!Number.isFinite(mult)||mult<=0)return;
 const flat=orbitFlat(),basis=flat?h:w,offset=flat&&!opt.section&&inStudio()&&opt.labels?.11*Math.min(w*.0333,h*.047):0;
 const u=(x-rc.left-w/2)/w,v=(y-rc.top-h/2-offset)/basis;
 const scale=clamp(cs.scale*mult,.5,5.55),q=scale/cs.scale;
 cs.panX=cs.panX*q+u*(1-q)+(endX-x)/w;
 cs.panY=cs.panY*q+v*(1-q)+(endY-y)/basis;
 cs.scale=scale
}
function zoom(mult){
 dropGate();const cv=$('cv'),r=cv.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
 orbitTransform(cv,x,y,x,y,mult);syncOrbit();request()
}
function orbitTurn(cv,dx,dy,front=false){
 if(orbitFlat())return;
 const m=panes[0]?.m,rc=cv.getBoundingClientRect();
 if(!m?.view||!rc.width||!rc.height)return;
 const v=(cs.view||m.view).slice();
 // Commit any screen translation to the world-space pivot exactly once.
 // A point anywhere on the central ray projects to the same pixel. For a
 // cutaway, prefer its centre plane over a point floating beyond the wall.
 if(cs.panX||cs.panY){
  const f=camera(m,opt,cs,rc.width,rc.height),d=m.axes(v[0],v[1])[2];
  const axis=Math.abs(d[1])>.28?1:Math.abs(d[2])>.74?2:0;
  let shift=clamp((m.view[axis+2]-f.v[axis+2])/d[axis],-.76*v[5],.76*v[5]);
  // When an actual face is under the centre use it rather than a
  // camera plane. Ignore stale depth data during redraws.
  const frame=panes[cv===$('cvB')?1:0]?.frame;
  if(frame?.eye?.Z&&frame.v.every((x,i)=>Math.abs(f.v[i]-x)<(i<2?.0001:2/frame.sc))){
   const depth=frame.eye.Z[(frame.h>>1)*frame.w+(frame.w>>1)];
   if(depth>-99)shift=depth-m.dot(f.v.slice(2,5),d)
  }
  for(let k=0;k<3;k++)v[k+2]=f.v[k+2]+d[k]*shift;
  cs.panX=cs.panY=0
 }
 // Drag the near face with the hand. World-up is fixed, so there is no
 // roll, pole crossing or back-wall surprise on an interior cutaway.
 const gain=clamp(148/rc.width,.09,.28)/Math.sqrt(Math.max(1,cs.scale));
 let yaw=v[0]-dx*gain;
 v[0]=front?0:isBoat()||opt.cam==='exterior'?((yaw+180)%360+360)%360-180:clamp(yaw,-75,75);
 v[1]=front?0:clamp(v[1]+dy*gain*.82,0,85);
 cs.view=v;cs.moved=true
}
function bind(cv){
 const pointers=new Map();
 let blockUntil=0,wheelTimer,gesture=null;
 cv.style.touchAction='none';
 function two(){
  const [a,b]=pointers.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)}
 }
 function stopTap(p){p.moved=true;p.mark=null;p.pick=false}
 function drag(mode){
  if(orbitDrag?.cv===cv&&orbitDrag.mode===mode)return;
  dropGate();orbitDrag={mode,cv};syncOrbit()
 }
 function finish(id,cancel=false){
  if(!pointers.delete(id))return;
  if(cancel)for(const q of pointers.values())stopTap(q);
  if(pointers.size){
   for(const q of pointers.values()){stopTap(q);q.mode='pan'}
   drag('pan');return
  }
  if(orbitDrag?.cv===cv)orbitDrag=null;
  dropGate();syncOrbit();request()
 }
 // Safari trackpad pinch is a native gesture; touch screens use the
 // two-pointer branch below. Never count a pinch twice.
 function centre(e){
  const r=cv.getBoundingClientRect();
  return {x:e.clientX??r.left+r.width/2,y:e.clientY??r.top+r.height/2,scale:e.scale||1}
 }
 cv.addEventListener('gesturestart',e=>{
  e.preventDefault();if(!pointers.size){gesture=centre(e);dropGate()}
 },{passive:false});
 cv.addEventListener('gesturechange',e=>{
  e.preventDefault();if(!gesture||pointers.size)return;
  const p=centre(e);orbitTransform(cv,gesture.x,gesture.y,p.x,p.y,p.scale/gesture.scale);
  gesture=p;request(true)
 },{passive:false});
 cv.addEventListener('gestureend',e=>{e.preventDefault();if(gesture){gesture=null;request()}},{passive:false});
 cv.addEventListener('wheel',e=>{
  e.preventDefault();
  if(pointers.size||gesture)return;
  const rc=cv.getBoundingClientRect(),x=e.clientX??rc.left+rc.width/2,y=e.clientY??rc.top+rc.height/2;
  const unit=e.deltaMode===1?16:e.deltaMode===2?rc.height:1;
  const factor=Math.exp(-clamp(e.deltaY*unit*(e.ctrlKey?.009:.002),-.29,.29));
  dropGate();orbitTransform(cv,x,y,x,y,factor);
  if(typeof setTimeout==='function'&&typeof clearTimeout==='function'){
   clearTimeout(wheelTimer);request(true);wheelTimer=setTimeout(()=>request(),110)
  }else request()
 },{passive:false});
 cv.onpointerdown=e=>{
  if(e.button>2||pointers.has(e.pointerId))return;
  gesture=null;if(e.button===1)e.preventDefault?.();
  const primary=!pointers.size&&!(e.button>0)&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey;
  const mark=primary&&!picking?gateAt(e,cv):null;
  const mode=orbitFlat()||e.shiftKey||e.ctrlKey||e.button===2?'pan':e.button===1?'rotate':orbitMode();
  const x=e.clientX,y=e.clientY;
  pointers.set(e.pointerId,{x,y,mode,mark,pick:primary&&picking,pane:panes[0],state:cs,moved:false,lim:e.pointerType==='touch'?8:5});
  cv.setPointerCapture?.(e.pointerId);
  if(pointers.size>1){
   for(const q of pointers.values()){stopTap(q);q.mode='pan'}
   drag('pan')
  }else{showGate(mark,cv);orbitCursor(cv)}
 };
 cv.onpointermove=e=>{
  const p=pointers.get(e.pointerId);
  if(!p){
   if(!e.buttons&&e.pointerType!=='touch'&&!pointers.size){showGate(gateAt(e,cv),cv);orbitCursor(cv)}
   return
  }
  if(p.state!==cs){finish(e.pointerId,true);return}
  const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y;
  if(!p.moved&&Math.hypot(dx,dy)<p.lim)return;
  stopTap(p);
   if(pointers.size>1){
   const a=two();p.x=x;p.y=y;const b=two();
   orbitTransform(cv,a.x,a.y,b.x,b.y,a.d>4&&b.d>4?b.d/a.d:1)
  }else{
   drag(p.mode);
   if(p.mode==='rotate')orbitTurn(cv,dx,dy);
   else orbitTransform(cv,p.x,p.y,x,y,1);
   p.x=x;p.y=y
  }
  request(true)
 };
 cv.oncontextmenu=e=>e.preventDefault();
 cv.onpointerup=e=>{
  const p=pointers.get(e.pointerId);if(!p)return;
  const tapOnly=pointers.size===1&&!p.moved&&p.state===cs&&p.pane===panes[0]&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<p.lim;
  finish(e.pointerId);
  if(tapOnly&&p.pick&&picking){blockUntil=Date.now()+500;igniteAt(e,cv)}
  else if(tapOnly&&p.mark&&!picking){
   blockUntil=Date.now()+500;changeGate(p.mark.a,undefined,cv===$('cvB')?1:0)
  }else if(!tapOnly)blockUntil=Date.now()+380
 };
 cv.onpointercancel=cv.onlostpointercapture=e=>finish(e.pointerId,true);
 cv.onpointerleave=()=>{if(!pointers.size){dropGate();orbitCursor(cv)}};
 cv.ondblclick=e=>{if(Date.now()>blockUntil&&!picking&&!gateAt(e,cv))restoreCamera()}
}

// Invisible projected hit areas keep thin doors operable at all zoom levels.
function mapDoorTargets(canvas,p){
 const {frame:f,o,m}=p;
 if(!f||isBoat()||o.section||['roof','exterior','demo'].includes(o.cam))return;
 const studio=o.cam==='studio',{sc,ft,w,h,project}=f;
 if(studio&&![0,1,2,4,7].includes(o.unit))return;
 const css=canvas.getBoundingClientRect?.().width||w,px=w/Math.max(1,css);
 const visibleRows=(o.end??15)-(o.start??0)+1;
 const yaw=(f.v?.[0]||0)*Math.PI/180,el=(f.v?.[1]||0)*Math.PI/180;
 const aperture=Math.max(.23,Math.cos(yaw)),rowHeight=3.6*sc*Math.cos(el);
 const hot=o.f??0;
 f.signalHits=[];
 const occupied=[];
 function tag(a,x,y,z,solo=false,priority=true,step=false){
  const [u,v]=project([x,y,z]);
  if(u<0||u>w||v<0||v>h)return;
  const size=studio?Math.min(23*px,Math.max(12*px,ft*.918),sc*1.4):Math.min(20*px,sc*aperture*(step?1.24:1.57),rowHeight*.54);
  const letter=!!o.labels&&size>=10.45*px&&(priority||visibleRows<4||size>16.5*px);
  let r=letter?size*.747:Math.min(5.4*px,sc*aperture*.63,rowHeight*.32);
  if(r<.77*px)return;
  let ww=letter?r*2.07:r*2,hh=2*r;
  if(a.key==='pipe')hh=Math.min(hh,sc*(serviceHatch.head-serviceHatch.sill));
  if(!priority&&!studio&&visibleRows>3&&!letter&&step&&sc<6.1*px)return;
  if(occupied.some(b=>Math.abs(u-b.u)<(ww+b.w)*.52&&Math.abs(v-b.v)<(hh+b.h)*.52))return;
  occupied.push({u,v,w:ww,h:hh});
  f.signalHits.push({a,x:u,y:v,w:ww,h:hh})
 }
 if(studio){
  if(o.unit===0){tag(gateUnit(o,1),-1.86,-2.19,1.04);tag(gateUnit(o,2),2.08,-2.19,1.04)}
  else if(o.unit===7){
   const {sill,head,route}=p.G.layout.paths.at(-1);
   tag(gateUnit(o,2),.11,route[0][1],3.6+(sill+head)/2)
  }
  else if(o.unit===1){tag(gateUnit(o,1),1.35,1.38,1.04);tag(gateUnit(o,2),0,-.67,1.76)}
  else tag(gateUnit(o,1),0,-2.19,1.04);
 }else{
  const lo=m.opts.start??0,hi=m.opts.end??15,rows=Array.from({length:hi-lo+1},(_,i)=>lo+i);
  // Prioritize taps on the fire floor when targets overlap.
  rows.sort((a,b)=>Math.abs(a-hot)-Math.abs(b-hot));
  for(const i of rows){
   if(i!==hot&&rowHeight<5.5*px)continue;
   for(const d of floorDoors){
    if(o.cam==='specialview'&&!['outer','inner'].includes(d.key))continue;
    tag(gateUnit(o,d.key,i),d.x,d.service?-2.13:-4.647,i*3.6+(d.service?(d.sill+d.head)/2:1.13),false,i===hot,d.service)
   }
  }
 }
}
// The quick action always describes the stair next to the selected fire room.
// Other floors can be edited directly at the front of each landing.
function nearbyLanding(o){
 if(o.cam==='specialview')return 'inner';
 if(o.cam==='balcony')return 'outdoor';
 return ({safe:'safe',read:'safe',office:'outdoor',outdoor:'outdoor',classroom:'inner',outer:'inner',inner:'inner'})[o.src]||'open'
}
function pileBurning(a,index=0){
 return !!panes[index]?.G?.starts?.some(s=>s.pile&&s.t<=opt.time&&s.f===a.i&&stairFuels[s.s]===a.key)
}
function syncLandingControl(){
 const el=$('stairFuel');if(el.hidden)return;
 const k=nearbyLanding(opt),a=gateUnit(opt,stairFuels[k],opt.f);
 const burning=a.shut&&pileBurning(a);
 const verb=burning?'重設並淨空':a.shut?'移除紙箱':'堆放紙箱';
 const text=(opt.f+1)+'F '+({safe:'室內梯',open:'一般梯',inner:'特別梯',outdoor:'戶外梯'})[k]+' · '+verb;
 if(el.textContent!==text){
  el.textContent=text;el.setAttribute('aria-pressed',String(a.shut));
  el.title=burning?'紙箱已起火。保留目前門況並從零秒重新示範淨空情境。':a.name+' · '+verb;
 }
 el.disabled=picking
}
function syncDoorLegend(){
 const tower=!inStudio()&&!isBoat()&&!['demo','roof','exterior'].includes(opt.cam);
 const showSpecial=tower||inStudio()&&opt.unit===0&&!opt.section;
 show('doorLegend',tower||inStudio()&&!opt.section&&[0,1,2,4,7].includes(opt.unit));
 show('stairFuel',tower&&!duo);if(tower&&!duo)syncLandingControl();
 show('focusPair',tower);show('doorSelection',showSpecial&&!duo);
 if(!showSpecial)return;
 if(tower)put('focusPair',comparingLandings()?'回到全棟':['specialview','balcony','stairs'].includes(opt.cam)?'回到全棟':['outdoor','office'].includes(opt.src)?'放大戶外梯':['safe','read','open','lab'].includes(opt.src)?'放大梯間':'放大兩道門');
 if(duo)return;
 const f=opt.f||0;
 put('doorFloor',tower?(f+1)+'F':'');
 for(const [id,k,bit,word] of [['doorOne','outer',1,'第一道'],['doorTwo','inner',2,'第二道']]){
  const a=gateUnit(opt,tower?k:bit,f),enabled=a.shut,el=$(id);
  el.textContent=word+'門';
  el.className='doorState '+(enabled?'unlatched':'latched');
  el.setAttribute('aria-label',a.name+(enabled?'已開啟，按下關門':'已關閉，按下開門'));
  el.setAttribute('aria-pressed',String(enabled));el.disabled=picking;
  el.onclick=()=>{if(!picking)changeGate(a)}
 }
}
function jumpSpecial(){
 if(isBoat()||inStudio()||['roof','demo','exterior'].includes(opt.cam))return;
 const was=running;
 dropGate();picking=false;cs=emptyCamera();
 if(comparingLandings()){
  duo=false;delete opt.landingPair;delete opt.closureLesson;delete opt.alt;opt.cam='main';opt.line=false;
  rebuild(true,true);if(was)play(true);return
 }
 opt.cam=['specialview','balcony','stairs'].includes(opt.cam)?'main':['outdoor','office'].includes(opt.src)?'balcony':['safe','read','open','lab'].includes(opt.src)?'stairs':'specialview';opt.line=false;
 rebuild(true,true);if(was)play(true)
}

const $=id=>document.getElementById(id),tap=(id,fn)=>$(id).onclick=fn, on=(id,fn)=>$(id).onchange=fn, show=(id,v)=>{const el=$(id);if(el.hidden!==!v)el.hidden=!v}, put=(id,s)=>{const el=$(id);if(el.textContent!==String(s))el.textContent=s}, html=(id,s)=>{const el=$(id);if(el.tagName==='SELECT'&&el.__choices===s)return;if(el.tagName==='SELECT')el.__choices=s;el.innerHTML=s};
let picking=false,preferredLine=false;const inStudio=()=>opt.cam==='studio';
const isBoat=()=>opt.variant==='ship',displayOnly=()=>isBoat()||['demo','roof'].includes(opt.cam),down=(id,v)=>$(id).setAttribute('aria-pressed',String(!!v));
let opt=initial(),memo={},duo=false,cs=emptyCamera(),raf=0,running=false,last=0,fast=false,t0=0,panes=[],cache={},fog=new Image(),extraOpen=false;
const nPad=i=>String(i+1).padStart(2,'0'),fmtn=n=>n==null?'未連通':sl(n)+' 秒',nameOf=(obj)=>obj?obj.label:'—';
function opts(obj){return Object.entries(obj).map(([k,n])=>'<option value="'+k+'">'+n+'</option>').join('')}
const byId=arr=>Object.fromEntries(arr.map(k=>[k,rnames[k]]));
const floors=Array.from({length:16},(_,i)=>(i+1)+'F');
for(let id of ['floor','floorB','targetFloor'])html(id,opts(floors));
for(let id of ['source','sourceB'])html(id,opts(byId(sources)));
const fieldIds=defects.map(d=>d[0]);
const startSchool=()=>({...initial(8),src:"read",defects:{...initial(8).defects,read:true,safe:true},gateRows:{safe:8},line:false,cam:"main",time:84,rate:2}),newBoat=(i=0)=>({...initial(),variant:'ship',topic:i,cam:boats[i][1],dry:i===4,bits:boats[i][2],f:0,time:0});
function comparingLandings(){return duo&&!!opt.landingPair&&opt.variant==='school'&&opt.cam!=='studio'}
function liningPair(o=opt){return o.cam==='studio'&&o.unit===14}
const compareSettings=o=>{if(liningPair(o))return {...o,proof:'d',alt:undefined};if(fanPair()&&o===opt)return o.refFan?{...o,...o.refFan,refFan:undefined,fanCompare:false}:fanReference(o);if(duo&&o.alt&&!o.real)return pinRight(o);if(o.section)return {...o,mask:0,steps:undefined};if(o.cam==='studio')return {...opposite(o),steps:undefined};let clone={...o,steps:undefined};if(isBoat()){clone.valves=undefined;clone.bits=marineMask(o)?0:boats[o.topic][2]||15;clone.dry=false}
 else{clone.gateRows=undefined;clone.defects=Object.entries(o.defects).some(([k,v])=>!stairFuelKey(k)&&v)?{}:makeDef(cases[o.lesson][5]);if(o.cam!=='demo'){for(const k of Object.values(stairFuels))setFloorMask(clone,k,floorMask(o,k))}}return clone}
// Hold one parked view per scene. The solver and geometry may only be reused
// for identical inputs. Time, camera and display switches are checked again
// when painting, so a cached picture cannot mask changes in the simulation.
const panePool=new Map(),poolLimit=128*1024*1024;
function sceneId(o){
 return o.variant==='ship'?'ship:'+o.topic:o.cam==='studio'?'unit:'+sectionIndex(o):'school'
}
function sceneInputs({time,rate,labels,smoke,...model}){
 return JSON.stringify([duo,model])
}
function parkScene(group){
 if(!group.inputs||group.some(p=>p.o.section||p.G?.maxTime>480))return;
 let bytes=0;
 for(const p of group){
  // Keep the depth map. Transient smoke buffers are rebuilt on demand.
  const eye=p.frame?.eye;
  if(eye){eye.surface=eye.pix=eye.rgba=null;bytes+=eye.Z.byteLength}
  bytes+=p.bg.width*p.bg.height*8;
  for(const g of p.m.groups||[])bytes+=g.v.length*10+(g.calc?.byteLength||0)+(g.colors?.byteLength||0);
 }
 if(bytes>poolLimit)return;
 for(const p of group){
  if(!p.screen||!p.drawn||p.picture)continue;
  const snap=document.createElement('canvas');
  snap.width=p.screen.width;snap.height=p.screen.height;
  snap.getContext('2d').drawImage(p.screen,0,0);
  p.picture=snap;p.screen=null
 }
 group.bytes=bytes;
 panePool.set(group.scene,group);
 let cost=0;for(const view of panePool.values())cost+=view.bytes;
 while(panePool.size>6||cost>poolLimit){
  const [key,view]=panePool.entries().next().value;
  cost-=view.bytes;panePool.delete(key)
 }
}
function scenePanes(previous,keepFlow){
 const scene=sceneId(opt),inputs=sceneInputs(opt);
 if(previous.length&&previous.scene!==scene){
  const found=panePool.get(scene);
  panePool.delete(scene);
  parkScene(previous);
  if(!keepFlow&&found?.inputs===inputs&&found.every(p=>!p.G||p.G.maxTime>=opt.time)){
   for(const p of found){p.o.time=opt.time;p.o.rate=opt.rate}
   return found
  }
 }
 const result=[fresh(opt,keepFlow&&previous[0]?.G)];
 if(duo)result.push(fresh(compareSettings(opt),keepFlow&&previous[1]?.G));
 result.scene=scene;result.inputs=inputs;
 return result
}
function fresh(v,previous){let obj={...v,defects:{...v.defects}},m;
 // The section uses the opening graph directly. Build the large mesh only for 3D and GLB.
 if(v.section||fullLine(v)||v.cam==='studio'&&v.line){obj.start=0;obj.end=15;m={opts:obj,sectionOnly:true}}else m=create(obj);
 return {o:obj,m,G:isBoat()?null:(previous||smokeModel(obj)),bg:document.createElement('canvas'),frame:null,key:v.section||v.line&&v.cam==='studio'?null:v.cam==='studio'?teachKey(v,shots):fullLine(v)?null:shotFor(v,shots),res:''}}
function still(key){
 if(!key||!pics[key])return null;
 if(!cache[key]){let image=new Image();cache[key]=image;
 // Retain only recently visited 3D backgrounds. Full size bitmaps are costly on a projector laptop.
 const oldKeys=Object.keys(cache);if(oldKeys.length>6){
  let k=oldKeys.find(n=>n!==key&&!panes.some(v=>v.key===n));if(k){cache[k].onload=null;delete cache[k]}
 }
 image.onload=()=>{for(let s of panes)if(s.key===key)s.res='';request()};if(pics[key])image.src=pics[key]}
 return cache[key]
}
const lessonLogo=$('brandImage');
lessonLogo.addEventListener('load',()=>{
 if(burnLesson.active)burnLesson.redraw();else request()
});
function paintPane(i,canvas,quick=false,dims=null){
 let p=panes[i];if(!p)return;
 let rect=canvas.getBoundingClientRect(),d=quick?Math.min(.92,820/Math.max(rect.width,rect.height)):Math.min(Math.max(devicePixelRatio||1,1.5),2020/Math.max(1,rect.width,rect.height));
 let W=dims?dims[0]:Math.max(2,Math.round(rect.width*d)),H=dims?dims[1]:Math.max(2,Math.round(rect.height*d)),key=[W,H,cs.scale,cs.panX,cs.panY,cs.view?.join(),cs.moved,opt.labels,opt.line,quick,opt.showArrivalTimes].join('|');
 p.o.labels=opt.labels;p.o.smoke=opt.smoke;
 if(p.o.section){
   const status=paintSection(canvas,p,opt.time,W,H,fog);
   lessonMark(canvas,lessonLogo,{y:.723,scale:.86});return status
 }
 if(p.key)key+='|image'+(cache[p.key]?.naturalWidth||0);
 const stamp=[key,opt.time,opt.smoke!==false,picking,fog.naturalWidth,cs.detail,roomView,lessonLogo.naturalWidth||0].join('|');
 if(!dims&&!quick&&key===p.res&&p.drawn===stamp){
  if(p.picture){
   if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
   canvas.getContext('2d').drawImage(p.picture,0,0);p.picture=null;p.screen=canvas
  }
  if(p.screen===canvas)return displayOnly()?null:p.G.at(opt.time)
 }
 p.picture=null;p.screen=dims||quick?null:canvas;p.drawn=p.screen?stamp:'';
 if(key!==p.res){
 let im=still(p.key);
 if(!dims&&i===0&&hoveredGate)dropGate();p.o.line=opt.line;p.frame=inStudio()?classroomBack(p.bg,p.m,p.o,p.G,cs,W,H,im,quick):fullLine(opt)?towerBack(p.bg,p.m,p.o,cs,W,H):background(p.bg,p.m,p.o,cs,W,H,im,quick);p.res=key}
 let status;
 if(inStudio()){
  status=paintStudio(canvas,p.bg,p.frame,p.m,p.o,p.G,opt.time,fog,{quick,picking:picking&&(i===0||liningPair())&&!dims});
  if(!quick)partNotes(canvas,p)
 }else{
  status=fullLine(opt)?towerStroke(canvas,p.bg,p.frame,p.m,p.o,p.G,opt.time,fog,{quick}):overlay(canvas,p.bg,p.frame,p.m,p.o,p.G,opt.time,fog,{fast:quick})
 }
 // Cached views already include the imprint. Reapply only on fresh frames
 // so revisiting a topic or pausing it never darkens the watermark.
 // The floor plan can be narrower than the viewport on a phone.
 // Keep the imprint under the active area, within the projected drawing.
 const compact=W<H;
 lessonMark(canvas,lessonLogo,liningPair()?{y:compact?.686:.79}:isBoat()?{y:compact?.62:.71}:
     compact?{y:.5+.176*W/H}:inStudio()?{y:.703}:{y:.748,scale:1.13});
 mapDoorTargets(canvas,p);return status
}
function horizon(){return Math.max(autoHorizon(),panes[0]?.holdTime||0)}
function autoHorizon(){if(inStudio()&&opt.real&&duo&&opt.unit===11)return 402;if(inStudio())return Math.max(...panes.map(p=>p.G.maxTime));return Math.max(...panes.map(s=>s.G?.maxTime||0),40)}
function nextIgnition(){
 return panes[0]?.G.flow?.roomHeat?.spread.find(s=>s.t>opt.time+1e-6)
}
tap('heatTower',()=>{
 const target=nextIgnition();if(target)atTime(target.t+2)
});
function paint(quick){
 syncOrbit();
 show("returnFloor",cs.detail!=null&&!inStudio()&&!isBoat()&&opt.line);
 if(hoveredGate&&panes[0]?.frame&&!panes.some(p=>p.frame?.gateHits?.includes(hoveredGate)))dropGate();
 let stats=paintPane(0,$('cv'),quick);if(duo)paintPane(1,$('cvB'),quick);if(!stats)return;if(hasVent(opt))updateVent();if(opt.section){sectionFeedback(stats);return}if(inStudio()){frameFeedback(stats);layerReading(stats);return}
 syncLandingControl();
 syncSmokeLimits();
 if(comparingLandings()){
  show('heatTower',false);
  for(let i=0;i<2;i++){
   const p=panes[i],k=nearbyLanding(p.o),f=p.o.f,mask=floorGates(p.o,f),has=!!mask[stairFuels[k]];
   const on=p.G.starts.find(a=>(a.pile||a.landing)&&a.s===k&&a.f===f&&a.t<=opt.time);
   const open=mask[k]&&(k!=='inner'||mask.outer);
   const room=p.G.flow.roomHeat.rooms.find(r=>r.source.f===f&&r.source.s===p.o.src);
   const sm=room?.layerAt(opt.time);
   const height=sm&&sm.c>.001?(sm.h<.015?'室內煙層近地面':'室內煙層離地 '+sm.h.toFixed(2)+' m'):'尚未蓄煙';
   const stair=p.G.node(k,f).bin;
   const status=stairReading(p.o,stair,opt.time,has);
   const liveId=i?'smokeNowB':'smokeNowA';
   const local=p.G.flow.sample(stair,opt.time).index;
   if(!$(liveId).hidden)put(liveId,(sm?'室內 '+sm.index.toFixed(1)+'%　':'')+'平台 '+local.toFixed(1)+'%'+(has?' · 有雜物':' · 無紙箱')+'　'+status);
   const el=$(i?'capB':'capA'),text=(f+1)+'F 梯門'+(open?'開啟':'關閉')+'　'+(opt.closureLesson&&room?height:has?'有雜物':'無紙箱');
   if(el.textContent!==text)el.textContent=text;
   el.style.color=opt.closureLesson?(open?'#a63e0a':'#006c69'):on?'#a63e0a':has?'#834f0c':'#006c69'
  }
 }else showThermal('heatTower',stats,panes[0],true);
 const jump=nextIgnition(),readout=$('heatTower');
 if(readout.disabled!==!jump)readout.disabled=!jump;
 const tip=jump?'跳至下一處延燒 · '+(jump.f+1)+'F '+rnames[jump.s]+'（'+jump.spread+'）':'';
 if(readout.title!==tip)readout.title=tip;
 let G=panes[0].G,ti=opt.time,isFl=stats.highest&&ti>=stats.entry;
 $('seek').value=ti;put('time',sl(ti)+' 秒');
 let high=stats.highest,lead=high?high.z.toFixed(1)+' m':'尚未上升';
 const outlet=opt.cam==='balcony'?G.flow?.outdoorAt(ti,opt.f):null;
 const ventState=outlet?(opt.f+1)+'F '+(outlet.blocked?'開口遭封堵':outlet.outflow>.001?'煙向戶外排出':'對外開口暢通'):'';
 put('shortStatus',opt.smoke===false?'已隱藏煙流':outlet?ventState:isFl?'煙前緣 '+lead+' · '+stats.top+'F':(opt.f+1)+(G.starts[0]?.smokeOnly?'F 放煙':'F 起火'));
 put('live',isFl?'最高豎向煙前緣 '+lead+'　達 '+stats.top+'F':'起火層 '+(opt.f+1)+'F　尚無跨層煙流');
 let ar=G.arrivals[15].first;put('entry',isFinite(stats.entry)?sl(stats.entry)+' 秒':'未連通');put('top',ar?sl(ar.t)+' 秒':'未連通');
 let txt=isFl?''+rnames[high.k]+'的煙前緣距一樓地面 '+lead+'。':'';
 let q=G.arrivals[stats.top-1].hall;
 if(stats.top>opt.f+1)txt+=stats.top+'F 走廊'+(q&&q.t<=ti?'已有煙進入。':'尚未有煙進入。');
 else txt+=(G.arrivals[opt.f].hall?.t??Infinity)<=ti?'煙已進入起火層走廊。':'煙尚未到達起火層走廊。';
 if(opt.secondary&&ti>=opt.secondary.time&&G.starts.some(s=>s.t===opt.secondary.time&&!s.spread))txt='已加入第二起火點。示範時間 '+sl(ti)+' 秒。最高有煙樓層 '+stats.top+'F。';
 if(opt.src==='office'){
 const at=k=>(G.node(k,opt.f)?.t??Infinity)<=ti;
 txt=at('outdoor')?'煙已到達戶外梯，留意鄰戶外窗到平台的路徑。':at('window')?'煙已經從鄰戶外窗逸出，正逼近戶外平台。':'觀察鄰戶外窗，梯門與外窗可以分開操作。'
 }
 if(opt.lesson===8&&['classroom','outer','inner'].includes(opt.src)||opt.cam==='specialview'){const at=k=>G.node(k,opt.f).t<=ti;txt=at('inner')?'煙已到達起火層梯間。':at('outer')?'煙已進入排煙室，尚未到達梯間。':at('classroom')?'煙仍在教室這一側。':'排煙室與梯間尚未見煙。'}
 if(outlet)txt=outlet.blocked?'這層的對外開口被封住，煙仍可沿梯間上升。':'每層保留對外開口，讓煙直接散向戶外。';
 if(duo){let ref=panes[1].G.at(ti);txt='已抵達煙流測點的樓層數　第一圖 '+stats.levels.size+' 層　｜　第二圖 '+ref.levels.size+' 層。'}
 if(!duo&&opt.smoke===false)txt='煙流已隱藏，計時與到達資料仍按設定計算。';if(opt.cam==='exterior')txt='外觀以透視方式顯示煙流，室內火源仍可見。';
 if(!opt.labels&&cs.moved)txt+='　連按兩下可回到原視角。';
 put('feedback',picking?'點選樓層與空間起火。右側是鄰戶，可再點外窗切換開關。':txt);ventFeedback()
}
function tick(t){raf=0;if(burnLesson.active)return;let quick=fast;fast=false;
 if(running){if(last)opt.time=pauseBefore(opt.time,Math.min(horizon(),opt.time+Math.min(1000,Math.max(0,t-last))*.001*opt.rate));last=t;if(opt.time>=horizon())play(false)}
 refreshPlayhead();paint(quick);if(lessonContext())demoText();else liveHint();if(running&&!raf)raf=requestAnimationFrame(tick)}
function request(quick=false){fast=quick;if(!raf)raf=requestAnimationFrame(tick)}
function play(v){if(v&&displayOnly())return;running=v;last=0;put('play',v?'暫停':'播放');if(v)request()}
function atTime(t){play(false);opt.time=clamp(t,0,horizon());refreshPlayhead();request()}
function navigate(i){if(!isBoat()&&!inStudio()){if(i===ix())loadScenario(startSchool());else atTime(opt.time+Math.sign(i-ix()));return}if(inStudio()){nextTopic(i);return}let ship=isBoat();let n=ship?boats.length:cases.length;
 i=(i+n)%n;loadScenario(ship?newBoat(i):initial(i))}
function loadScenario(s){play(false);picking=false;opt={...s};
 if(liveBuilding(opt)&&!inStudio()){opt.smokeLimit??=80;opt.stairSeconds??=towerPileSeconds}
 duo=!!s.landingPair;cs=emptyCamera();$('extras').open=false;$('side').scrollTop=0;rebuild(true)}
function tab(which){
 if(burnLesson.active){
  burnLesson.leave();
  if(!panes.length){
   if(which==='unit')switchTopic(0);else loadScenario(which==='ship'?newBoat():startSchool());
   return
  }
 }
 const curr=currentTab();if(onlyPenetrations||which===curr)return;
 memo[curr]={s:opt,pair:duo,cam:cs,stack:gateStack,msg:gateMessage,guide:lessonContext(),detailBack,preferredLine};
 const last=memo[which];
 if(!last){
  if(which==='unit')switchTopic(0);else loadScenario(which==='ship'?newBoat():startSchool());
  return
 }
 picking=false;play(false);opt=last.s;duo=last.pair;cs=last.cam;
 preferredLine=last.preferredLine;detailBack=last.detailBack;walkthrough=last.guide;
 gateOwner=opt;gateStack=last.stack;gateMessage=last.msg;gateSignature=gateFingerprint();
 $('side').scrollTop=0;rebuild(true)
}
function refreshGate(){if(inStudio())return;
 let small=isBoat()?optsBoat.map((d,i)=>[i,...d]):defects;
 let keys=opt.cam==='demo'?cases[detailLesson][5].split(' '):isBoat()?(opt.topic===0||opt.topic===4?[0,1,2,3]:[opt.topic-1]):[...new Set([...cases[opt.lesson][5].split(' '),...fieldIds.filter(k=>opt.defects[k])])].filter(k=>fieldIds.includes(k));
 const activeField=k=>opt.cam==='demo'||!retiredTowerPath(k)&&!stairFuelKey(k);
 const make=(a)=>a.filter(activeField).map(k=>'<label class="check"><input type="checkbox" data-gate="'+k+'"><span></span></label>').join('');
 html('quick',make(keys));let remaining=small.map(t=>t[0]).filter(k=>!keys.includes(k)&&activeField(k));
 show('extras',!isBoat()&&opt.cam!=='demo'&&remaining.length>0);html('more',make(isBoat()||opt.cam==='demo'?[]:remaining));put('moreTitle','其餘 '+remaining.length+' 個部位');
 for(let input of document.querySelectorAll('[data-gate]')){
 let k=input.dataset.gate;
 input.onchange=()=>{if(isBoat()){let b=marineSet(opt)[+k],d=marineMask(opt);saveMarine(opt,(d&b)===b?d&~b:d|b);if(opt.dry){opt.dry=false;opt.topic=0;opt.cam='doll';cs=emptyCamera();rebuild(true);return}}
 else{editPanel((k==='window'&&opt.cam!=='demo'?'鄰戶外窗':gateNames[k])+(k==='stairBlock'?(input.checked?'遭封堵':'恢復暢通'):(input.checked?'連通':'分隔')),()=>{if(opt.gateRows){const rows={...opt.gateRows};delete rows[k];opt.gateRows=Object.keys(rows).length?rows:undefined}if(input.checked)opt.defects[k]=true;else delete opt.defects[k]});return}rebuild(false)}}
 syncChecks()
}
function syncChecks(){if(inStudio())return;
 for(let input of document.querySelectorAll('[data-gate]')){
 let k=input.dataset.gate,arr=isBoat()?optsBoat[k]:defects.find(d=>d[0]===k).slice(1);
 let on=isBoat()?Boolean((1<<Number(k))&opt.bits):!!opt.defects[k];input.checked=on;
 input.nextElementSibling.textContent=arr[on?0:1];input.setAttribute('aria-label',arr[0]);floorCheck(input,k)}
 let b=!!(isBoat()?marineMask(opt):fieldIds.some(k=>!retiredTowerPath(k)&&!stairFuelKey(k)&&opt.defects[k]));
 put('restore',b?'全部分隔':'重現缺口');put('compare',duo?'回到單一模型':b?'並排比較分隔完整時':'並排比較有缺口時');
 if(!isBoat()||!duo){put('capA',b?'目前設定':'分隔完整');put('capB',b?'分隔完整':'預設缺口')}
}
function refreshTitle(){updateModes();syncOrbit();syncDoorLegend();if(inStudio()){refreshTheme();return}
 let ship=isBoat(),v=ship?boats[opt.topic]:cases[opt.lesson],demo=opt.cam==='demo',dry=ship&&opt.dry,cls=ship?boats:cases;
 $('schoolTab').className=ship?'':'active';$('boatTab').className=ship?'active':'';
 html('lesson',ship?opts(boats.map((c,i)=>nPad(i)+'　'+c[0])):'');if(ship)$('lesson').value=opt.topic;
 html('camera',ship?opts(bCam):'');if(ship)$('camera').value=opt.cam;
 for(let id of ['timebar','nums','listTimes','rates','ignition','smoke'])show(id,!displayOnly());
 show('pageNav',displayOnly());show('wetResult',displayOnly());show('params',!ship&&!demo);show('gateScope',!ship&&!demo&&opt.cam!=='roof');show('targetFloor',opt.scope==='pair');$('scope').value=opt.scope;$('targetFloor').value=opt.targetFloor;
 show('pathBox',!dry&&opt.cam!=='roof');show('compare',ship&&!dry);show('flip',!dry&&opt.cam!=='roof');
 if(ship){put('resetLesson','還原本情境');put('number','船舶分艙　'+v[0]);put('title',opt.wetSource===false?'破口封閉，重新比較沒有進水的狀態':opt.wetSource===true?'打開進水處，觀察分艙的效果':v[3]);put('lessonLine',v[4]);put('gateHelp','橘色表示通道開啟。每次切換均從乾艙重新比較。');
 put('setTitle','切換水密分隔');put('caution','船舶採靜態比較，每次切換都從乾艙開始。藍色顯示進水可達範圍，未推算實船進水時間或穩度。');
 let result=panes[0].m.opts,affected=result.affected||[];
 put('live',!isFlooding(opt)?'三層甲板與共用梯間':'12 個艙室中有 '+affected.length+' 艙進水');
 put('wetResult',!isFlooding(opt)?'由上而下辨認樓層、艙壁及交通開口。':result.shaftWet?'進水已經穿過中央梯間。':'本情境未經中央梯間傳遞。');
 put('feedback',opt.cam==='exterior'?'切換整船剖面可看見艙內狀態。':duo?'左圖 '+affected.length+' 艙進水，右圖 '+panes[1].m.opts.affected.length+' 艙進水。':!isFlooding(opt)?'拆層只改變觀看位置，實際甲板彼此相接。':opt.cam==='split'?'拆層圖保留各層積水位置。切回整船剖面可看連續的水流。':'目前有 '+affected.length+' 艙進水。每次切換都從乾艙重算。')}
 else{
 const origin=(opt.f+1)+'F '+rnames[opt.src]+(panes[0].G?.starts?.[0]?.smokeOnly?'放煙':'起火');
 put('number',demo?'建築構造　防火區劃牆':origin);
 put('title',demo?v[6]:'16 層全棟・'+origin);
 put('lessonLine',demo?v[7]:'點門或窗切換開關。點梯段可同時開關整座梯門，點平台可堆放紙箱。平台按累計受煙時間示範起火。');
 put('resetLesson','重設全棟')
 put('gateHelp',demo?'點圖上的構件或標字，觀察開口處的構造變化。':opt.scope==='all'?'同名開口套用於各層，從切換的時刻開始生效。':'未選樓層的出入口與牆面按完整分隔。外牆層間縫仍套用各層。');
 put('setTitle',demo?'切換構造狀態':'切換開口與通道');
 if(demo||opt.cam==='roof'){put('live',demo?'構造展示':'屋頂設備展示');put('wetResult',demo?'牆面的四處開口可分別操作。':'切回樓層剖面可播放煙流。');put('feedback',demo?'點選門、窗、管線與風管，觀察區劃牆上的四處開口。':'屋頂展示水箱、機房及空調設備。')}
 html('caution','<strong>教學示意</strong>　濃煙引燃採自訂指數。閃燃另以上層煙氣估溫達 600°C 且持續 3 秒標示。兩者都不能用來判定避難時限。');
 $('floor').value=opt.f;$('source').value=opt.src;$('horizontal').value=opt.vh;$('vertical').value=opt.vv;$('rate').value=String(opt.rate);
 put('event2',opt.secondary?sl(opt.secondary.time)+' 秒　'+(opt.secondary.f+1)+'F '+rnames[opt.secondary.src]:'未加入其他火源');$('remove').disabled=!opt.secondary;
 }
 show('ref',duo);show('capA',duo);$('area').className=(duo?'compare ':'')+(ratioFor(opt)<.65?'small':'');down('markers',opt.labels);down('smoke',opt.smoke!==false);
}
function cueList(){if(inStudio()){studyStops();return}
 if(isBoat()||displayOnly()){html('cues','');return}
 let G=panes[0].G,F=G.arrivals,focus=opt.src==='office'?[['鄰戶外窗',G.node('window',opt.f)?.t],['戶外梯',G.node('outdoor',opt.f)?.t]]:opt.lesson===8&&['classroom','outer','inner'].includes(opt.src)?[['排煙室',G.node('outer',opt.f)?.t],['特別安全梯',G.node('inner',opt.f)?.t]]:opt.lesson===9?[['戶外平台',G.node('outdoor',opt.f)?.t]]:[],items=[...focus,
 ['起火層走廊',F[opt.f].hall?.t],['進入豎道',G.at(0).entry],['上一層',F[opt.f+1]?.first?.t],['16F 通道',F[15].vert?.t],['16F 走廊',F[15].hall?.t]];
 if(Number.isFinite(G.flow?.flashAt))items.push(['閃燃示意',G.flow.flashAt]);let valid=items.filter((q,i)=>isFinite(q[1])&&items.findIndex(p=>p[1]===q[1])===i).sort((a,b)=>a[1]-b[1]);
 html('cues',valid.map(([a,t])=>'<button data-cue="'+t+'">'+a+' '+sl(t)+'s</button>').join(''))
}
$('cues').onclick=e=>{let b=e.target.closest('button[data-cue]');if(b)atTime(+b.dataset.cue+.0001)};
function values(){cueList();
 if(isBoat())return;
 put('showV',opt.vv.toFixed(1)+' m/s');put('showH',opt.vh.toFixed(2)+' m/s');
 put('speednote','水平 '+roundAt(opt.vh,2)+' m/s　垂直 '+roundAt(opt.vv,1)+' m/s');
 $('seek').max=horizon();opt.time=clamp(opt.time,0,horizon());put('end',opt.real?stamped(horizon()):horizon()+' 秒');if(inStudio()&&opt.real)put('speednote','觀測時間回放')
}
function ratesChanged(){
 stopDemo();
 opt.vh=+$('horizontal').value;opt.vv=+$('vertical').value;
 for(let p of panes){p.o.vh=opt.vh;p.o.vv=opt.vv;p.G=smokeModel(p.o);p.drawn='';p.picture=null}
 panes.inputs=sceneInputs(opt);values();listActions();request()
}
// Both panes share one teaching rule. Commit changes at the playhead,
// leaving the door, exhaust and previous ignition histories in place.
let limitPreview=false,limitShown=null;
function previewSmokeLimit(value){
 const a=value?'居室 '+value+'%':'關閉',b=value?'雜物 '+clutterLimit(value)+'%':'關閉';
 put('roomThreshold',a);put('pileThreshold',b);
 put('pileReduction',value?'堆放雜物時降低 60%':'濃度門檻');
 $('smokeLimit').setAttribute('aria-valuetext',a+'，'+b)
}
function syncSmokeLimits(force=false){
 const available=liveBuilding(opt)&&!inStudio();
 const value=available?towerLimitAt(opt,opt.time):null;
 const seconds=available?stairSecondsAt(opt,opt.time):0;
 if(available&&!comparingLandings()&&panes[0]?.G?.flow?.sample){
  const G=panes[0].G,f=opt.f,k=nearbyLanding(opt),room=G.node(opt.src,f)?.bin,has=floorGates(opt,f)[stairFuels[k]];
  const roomLevel=room?.room?'室內 '+G.flow.sample(room,opt.time).index.toFixed(1)+'%':'';
  const landing=G.node(k,f)?.bin;
  const stairLevel=landing?'平台 '+G.flow.sample(landing,opt.time).index.toFixed(1)+'%　'+stairReading(opt,landing,opt.time,has):'';
  const levels=[roomLevel,stairLevel].filter(Boolean).join('　');
  show('limitMeter',!!levels);
  if(levels)put('limitMeter',(f+1)+'F 即時指數　'+levels)
 }else show('limitMeter',false);
 if(available){
   let rule=seconds?'延燒假設　平台 '+seconds+' 秒 · 雜物 '+clutterLimit(seconds)+' 秒':value?'示意引燃　居室 '+value+'% · 雜物 '+clutterLimit(value)+'%':'延燒假設已關閉';
   if(seconds&&!comparingLandings()&&panes[0]?.G?.node){
     const k=nearbyLanding(opt),a=panes[0].G.node(k,opt.f)?.bin;
     if(a?.smokeTicks&&opt.time>=a.t){
      const text=stairReading(opt,a,opt.time,!!floorGates(opt,opt.f)[stairFuels[k]]);
      rule='延燒假設　'+(opt.f+1)+'F '+(text.startsWith('累計')?'受煙 '+text.slice(3):text)
     }
   }
   if($('stairRule').textContent!==rule)put('stairRule',rule)
 }
 const stamp=[value,seconds,available&&comparingLandings()].join('|');
 if(!force&&limitShown===stamp)return;
 limitShown=stamp;
 show('limitPanel',available);show('stairRule',available);
 for(const id of ['smokeNowA','smokeNowB'])show(id,available&&comparingLandings());
 if(!available){limitPreview=false;return}
 if(!limitPreview){$('smokeLimit').value=String(value);previewSmokeLimit(value)}
 $('stairSeconds').value=String(seconds);
 put('stairDiscount',seconds?'無紙箱 '+seconds+' 秒　有紙箱 '+clutterLimit(seconds)+' 秒':'已關閉平台計時');
}
tap('stairRule',()=>{panel(true);$('stairSeconds').focus?.({preventScroll:true})});
$('smokeLimit').oninput=e=>{limitPreview=+e.target.value!==towerLimitAt(opt,opt.time);previewSmokeLimit(+e.target.value)};
$('smokeLimit').onpointercancel=$('smokeLimit').onblur=()=>{if(limitPreview){limitPreview=false;syncSmokeLimits(true)}};
on('stairSeconds',e=>{
 const value=+e.target.value,t=opt.time;
 if(!liveBuilding(opt)||inStudio()||!stairDurations.includes(value)||value===stairSecondsAt(opt,t))return;
 const log=(opt.stairLog||[]).filter(row=>row[0]<t-1e-9);
 if(log.length>=4096){syncSmokeLimits(true);return}
 recordTap();
 if(!t)opt.stairSeconds=value;
 else if((log.at(-1)?.[1]??opt.stairSeconds??towerPileSeconds)!==value)log.push([t,value]);
 opt.stairLog=log;
 gateCommit(value?'平台累計 '+value+' 秒 · 紙箱 '+clutterLimit(value)+' 秒':'已關閉平台計時')
});
on('smokeLimit',e=>{
 limitPreview=false;
 const value=+e.target.value,t=opt.time;
 if(!liveBuilding(opt)||inStudio()||!Number.isInteger(value)||value<0||value>100||value===towerLimitAt(opt,t)){
  syncSmokeLimits(true);return
 }
 const log=(opt.limitLog||[]).filter(row=>row[0]<t-1e-9);
 if(log.length>=4096){syncSmokeLimits(true);return}
 recordTap();
 if(!t)opt.smokeLimit=value;
 else if((log.at(-1)?.[1]??opt.smokeLimit??0)!==value)log.push([t,value]);
 opt.limitLog=log;
 gateCommit(value?'濃煙門檻 '+value+'% · 雜物 '+clutterLimit(value)+'%':'已關閉濃煙引燃')
});
function rebuild(full,keepFlow=false){
 if(liningPair()){duo=true;opt.proof='a';delete opt.alt;delete opt.flashAt;delete opt.rightFlashAt}
 play(false);if(!duo||!hasVent(opt))opt.fanCompare=false;if(!duo||opt.real||opt.fanCompare)delete opt.alt;if(!opt.fanCompare)delete opt.refFan;// Keep the control diagram independent when the playhead crosses a change on the left.
 if(duo&&liveBuilding(opt)&&!fanPair()&&!liningPair()&&!opt.alt)opt.alt=copyParts(compareSettings(opt));
 panes=scenePanes(panes,keepFlow);
 for(let p of panes)still(p.key);
 refreshTitle();if(full){refreshGate();$('floorB').value=opt.secondary?.f??Math.min(15,opt.f+1);$('sourceB').value=opt.secondary?.src??(opt.src==='lab'?'read':'lab')}else syncChecks();
 if(!isBoat()&&!opt.real)panes[0].holdTime=Math.ceil(opt.time||0);
 values();gateSync();demoUI();listActions();show('detailLink',false);sectionTitle();penTabs();layerPanel();
 syncSmokeLimits(true);
 request()
}
function flip(){
 if(isBoat()&&opt.dry)return;
 delete opt.alt;delete opt.refFan;opt.fanCompare=false;if(liveBuilding(opt))editPanel('切換全棟分隔',()=>{let ref=compareSettings(opt);opt.gateRows=ref.gateRows;opt.defects=ref.defects});else{opt={...compareSettings(opt)};rebuild(true)}
}
function camChange(cam){
 if(cam==='roof'||cam==='demo')stopDemo();
 opt.cam=cam;opt.line=false;if(cam==='demo'&&opt.lesson!==detailLesson){opt.lesson=detailLesson;refreshGate()}if(cam!=='demo'&&opt.lesson===detailLesson)opt.lesson=0;
 if(cam==='roof')duo=false;cs=emptyCamera();rebuild(true)
}
function toggleDuo(){if(opt.section||(!inStudio()&&!isBoat()))return;stopDemo();if(inStudio()&&opt.real&&!duo)opt.proof="a";if(inStudio()&&(opt.real&&[12,13].includes(opt.unit)||!opt.real&&!numPaths(opt.unit)))return;if(!isBoat()&&opt.cam==='roof'||isBoat()&&opt.dry)return;duo=!duo;cs=emptyCamera();rebuild(false)}
tap('compare',toggleDuo);tap('flip',flip);tap('restore',flip);
tap('focusPair',jumpSpecial);tap('schoolTab',()=>{panel(false);tab('school')});tap('boatTab',()=>{panel(false);tab('ship')});
function ix(){if(inStudio())return sectionIndex(opt);return isBoat()?opt.topic:opt.lesson}
for(let id of ['next','next2'])tap(id,()=>navigate(ix()+1));for(let id of ['prev','prev2'])tap(id,()=>navigate(ix()-1));
tap('resetLesson',()=>navigate(ix()));on('lesson',e=>{navigate(+e.target.value);e.target.blur()});on('camera',e=>{camChange(e.target.value);e.target.blur()});
for(let id of ['scope','targetFloor'])on(id,e=>{editPanel('變更開口樓層',()=>{opt.scope=$('scope').value;opt.targetFloor=+$('targetFloor').value});e.target.blur()});
for(let id of ['floor','source'])on(id,e=>{opt.f=+$('floor').value;opt.src=$('source').value;opt.secondary=null;clearActions(opt);opt.time=0;cs=emptyCamera();rebuild(false);e.target.blur()});
tap('home',restoreCamera);tap('plus',()=>zoom(1.23));tap('minus',()=>zoom(1/1.23));
tap('markers',()=>{opt.labels=!opt.labels;down('markers',opt.labels);request()});
tap('smoke',()=>{opt.smoke=opt.smoke===false;down('smoke',opt.smoke);request()});
tap('play',()=>{if(!running&&opt.time>=horizon())opt.time=0;play(!running)});
tap('zero',()=>{opt.time=0;refreshPlayhead();play(true)});tap('stepBack',()=>atTime(opt.time-1));tap('stepAhead',()=>atTime(opt.time+1));
$('seek').oninput=e=>atTime(+e.target.value);on('rate',e=>{opt.rate=+e.target.value;e.target.blur()});
$('horizontal').oninput=$('vertical').oninput=ratesChanged;
tap('defaultRate',()=>{$('horizontal').value=inStudio()?.5:.8;$('vertical').value=inStudio()?1.5:3.6;ratesChanged()});
tap('ignite',()=>{let f=+$('floorB').value,src=$('sourceB').value;
 if(f===opt.f&&src===opt.src){put('event2','此位置已有火源，請選其他位置。');return}
 opt.secondary={f,src,time:opt.time};rebuild(false)});
tap('remove',()=>{opt.secondary=null;rebuild(false)});
function project(){panel(false);let now=document.body.classList.toggle('projector');put('project',now?'退出投影':'投影');$('project').title=now?'退出投影':'投影模式';down('project',now);request()}
tap('project',project);
if(!document.fullscreenEnabled)show('fs',false);
tap('fs',()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.());document.addEventListener('fullscreenchange',()=>{put('fs',document.fullscreenElement?'離開全螢幕':'全螢幕');request()});
bind($('cv'));bind($('cvB'));new ResizeObserver(()=>request()).observe($('area'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false)});
window.onkeydown=e=>{
 if(burnLesson.active)return burnLesson.key(e);
 if(e.key==='Escape'&&!$('side').hidden&&!$('modal').open){panel(false);return}
 if(e.isComposing||e.target.isContentEditable||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
 if(!$('modal').open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!['INPUT','TEXTAREA'].includes(e.target.tagName)&&gateStack.length&&canTouchGate()){e.preventDefault();undoGate();return}
 if(e.key===' '&&e.target.tagName==='BUTTON'&&e.target.matches?.(':focus-visible')&&e.target.id!=='play')return;
 if(e.repeat&&!['[',']'].includes(e.key))return;
 if($('modal').open||e.altKey||e.ctrlKey||e.metaKey)return;if(e.target.tagName==='INPUT'&&e.target.type==='range'&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
 let k=e.key.toLowerCase(),act={' ':()=>!displayOnly()&&$('play').click(),arrowleft:()=>navigate(ix()-1),arrowright:()=>navigate(ix()+1),pagedown:()=>navigate(ix()+1),pageup:()=>navigate(ix()-1),home:restoreCamera,'r':()=>!displayOnly()&&$('zero').click(),'p':project,'c':toggleDuo,'l':()=>$('markers').click(),'b':()=>tab(isBoat()?'unit':'ship'),'i':startPick,'v':()=>{if(!isBoat())setView(!opt.line)},'[':()=>atTime(opt.time-1),']':()=>atTime(opt.time+1)};
 if(k==='escape'&&picking){arm(false);return}if(act[k]){e.preventDefault();act[k]()}else if(k==='escape'&&document.body.classList.contains('projector'))project()
};

const recordSeries=[];
function currentTab(){return inStudio()?'unit':isBoat()?'ship':'school'}
function updateModes(){
 const tabNow=currentTab(),studio=inStudio(),ship=isBoat();
 for(let a of ['unit','boat','school'])$(a+'Tab').className=(a==='boat'?'ship':a)===tabNow?'active':'';
 show('newSide',studio);show('oldSide',!studio);show('resetLesson',!studio);show('camera',ship);
 for(let a of ['inkTab','solidTab','setPoint'])show(a,!ship);
 down('inkTab',opt.line);down('solidTab',!opt.line);down('setPoint',picking);
 penTabs();put('setPoint',picking?'取消選點':'選起火點');
 if(studio){
 for(let id of ['timebar','smoke','sectionLaw'])show(id,true);
 for(let id of ['pageNav','ignition','resetLesson'])show(id,false);show('rates',!opt.real);
 }
}
function setView(line){if(isBoat()||opt.section)return;preferredLine=line;opt.line=line;picking=false;cs=emptyCamera();
 if(line&&!inStudio())opt.cam='main';rebuild(false)}
function switchTopic(i,free=true){
 if(!unitSeries.includes(i))i=0;
 free=true;
 detailBack=null;
 if(sectionNames[i]){
  opt=sectionLesson(i);cs=emptyCamera();picking=false;duo=true;rebuild(true);play(true);return
 }
 let s=newTheme(i,free);if([0,1,2,4].includes(i)){s.hrr='ultra';s.rate=4}
 if(i===14){s.hrr='fast';s.time=75;s.proof='a';s.rate=2}
 if(i===2){s.time=41}if(i===7){s.mask=1;s.pipeFloor=false;s.time=17}
 if(i===0){s.mask=0;s.time=32;s.ventBase='off'}s.line=i===14?false:preferredLine;s.labels=true;picking=false;play(false);
 opt=s;duo=i===14||s.real&&i===11;cs=emptyCamera();$('side').scrollTop=0;$('rates').open=false;rebuild(true)
}
function nextTopic(i){
 let a=unitSeries,ix=a.indexOf(sectionIndex(opt));
 let step=i-sectionIndex(opt);switchTopic(a[((ix<0?0:ix)+step+a.length)%a.length],!opt.real)
}
function arm(status){picking=status;show('pickNotice',status);play(false);updateModes();gateSync();$('area').className=$('area').className.replace(' picker','')+(picking?' picker':'');request()}
function startPick(){
 if(isBoat()||opt.section)return;
 stopDemo();
 if(picking){arm(false);return}
 if(!inStudio()&&(displayOnly()||opt.cam==="exterior")){opt.cam='main';opt.line=true;cs=emptyCamera();rebuild(false)}
 arm(true)
}
function setSrc(i,exact=null){
 const old=opt,free=old.real;
 let fresh=free?newTheme(old.unit,true):{...old};fresh.line=old.line;fresh.labels=old.labels;fresh.smoke=old.smoke;
 clearActions(fresh);fresh.point=i;fresh.exact=exact;fresh.time=0;if(free){duo=false;fresh.chair=old.chair;fresh.proof=old.proof}
 opt=fresh;picking=false;rebuild(true);play(true)
}
function igniteAt(e,cv){
 let idx=cv===$('cv')?0:1,p=panes[idx];if(!p?.frame)return;
 let rect=cv.getBoundingClientRect(),f=p.frame,x=(e.clientX-rect.left)*f.w/rect.width,y=(e.clientY-rect.top)*f.h/rect.height;
 const range=(pt)=>Math.hypot(pt[0]-x,pt[1]-y);
 if(!inStudio()){
 let list=[];for(let fl=p.m.opts.start??0;fl<=(p.m.opts.end??15);fl++)for(let sr of sources){
 if(opt.cam==='specialview'&&!['classroom','outer','inner'].includes(sr))continue;let nd=p.G.node(sr,fl);if(!nd)continue;let xyz=[nd.p[0],nd.p[1],fl*3.6+1.35],pt=f.project(xyz);
 list.push({d:range(pt),fl,sr})}
 let best=list.sort((a,b)=>a.d-b.d)[0];if(!best||best.d>f.sc*7){put('feedback','請點選剖面內的房間或梯間。');return}
 clearActions(opt);opt.f=best.fl;opt.src=best.sr;opt.secondary=null;opt.time=0;picking=false;rebuild(true);play(true);return}
 let {spots,zones}=p.G.layout,near=spots.map((q,i)=>({i,d:range(f.project([q.p[0],q.p[1],q.p[2]+.28]))})).sort((a,b)=>a.d-b.d)[0];
 if(near.d<=f.ft*1.11){setSrc(near.i);return}
 let candidates=[];
 for(let a of zones){
 let best=null;
 // Project the visible floor grid. In a section, a click anywhere between floor and ceiling selects that zone.
 if(f.line){
 let u=(x-f.x)/f.sc,v=(f.y-y)/f.sc;
 if(a.cy!=null){
   if(u>=.66&&u<=2.04&&v>=0&&v<=2.31)best={z:a.id,p:[u,a.cy,a.z],d:-1}
 }else if(u>=a.l-.082&&u<=a.r+.082&&v>=a.z-.195&&v<a.z+Math.min(a.h,4.37))best={z:a.id,p:[clamp(u,a.l+.225,a.r-.225),0,a.z],d:0}
 }else{
 for(let h of [0,.43,1.08,1.84,2.36])for(let px=a.l+.23;px<a.r-.11;px+=.14)for(let py=(a.cy||0)-a.d+.21;py<(a.cy||0)+a.d-.04;py+=.193){
 let pt=f.project([px,py,a.z+h]),d=range(pt)+h*.05*f.sc;if(!best||best.d>d)best={z:a.id,p:[px,py,a.z],d}}
 }
 if(best)candidates.push(best)
 }
 let q=candidates.sort((a,b)=>a.d-b.d)[0];if(!q||q.d>f.sc*.591){put('feedback','請點圖中的空間或數字。按 Esc 可以取消。');return}
 setSrc(0,{z:q.z,p:q.p})
}
function titleCase(o,G){
 let [id,title,sentence]=chapters[o.unit],label=G.layout.zones[G.src.z].label;
 if(o.unit===14)return '牆面裝修與閃燃' ;

 if(o.point!==0||o.exact)return label+'起火，觀察煙能到達哪些空間';
 if(duo&&o.unit===0)return '對照兩道門的狀態，觀察煙到達哪裡';
 if(duo&&o.unit===1)return '同一戶起火，比較鄰戶外窗開關對戶外梯的影響';
 if(o.unit===0&&!o.steps&&o.mask===0)return '第一道門關閉，煙留在教室這一側';
 if(o.unit===7)return '穿牆孔、樓板孔與維修門，分三段觀察煙流';
 if(o.steps?.length>1&&o.unit===0)return ['兩道門都已關閉，留意各區原有的積煙','教室側開門，觀察煙如何進入排煙室','教室側已關，排煙室仍與梯間相通','兩道門都開啟，煙可經排煙室進入梯間'][o.mask];
 if(o.steps?.length>1&&![1,5,6,9,12].includes(o.unit))return title+'的開口會影響煙流路徑';
 if(o.unit===0)return ['第一道門關妥，限制教室煙流進入排煙室','第一道門已開，第二道門仍隔開梯間','教室側防火門先隔開起火區','兩道門都敞開，觀察煙能否進入梯間'][o.mask];
 if(o.unit===1)return ['鄰戶外窗與梯門關閉，兩處開口分別阻隔煙流','梯門雖開，鄰戶的外窗仍關閉','梯門關著，鄰戶的火煙仍可能從外窗竄向戶外梯','鄰戶外窗與梯門同時開啟，留意平台及梯門內側'][o.mask];
 if(isTrial(o.unit))return '自由選點，觀察起火處與煙流路徑';
 if(o.unit===9)return windowIsOpen(o,false)&&windowIsOpen(o,true)?'上下外窗連通，煙能沿外牆進入上層':o.mask&2?'樓板邊縫讓火煙繞過外窗':'上下外窗有一處阻隔，外牆煙路中斷';
 if(o.unit===5||o.unit===12)return o.mask?'分間牆未到頂，煙可越過牆頂':'分間牆接到樓板，牆頂通道封閉';
 if(!o.mask&&numPaths(o.unit))return title+'的開口已分隔';
 if(o.unit===11||o.unit===14)return '改變起火位置，觀察室內煙層';if(o.unit===6&&o.mask!==1)return '區劃門和風管形成兩條不同路徑';
 if(isTrial(o.unit))return '自由選點，觀察起火處與煙流路徑';
 return sentence
}
function themeNote(o){
 if(o.unit===14)return '兩間房使用相同的火源。左側可燃裝修延燒會增加熱與煙，右側石膏板沒有額外供應燃料。數值為教學推演。';

 return [
 '先在「單圖」選單選「排煙對照」看相同門況下的煙量，再點第二道門，觀察梯間。點風口可中途啟停進排風。',
 '起火處在另一戶，外窗與梯門位在不同牆面。即使梯門關閉，鄰戶的火煙也可能從外窗竄出，威脅戶外平台。未計風場及輻射。',
 '梯門關妥可減少教室煙氣傳入。若火源本來就在樓梯間，關門保護的空間也會改變。',
 '煙可以先進入樓梯間，再從上方敞開的梯口流進走廊。改為只關上層梯口試看。',
 '檢查區劃牆時，還要看門扇能否關妥。關門後，起火區本身仍有火煙。',
 '對比有無牆頂空隙。是否屬於法定缺失仍須確認牆體用途及核准圖說。',
 '區劃門與風管分開切換。風管內的閘板及貫穿處構造都要核對。',
 '下層管線穿牆孔、管道間樓板孔和上層維修門可獨立操作。先看樓板是否連續，再核對貫穿構造。詳見「原理與法規」內的營建署函。',
 '煙到電梯井之後，上層梯廳是否受影響還要看井道開口。',
 '比較外窗及樓板與外牆的交接縫。陽臺外側的煙流只畫傳遞方向。',
 ][o.unit]||'已改為自由選點。原試驗的閃燃與煙流時間不套用到此情境。'
}
function sourceWord(o,G){return o.exact?G.layout.zones[o.exact.z].label+'（圖上選點）':chapters[o.unit][o.point+3]}
function refreshTheme(){
 let o=opt,i=o.unit,real=o.real,chapter=chapters[i],G=panes[0].G,dual=real?[11,14].includes(i):!!numPaths(i),recordIndex=recordSeries.indexOf(i);
 let subset=unitSeries;
 const name=n=>n===60?'07　冷氣風管防火閘板':n===70?'08　塑膠管受熱與膨脹封堵':n===14?'牆面裝修與閃燃':nPad(n)+'　'+chapters[n][1];
 html('units',subset.map(n=>'<option value="'+n+'">'+name(n)+'</option>').join(''));$('units').value=String(sectionIndex(opt));
 show('ignSet',!real);show('experimental',real);show('sample',real&&dual);show('fuel',real&&i===14);show('contrast',dual);show('configSet',numPaths(i)>0);
 put('contrast',duo?'回到單圖':real?'兩組同步比較':'並排比較分隔狀態');
 if(real){
 put('aSide',i===11?'無阻隔布':'合板牆面');put('dSide',i===11?'有阻隔布':'石膏板牆面');
 down('gas',!o.chair);down('seatFire',o.chair);down('aSide',o.proof==='a'&&!duo);down('dSide',o.proof==='d'&&!duo)
 }else{
 html('choosePos',opts(chapter.slice(3,6))+(o.exact?'<option value="-1">'+sourceWord(o,G)+'</option>':''));$('choosePos').value=o.exact?-1:o.point;
 let gap=[5,7,8,9,12].includes(i);
 html('switchControls',chapter.slice(6,8).map((name,j)=>{
 if(!name)return '';
 if(i===9&&j===0&&typeof o.upperWindow==='boolean')name='上下層外窗（分開設定）';let cls=(gap&&!(i===7&&j===1))||i===6&&j===0,flag=(o.mask&(1<<j))>0;
 return '<div class="split"><b>'+name+'</b><button class="hazard" data-state="'+j+'1" aria-pressed="'+flag+'">'+(cls?'連通':'開啟')+'</button><button data-state="'+j+'0" aria-pressed="'+!flag+'">'+(cls?'分隔':'關妥')+'</button></div>'
 }).join(''));$('hotSource').checked=o.heat;
 }
 show('ref',duo);show('capA',duo);put('capA',condition(o));if(duo)put('capB',condition(panes[1].o));
 $('area').className=(i===14?'lining ':'')+(duo?'compare ':'')+(G.layout.ratio<.65?'small':'')+(picking?' picker':'');
 put('title',titleCase(o,G));
 put('number',real?'原始試驗　'+nPad(recordIndex):'起火位置　'+sourceWord(o,G));
 put('teachNote',themeNote(o));put('trackTitle',real?'試驗紀錄':'煙流到達順序');put('eventsBtn',real?'實驗來源':'推演說明');
 put('resetCase','還原本主題');
 put('deeper',real?'改為自由選點':'到 16 層全棟');
 put('caution',real?'依試驗事件時間重繪。煙層形狀、火焰與兩事件間的變化為示意。':'教學推演　秒數取決於設定與路徑。火勢擴大為示意，不能據此認定閃燃或避難期限。');
 down('markers',o.labels);down('smoke',o.smoke!==false);
 $('rate').value=String(o.rate);$('horizontal').value=o.vh;$('vertical').value=o.vv;
}

let lastRows='',jumpPoints=[];
function eventRows(){
 const o=opt,G=panes[0].G;
 if(o.section)return [[0,'機理示意']];
 if(!o.real){
   const rows=[[0,'起火 · '+sourceWord(o,G)],...G.hits.filter(a=>a.z!==G.src.z).map(a=>[a.t,G.layout.zones[a.z].label])];
   if(o.unit===14){
     const spread=G.flow.surfaces?.top.findIndex(q=>q>0)??-1;
     if(spread>=0)rows.push([spread/smokeHz,'頂部延燒']);
     const sf=G.flow.surfaces;
     if(sf)for(const [v,label] of [[sf.wall,'沿牆向下'],[sf.rug,'地毯引燃']]){
       const idx=v.findIndex(x=>x>0);if(idx>0)rows.push([idx/smokeHz,label])
     }
   }
   for(const [j,p] of panes.entries())if(Number.isFinite(p.G.flow?.flashAt))rows.push([p.G.flow.flashAt,(duo?(j?'右圖':'左圖'):'')+'閃燃示意']);
   return rows.sort((a,b)=>a[0]-b[0])
 }
 return []
}
function studyStops(){
 jumpPoints=eventRows();lastRows='';
 let o=opt,buttons=[];
 {
 buttons=jumpPoints.filter(q=>isFinite(q[0])).slice(0,4);buttons[0]=[0,'起火'];
 if(buttons.length<4&&o.unit!==14)buttons.push([Math.max(24,Math.ceil((buttons.at(-1)?.[0]||0)+3)),'看後續'])
 }
 html('cues',buttons.map(([t,label])=>'<button data-cue="'+t+'">'+label+' '+(o.real?stamped(t):sl(t)+'s')+'</button>').join(''))
}
function frameFeedback(st){
 let o=opt,G=panes[0].G,t=o.time,real=o.real,i=o.unit;
 $('seek').value=t;put('time',real?stamped(t):sl(t)+' 秒');
 let current=jumpPoints.filter(a=>a[0]<=t).length-1,signature=[current,o.unit,duo,o.real,o.proof,o.chair].join('/');
 if(signature!==lastRows){lastRows=signature;
 html('sequenceRows',jumpPoints.map(([t,title],ix)=>'<button '+(isFinite(t)?'data-moment="'+t+'"':'disabled')+' class="'+(ix===current?'here':ix<current?'past':'')+'"><span>'+title+'</span><b>'+(!isFinite(t)?real?'—':'未連通':real?stamped(t):sl(t)+' 秒')+'</b></button>').join(''))}
 let txt='';
 {
 const last=st.smoked.filter(q=>!q.first).sort((a,b)=>b.t-a.t)[0];
 const atTarget=(p)=>p.G.hits.filter(x=>x.t<=t&&x.z!==p.G.src.z).sort((a,b)=>a.t-b.t).map(x=>p.G.layout.zones[x.z].label).at(-1)||'起火區';
 if(duo&&i!==14)txt='第一圖煙已到'+atTarget(panes[0])+'　｜　第二圖煙已到'+atTarget(panes[1]);
 else if(i===14){
   txt=st.flashed?'上層高溫使更多可燃表面受熱，石膏板側仍只有局部火源。':atSample(G.flow.extraPower,t)>.5?'左圖可燃裝修增加了熱與煙。觀察熱層下緣與地面所受的輻射熱。':'兩側火源相同，熱煙氣上升後沿天花板流動。';
 }
 else if(i===0&&G.src.z===0)txt=!last?(o.mask&1?(st.ms[0].layer?.h>2.285?'門已開，煙層仍在門楣上方。':'煙從教室向第一道門移動。'):'第一道門分隔教室與排煙室。'):last.z===2?'煙穿過兩道門，進入梯間後沿樓梯上升。':o.mask&2?'煙已進入排煙室，正往第二道門移動。':'煙已進入排煙室，第二道門仍隔開梯間。';
 else if(i===1&&G.src.z===0){
   const on=!!(o.mask&2),outside=st.ms[1]?.load>.0001;
   txt=outside?(on?'煙從鄰戶外窗竄向平台，無須經過梯門。':'鄰戶外窗已關，先前逸出的煙仍在平台附近。'):on?'鄰戶外窗開著，觀察煙層何時降到窗戶上緣。':'鄰戶外窗關著。這一戶的煙不會從別戶的梯門直接出去。'
 }
 else txt=last?'煙抵達'+last.zobj.label+'。起火位置仍在'+G.layout.zones[G.src.z].label+'。':G.hits.filter(a=>isFinite(a.t)).length===1?'目前設定下，煙流留在起火空間。':'起火區正在蓄煙，注意下一處開口。'
 }
 if(picking)txt=i===14?'點任一圖的地板，兩間房就會從相同位置重新起火。':'點選圖內任一空間或數字，從該處重新起火。'+(real?'選點後改為自由推演。':'');
 if(!picking&&!real&&!duo&&i===7&&G.src.z===0){
   let a=st.ms;
   txt=a[2].load>.001?o.mask&2?'上層維修門開啟，已有煙進入設備間。':'維修門已關，上層設備間仍留有先前進入的煙。':
     a[3].load>.0001?o.pipeFloor===false?'樓板孔已封堵，先前通過的煙仍在上層。':a[3].age<0?'煙已越過樓板，沿管線向上竄。':o.mask&2?'維修門已開，留意上升途中有多少煙從側面逸出。':'煙沿管道間向上移動，維修門仍關閉。':
     a[1].load>.0001?o.pipeFloor===false?'煙已從穿牆孔進入下層管道間，在樓板下方蓄積。':'煙正從牆上的管線孔隙進入管道間。':
     o.mask&1?'煙在下層設備間擴散，尚未到達穿牆孔。':'穿牆孔已封堵，煙留在下層設備間。'
  }
 if(!picking&&!duo&&st.rise&&o.smoke!==false){
   const r=st.rise,zone=i===7?'管道間':'梯間';
   txt=(r.feed>1e-6?'煙正沿'+zone+'上升。':r.volume>.00001?'入口已無新增煙流，煙尾正往上離開。':'先前進入的煙已離開剖面。')+
    (r.distance>=54?'煙前緣已達 54 m 顯示上限。':'從入'+(i===7?'井':'梯')+'處起算，煙前緣以 '+roundAt(r.speed,1)+' m/s 上升。')
 }
 if(!picking&&o.smoke===false)txt='煙流已隱藏。再次按「煙流」即可顯示。';put('feedback',txt);ventFeedback()
}
function explain(){
 if(opt.section||opt.unit===7){modelHelp();return}
 dialog('操作與煙層推演','<p>點圖中門扇或標字切換，開門後煙會從當下繼續流動。V 切換立體與單線，空白鍵播放，R 從頭播。閃燃由起火居室的上層煙氣估溫觸發，秒數僅供教學。</p>'+layerNotes())
}
tap('unitTab',()=>{panel(false);tab('unit')});
tap('unitPrev',()=>nextTopic(sectionIndex(opt)-1));tap('unitNext',()=>nextTopic(sectionIndex(opt)+1));
on('units',e=>{switchTopic(+e.target.value,!opt.real);e.target.blur()});
$('fastChoices').onclick=e=>{let b=e.target.closest('[data-topic]');if(b){panel(false);switchTopic(+b.dataset.topic)}};
tap('inkTab',()=>setView(true));tap('solidTab',()=>setView(false));
tap('setPoint',startPick);tap('pick',()=>{panel(false);startPick()});
on('choosePos',e=>{if(+e.target.value>=0){panel(false);setSrc(+e.target.value)};e.target.blur()});
$('switchControls').onclick=e=>{let b=e.target.closest('[data-state]');if(!b)return;let [k,v]=b.dataset.state.split('').map(Number);
 editPanel(chapters[opt.unit][6+k]+(v?'連通':'分隔'),()=>{let bit=1<<k;if(opt.unit===9&&k===0)delete opt.upperWindow;opt.mask=v?(opt.mask|bit):(opt.mask&~bit);picking=false})};
tap('changeGate',()=>editPanel('切換分隔狀態',()=>{delete opt.upperWindow;delete opt.extraLandings;opt.mask=refMask(opt.unit,opt.mask)}));
on('hotSource',e=>editPanel('調整火勢',()=>{opt.heat=e.target.checked}));
tap('contrast',()=>{if(opt.real&&opt.unit===11&&!duo&&opt.time>402)opt.time=402;toggleDuo()});
for(let a of ['gas','seatFire'])tap(a,()=>{stopDemo();opt.chair=a==='seatFire';opt.time=opt.chair?179:169;duo=true;opt.proof='a';rebuild(false)});
for(let a of ['aSide','dSide'])tap(a,()=>{stopDemo();opt.proof=a==='aSide'?'a':'d';duo=false;rebuild(false)});
$('sequenceRows').onclick=e=>{let a=e.target.closest('[data-moment]');if(a)atTime(+a.dataset.moment+.00001)};
tap('eventsBtn',explain);tap('resetCase',()=>switchTopic(sectionIndex(opt)));
tap('deeper',()=>{
 if(opt.real){arm(true);return}
 tab('school')
})

// A dimensionless tracer in an illustrative, well-mixed upper control volume.
// It affects the amount drawn, never the kinematic travel time or heat-release rate.
function hasVent(o){return o.variant==='school'&&!o.real&&(o.cam==='studio'?o.unit===0:!['demo','roof'].includes(o.cam))}
function fanPair(){return !!(duo&&opt.fanCompare&&hasVent(opt))}
function fanReference(o){
 const off=o.ventBase==='off'&&!o.ventLog?.length;
 return {...o,ventBase:off?'auto':'off',ventLog:[],fanCompare:false}
}
function readVent(o,s,expect){
 if(!hasVent(o)&&!(o.variant==='school'&&['roof','demo'].includes(o.cam)))return;
 o.ventBase=s.ventBase==='off'?'off':'auto';o.fanCompare=s.fanCompare===true;
 if(!Array.isArray(s.ventLog))return;
 let last=-1;expect(s.ventLog.length<=256);
 o.ventLog=s.ventLog.map(e=>{
  expect(Array.isArray(e)&&Number.isFinite(e[0])&&e[0]>=0&&e[0]<=10000&&e[0]>last&&typeof e[1]==='boolean');
  last=e[0];return [e[0],e[1]]
 })
}
function smokeExchange(o,arrival,volume){
 const start=o.ventBase!=='off',steps=o.ventLog||[],q=2,fan=4;
 // Solve V dc/dt = q(1-c) - Qc exactly between events. No jump when a fan switches.
 function at(t){
  let v=0,now=arrival,on=start&&t>=arrival,last=null,total=0;
  function advance(stop){
   if(stop<=now)return;
   let dt=stop-now,Q=on?fan:0,a=q/(q+Q),k=(q+Q)/volume,p=-Math.expm1(-k*dt);
   total+=Q*(a*dt+(v-a)*p/k);v+=(a-v)*p;now=stop
  }
  for(const [time,value] of steps){
   if(time>t)break;
   advance(time);on=value;last=time
  }
  advance(t);
  const ref=t>arrival?-Math.expm1(-q*(t-arrival)/volume):0;
  return {on,last,arrival,elapsed:Math.max(0,t-arrival),c:v,ref,ratio:ref>1e-8?Math.min(1,Math.max(0,v/ref)):1,removed:total,Q:on?fan:0,
   label:on?'運轉中':last!=null?'已停機':start?'待命':'停用'}
 }
 return {at,arrival,volume,fan,q}
}
function ventModel(o,G){
 if(!hasVent(o))return G;
 const unit=o.cam==='studio',room=unit?G.layout.zones[1]:null,entry=unit?G.hits[1]:G.node('outer',o.f);
 const volume=unit?(room.r-room.l)*(room.d*2)*room.h*.5:(20.4-15.9)*(4.53+2.04)*3.6*.5;
 const fan=G.vent=smokeExchange(o,entry.t,volume);
 G.maxTime=Math.max(G.maxTime,unit?85:90,Number.isFinite(entry.t)?Math.ceil((entry.t+58)/5)*5:0,
   o.ventLog?.length?Math.ceil(o.ventLog.at(-1)[0])+40:0);
 // Apply a delayed change only downstream of the lobby on the chosen earliest path.
 const downstream=new Map();
 if(!unit){
  for(const a of G.active){
   let x=a;while(x&&x!==entry)x=x.prev;
   if(x===entry)downstream.set(a,Math.max(0,a.t-entry.t))
  }
 }
 const base=G.at;
 G.at=function(t){
  let s=base(t),u=s.fan=fan.at(t);
  if(unit){
   for(let a of s.ms){
    if(a.z!==1&&a.link?.from!==1)continue;
    const v=a.z===1?u:fan.at(t-Math.max(0,a.t-entry.t)),k=v.ratio;
    a.op*=k;a.depth*=.2+.8*k;a.exhaustFactor=k
   }
  }
  return s
 };
 fan.modulation=function(t){
  const ratios=new Map();
  return a=>{
   if(!downstream.has(a))return 1;
   if(!ratios.has(a))ratios.set(a,fan.at(t-downstream.get(a)).ratio);
   return ratios.get(a)
  }
 };
 return G
}
function ventPorts(f){
 const {sc:s,project:P,line}=f;
 return [3.05,.50].map((z,i)=>{
  const [x,y]=P([.115,line?0:1.83,z]);
  return {x,y,w:Math.max(12,s*(line?1.42:1.38)),h:Math.max(5,s*.35),intake:i===1}
 })
}
function fanBlade(g,x,y,r,on,t,ink='#006b65'){
 g.save();g.translate(x,y);
 g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fillStyle='white';g.fill();g.strokeStyle=ink;g.lineWidth=Math.max(1,r*.11);g.stroke();
 g.rotate(on?-t*3.6:0);g.fillStyle=ink;
 for(let j=0;j<4;j++){g.rotate(Math.PI/2);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(-r*.52,-r*.82,r*.23,-r*.82);g.quadraticCurveTo(r*.73,-r*.39,0,0);g.fill()}
 dotOn(g,0,0,r*.18,ink);g.restore()
}
function flowArrow(g,x0,y0,x1,y1,sz,c){
 let a=Math.atan2(y1-y0,x1-x0);
 g.save();g.lineJoin='round';g.lineCap='round';
 for(let j=0;j<2;j++){
  g.strokeStyle=j?c:'#ffffffcd';g.lineWidth=Math.max(1.15,sz*(j?.34:.7));
  g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);
  for(let f of [-1,1]){g.moveTo(x1,y1);g.lineTo(x1-Math.cos(a+f*.58)*sz,y1-Math.sin(a+f*.58)*sz)}
  g.stroke()
 }g.restore()
}
function drawVent(g,f,o,G,s,t,quick){
 if(!s.fan)return;
 const {on,c}=s.fan,{ft,sc}=f;
 g.save();
 for(let {x,y,w,h,intake} of ventPorts(f)){
  const col=on?(intake?'#007c76':'#234758'):'#6a787d';
  const H=Math.max(4,h*.98),W=w;
  g.fillStyle='white';g.strokeStyle=col;g.lineWidth=Math.max(1.1,sc*.031);
  g.fillRect(x-W/2,y-H/2,W,H);g.strokeRect(x-W/2,y-H/2,W,H);
  for(let d of [-.25,0,.25])trace(g,x-W*.46,y+H*d,x+W*.46,y+H*d,Math.max(.72,.094*H),col);
  if(on){
   for(let j of [-1,0,1]){
    let v=(t*1.08+Math.abs(j)*.26)%1,dy=(intake?1-v:v);
    let xx=x+j*sc*(.264+.31*(1-dy)),yy=y+(1.0-dy*.52)*sc;
    if(intake){yy=y-sc*(.28+v*.399);xx=x+j*sc*(.22+v*.479)}
    let dir=-1;
    g.globalAlpha=.68+Math.sin(v*Math.PI)*.32;
    flowArrow(g,xx+j*sc*(intake?-.081:.066),yy,xx,yy+dir*sc*.25,Math.max(3,sc*.103),col)
   }g.globalAlpha=1;
   if(!intake&&o.smoke!==false&&c>.005){
    for(let j=0;j<9;j++){
     let a=(j/9+t*.69)%1;
     g.globalAlpha=Math.min(.75,1.6*c)*(1-a*.64);
     dotOn(g,x+Math.cos(19.4*j)*sc*(1.09-.72*a),y+(.79-.54*a)*sc,sc*(.035+.054*a),'#394249')
    }g.globalAlpha=1
   }
  }
  if(!intake)fanBlade(g,x,y,Math.max(4,sc*.231),on,t,col);
  if(o.labels&&!quick&&f.line&&sc>ft*.68){
   const fs=Math.min(ft*.78,sc*.39);
   if(intake)printOn(g,'進風',x+W*.5+fs*1.345,y,fs,col,'center',720,fs*2.39);
   else{
    const by=f.project([.115,0,3.81])[1]-.89*ft;
    if(by>fs*.54){
     trace(g,x,y-H*.78,x,by+fs*.78,Math.max(1.4,fs*.16),'white');
     trace(g,x,y-H*.78,x,by+fs*.78,Math.max(.78,fs*.073),col);
     printOn(g,on?'排煙運轉中':s.fan.label==='待命'?'排煙待命':'排煙停止',x,by,fs*1.15,col,'center',720,5.7*fs)
    }
   }
  }
 }g.restore()
}
function towerPort(f,o){return f.project([18.2,f.line?0:3.76,o.f*3.6+2.44])}
function towerFan(g,f,o,G,t){
 if(!G?.vent||o.f<(o.start??0)||o.f>(o.end??15))return;
 const [x,y]=towerPort(f,o),a=G.vent.at(t);
 let s=f.sc,r=Math.min(f.ft*.885,Math.max(3.15,s*.595));
 if(x<=0||y<=0||x>=f.w||y>=f.h)return;
 fanBlade(g,x,y,r,a.on,t,a.on?'#007a70':'#66777f');
 if(s>f.ft*.75){
  const [u,v]=f.project([18.2,f.line?0:3.76,o.f*3.6+.41]);
  trace(g,u-.48*s,v,u+.48*s,v,s*.14,a.on?'#007a70':'#718285');
  if(a.on){let z=(t%1)*s*.26;flowArrow(g,x,y+r+s*.65-z,x,y+r+s*.39-z,.133*s,'#234758');flowArrow(g,u,v-.13*s-z,u,v-.51*s-z,.133*s,'#007a70')}
 }
}

// Manual fan actions are timestamped. Seeking backward replays exactly the state at that second.
function fanToggle(){
 if(!hasVent(opt)||picking)return;
 return playPart({vent:true,name:'進排風'},undefined,0);

}
function chooseFan(mode){
 stopDemo();
 delete opt.refFan;const was=running;opt.ventBase=mode;opt.ventLog=[];gateMessage='';rebuild(false);if(was)play(true)
}
function compareFan(){
 stopDemo();
 delete opt.refFan;delete opt.alt;
 const was=running;
 if(fanPair()){opt.fanCompare=false;duo=false}
 else{opt.fanCompare=true;duo=true}
 gateMessage='';rebuild(false);if(was)play(true)
}
function ventControls(){
 const showVent=hasVent(opt)&&!picking&&opt.cam!=='stairs'&&!comparingLandings();
 show('ventBar',showVent);
 if(!showVent)return;
 let manual=!!opt.ventLog?.length;
 show('ventReplay',manual);$('ventMode').value=manual?'history':opt.ventBase||'auto';
 put('ventMatch',fanPair()?'回到單圖':'排煙對照');down('ventMatch',fanPair());
 put('ventHelp',inStudio()?'排煙室':(opt.f+1)+'F 排煙室');
 $('ventHelp').title='進排風原理、操作紀錄與教學假設';
 if(inStudio())put('caution','教學推演　積煙以簡化混合模型示意。秒數、煙層及火勢不能作為避難安全判定。');
 if(fanPair()){
  put('title','相同門況下，觀察排煙室的積煙變化');
  put('lessonLine','兩圖的起火點、門況與時間相同。觀察排煙室積煙的差異，再看第二道門後的梯間。');
 }
 updateVent()
}
function updateVent(){
 if(!hasVent(opt)||!panes[0]?.G?.vent)return;
 const t=opt.time,a=panes[0].G.vent.at(t),state=a.on?'進、排風各 4 m³/s':a.label==='待命'?'連動待命':'風機停止';
 const live=a.on?'active':'idle';
 let info=$('ventRead');if(info.textContent!==state)info.textContent=state;
 info.className=live;let now=a.on?'現在停機':'現在啟動';if($('ventNow').textContent!==now)put('ventNow',now);
 const bar=$('ventLevel');bar.style.width=(a.c*100).toFixed(2)+'%';bar.title='上層煙氣佔室內容積比';
 if(fanPair()){
  for(let j of [0,1]){
   const b=panes[j].G.vent.at(t),k=j?'capB':'capA',text=(j?'乙圖':'甲圖')+'　'+(b.on?'進排風運轉':b.label==='待命'?'自動待命':'進排風停止')+'　熱煙層 '+b.vol.toFixed(1)+' m³';
   if($(k).textContent!==text)put(k,text)
  }
 }
}
function ventFeedback(){
 if(!hasVent(opt)||picking||opt.smoke===false)return;
 const t=opt.time,g=panes[0].G,a=g.vent.at(t);
 if(fanPair()){
  let b=panes[1].G.vent.at(t);
  let text=!Number.isFinite(a.arrival)?'煙未連通到排煙室。可開啟教室側的門，觀察差異。':t<a.arrival?'煙尚未抵達排煙室。兩圖共用相同起火點與門況。':Math.abs(a.c-b.c)<.002?'兩圖目前的積煙相近。點任一圖的風口，可單獨切換該圖的進排風。':'排煙會帶走部分煙氣。門開著時，煙仍可能持續進入。';
  put('feedback',text);return
 }
 if(inStudio()&&!duo&&g.src.z===0){
  const retained=(opt.mask&1)===0&&t>=a.arrival;
  if(retained&&a.c>.002){
   put('feedback',a.on?'第一道門已關，排煙室裡原有的煙會繼續排出。':'第一道門已關，風機停機。先前進入的煙還留在排煙室。');return
  }
  if(retained&&a.c<=.002){put('feedback','教室側的門已關，排煙室先前進入的煙已大幅減少。');return}
  if(a.last!=null&&t-a.last<9)put('feedback',a.on?'風機已啟動。上方排煙、下方進風，原有的煙會逐漸排出。':'風機已停止。若煙持續進入，排煙室就會逐漸積煙。');
  else if(a.on&&a.c>.01)put('feedback',opt.mask===3&&g.src.z===0?(g.hits[2].t<=t?'兩道門都開著，已有煙進入梯間。':'兩道門都開著，排煙室的煙尚未進入梯間。'):g.src.z===0&&opt.mask===1?'排煙室持續進排風，關妥的第二道門隔開梯間。':'進風口送入空氣，上方排煙口排出部分煙氣。')
 }
}
function ventGuide(){
 let f=panes[0].G.vent,a=f.at(opt.time),marks=(opt.ventLog||[]).slice(-10).map(([x,k])=>sl(x)+' 秒 '+(k?'啟動':'停機')).join('、');
 dialog('排煙室的進風與排煙','<h3>上方排煙，下方進風</h3><p>本例在特別安全梯的排煙室設機械進排風。'+(inStudio()?'點圖中的任一風口，或按「現在啟動／停機」。':'16 層剖面只示範第一起火層的排煙室。可切到排煙室特寫，或到主題剖面點選風口。')+'自動模式以煙前緣到達排煙室作為示範觸發點，實際探測器作動時間另受設備與環境影響。</p><p>手動啟停從目前秒數生效。倒帶後再操作，會改寫該秒以後的啟停紀錄。選「全程停用」或「自動連動」會重設紀錄。開關門時，兩側原有的煙量會保留，後續流入量依門況改變。</p>'+
 '<h3>本次設定</h3><p>排煙室見煙　'+(Number.isFinite(a.arrival)?sl(a.arrival)+' 秒':'未連通')+'<br>風機狀態　'+a.label+'，進、排風各 '+a.Q+' m³/s<br>'+'熱煙層體積　'+a.vol.toFixed(2)+' m³　累計抽出上層氣體 '+a.removed.toFixed(2)+' m³'+(marks?'<br>最近的操作　'+marks:'')+'</p>'+
 '<h3>積煙如何變化</h3><p>排煙室總體積 '+f.volume.toFixed(1)+' m³。上方煙層厚度取決於流入、流出、冷卻與排煙量。風口同時可能吸入下層空氣，故每秒 4 m³ 的排氣量只代表總風量。長條顯示上層煙氣佔室內容積的比例。</p>'+
 '<h3>設定依據</h3><p><a target="_blank" rel="noopener" href="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0120029&amp;flno=189">《各類場所消防安全設備設置標準》第 189 條</a>規範排煙室可採的不同方式。本例選用非兼用排煙室的機械進排風，採每秒各 4 m³ 的規定下限。風口開啟時連動風機。此處僅供觀念比較。</p>')
}
tap('ventNow',fanToggle);tap('ventMatch',compareFan);tap('ventHelp',ventGuide);
on('ventMode',e=>{if(['auto','off'].includes(e.target.value))chooseFan(e.target.value);e.target.blur()});

// The lecture view shares the same controls and graphs as the teacher panel.
const stateCopy=a=>JSON.parse(JSON.stringify(a));
function panel(on){
 if(on&&document.body.classList.contains('projector'))project();
 show('side',on);show('panelShade',on);
 if('inert' in $('workspace'))$('workspace').inert=on;
$('openPanel').setAttribute('aria-expanded',String(on));
 if(on)$('side').scrollTop=0
}
tap('returnFloor',restoreCamera);
tap('openPanel',()=>panel($('side').hidden));tap('dismissTools',()=>panel(false));
tap('panelShade',()=>panel(false));
on('pairKind',e=>{
 stopDemo();const what=e.target.value,playing=running;delete opt.alt;delete opt.refFan;
 if(what==='vent'){duo=true;opt.fanCompare=true}
 else{duo=what==='both';opt.fanCompare=false;if(duo&&opt.real)opt.proof='a'}
 picking=false;cs=emptyCamera();rebuild(false);if(playing)play(true);e.target.blur()
});
function directUI(){
 const study=inStudio(),ship=isBoat(),group=canTouchGate()&&!ship&&(study?!!unitStair():opt.cam!=='demo');
 show('advStairs',group);show('advAir',hasVent(opt)&&!picking);
 show('chapterChoice',study);show('lessonChoice',ship);show('number',!study&&!ship);show('demoBox',study);show('ventMatch',study&&hasVent(opt));
 let canPair=study?(opt.real?[11,14].includes(opt.unit):!!numPaths(opt.unit)):!opt.dry&&opt.cam!=='roof';
 show('pairKind',canPair&&(ship||study));show('gateActions',canTouchGate());
 const mode=duo?(fanPair()?'vent':'both'):'single',names={single:'單圖',both:ship?'分艙對照':'分隔對照'};
 if(hasVent(opt))names.vent='排煙對照';
 html('pairKind',opts(names));$('pairKind').value=mode;$('pairKind').className=duo?'paired':'';
 $('cv').title='';$('cvB').title='';
 if(!ship&&study&&opt.unit===9&&!opt.real){
  put('teachNote','上下層外窗可分別切換。關閉其中一扇，再看樓板邊縫能否讓煙繼續往上走。')
 }
 if(!opt.real&&duo&&!fanPair()&&!liningPair()){
  for(let i of [0,1]){
   const p=panes[i],r=p.o;
   let s=study?condition(r):ship?(!isFlooding(r)?'乾艙':r.affected.length+' 艙進水'):r.cam==='demo'?Object.values(r.defects).filter(Boolean).length+' 處連通':
    gateKeys.filter(k=>k!=='stairBlock'&&!retiredTowerPath(k)&&!stairFuelKey(k)&&floorGates(r,r.f)[k]).length+' 處連通 · '+(r.f+1)+'F';
   $(i?'capB':'capA').style.color='';
   put(i?'capB':'capA',(i?'乙圖　':'甲圖　')+s)
  }
 }
 if(duo&&!opt.real&&!fanPair()&&opt.alt)put('title',study?chapters[opt.unit][1]+'的兩種分隔狀態':ship?'比較兩艘船的進水範圍':'比較兩圖的開口與煙流路徑')
 if(opt.real&&[12,13].includes(opt.unit))put('caution','觀測資料回放。點圖中分隔部位會另開自由推演，保留原始試驗紀錄。');
}
function hintFor(){
 if(opt.cam==='balcony'&&opt.lesson===9)return '點對外開口可示範遭封堵，再點一次移除封板。';
 if(opt.section)return opt.section==='plastic'?'點管子或圓形斷面可暫停、繼續。點火焰可單獨停止或恢復加熱。':'點火焰可暫停加熱，點閘板可暫停觀察。管外填塞可獨立切換。';
 if(opt.unit===14&&inStudio())return '拖曳時間軸，比較兩間房的火勢、煙層高度與溫度。';
 if(opt.unit===7&&inStudio()&&!opt.steps&&opt.pipeFloor===false)return '先點樓板封堵，讓煙沿管線上竄。再點上層維修門。';
 if(inStudio()&&opt.unit===0&&opt.mask===0&&!opt.steps&&!duo&&opt.time===17)return '點第一道門開門，觀察煙層降到門楣後的流動。';
 if(isBoat())return '點進水處切換乾濕，點水密門或甲板開口切換分隔，點梯間切換兩端';
 if(opt.real)return ({11:'點沙發切換有無阻隔布的兩組試驗',12:'點分間牆可切換到自由推演',13:'點任一層梯口可切換到自由推演',14:'兩圖同步選點，閃燃可分別示範'})[opt.unit];
 const t=inStudio()?[
  '點兩道門或風口切換，點樓梯一起開關兩道門','點鄰戶外窗或梯門，分別切換兩個開口','點門或室內安全梯切換','點上下層梯口分別切換，點樓梯一起切換',
  '點區劃門切換開關','點分間牆切換到頂或留縫','點風管切換閘門，點下方的門切換開關','點下層穿牆孔、樓板孔或上層維修門，各自切換',
  '點上下兩層電梯口，各自切換分隔','點上下兩扇窗或樓板邊縫，各自切換',null,'點火源切換火勢擴大示意',
  '點分間牆切換到頂或留縫','點各樓層梯口切換分隔','點火源切換火勢擴大示意'
 ][opt.unit]:opt.cam==='demo'?'點門、窗、管線或風管，切換各處的分隔狀態':opt.src==='office'?'點鄰戶外窗開關，觀察煙如何繞過梯門。':'點門切換單層，點梯段切換整座梯門，點平台堆放紙箱';
 if(fanPair())return '兩圖門況同步，進排風可分別點選';
 return (duo?'兩圖可分別操作　':'')+t
}
const actionWords={
 stairFuel:['已淨空','堆放紙箱'],
 stairBlock:['保持暢通','遭封堵（缺失）'],playback:['已暫停','播放中'],heater:['停止加熱','加熱中'],
 inlet:['無進水','進水'],door:['關閉','開啟'],group:['全關','全開'],low:['到頂','留縫'],duct:['關閉','開啟'],window:['完整','破損'],outerWindow:['關閉','開啟'],slab:['封堵','留縫'],edge:['封堵','留縫'],lift:['分隔','連通'],open:['分隔','連通'],heat:['局部火源','火勢擴大'],boat:['關閉','開啟'],stairs:['分隔','連通'],vent:['停機','運轉'],lining:['石膏板','合板'],sofa:['有阻隔布','無阻隔布'],fuel:['氣體燃燒器','扶手椅']
};
function detailsFor(a,idx=0){
 if(a.role==='stairFuel'&&a.shut&&pileBurning(a,idx))return {now:'紙箱已起火',next:'重設並淨空'};
 if(a.key==='stairBlock')return a.shut?{now:'遭封堵',next:'移除封板'}:{now:'常開',next:'示範封堵缺失'};
 if(a.zoom)return {now:cs.detail===a.i?'細部':'全棟',next:cs.detail===a.i?'回到全棟':'放大這層'};
 const words=actionWords[a.role]||actionWords.door;
 let isOn=a.vent?!!panes[idx]?.G?.vent?.at(opt.time)?.on:!!a.shut;
 return {now:a.mixed?'部分開啟':words[+isOn],next:words[1-Number(isOn)]}
}
function floorZoom(i,x=2.36){
 let p=panes[0],f=p.frame;
 if(!f?.line||inStudio()||isBoat())return;if(x===2.36)x=sourcePos[opt.src]?.[0]??x;
 if(cs.detail===i){restoreCamera();return}
 cs=emptyCamera();cs.detail=i;
 const target=clamp(f.w/(f.sc/csForFrame(f)*44),1.6,4.5);cs.scale=target;
 const s=elevationView(p.m,p.o,cs,f.w,f.h).sc;
 cs.panX=-(x-2.36)*s/f.w;cs.panY=(i*3.6+1.8-28.8)*s/f.h;
 dropGate();gateLabel((i+1)+'F 細部　可拖曳移動或縮放',true);request()
}
function csForFrame(f){return f.sc/Math.min(f.w*.90/80,f.h*(opt.labels?.817:.934)/58.7)}
function modeForUnit(i,bit){
 if(i===1&&bit===2)return 'outerWindow';if(i===5||i===12)return 'low';if(i===6&&bit===1)return 'duct';if(i===7&&bit===1)return 'slab';
 if(i===8)return 'lift';if(i===9)return bit===1?'outerWindow':'edge';
 if(i===3||i===13)return 'open';return 'door'
}
function gateUnit(o,k,i){
 if(o.cam==='studio'){
  const n=o.unit,role=modeForUnit(n,k);
  if(n===7&&k===4)return {riserFloor:true,role:'slab',name:'樓板貫穿處',shut:o.pipeFloor!==false};
  if(n===9&&k===1)return {bits:1,role,windowLevel:i||0,name:i?'上層外窗':'下層外窗',shut:windowIsOpen(o,!!i)};
  if(n===13)return {bits:1,role,landing:i||0,name:(4+(i||0))+'F 梯口',shut:levelPassage(o,i||0)};
  return {bits:k,role,name:chapters[n][k===1?6:7],shut:!!(o.mask&k)}
 }
 const demo=o.cam==='demo';
 if(!demo&&stairFuelKey(k))return {key:k,i,role:'stairFuel',name:(i+1)+'F '+gateNames[k],shut:!!(floorMask(o,k)&1<<i)};
 if(!demo&&k==='window')return {key:k,i,demo,role:'outerWindow',name:(i+1)+'F 鄰戶外窗',shut:!!(floorMask(o,k)&1<<i)};
 return {key:k,i,demo,role:actionWords[k]?k:'door',name:(demo?'':(i+1)+'F ')+(demo&&k==='lab'?'防火門':gateNames[k]),shut:demo?!!o.defects[k]:!!(floorMask(o,k)&1<<i)}
}
function stairState(key,o){
 const [name,...keys]=gateGroups[key],bits=o.cam==='studio'?(o.unit===0||o.unit===3?3:1):0;
 const shut=bits?(o.mask&bits)===bits:keys.every(k=>floorMask(o,k)===allFloors);
 const partial=!shut&&(bits?!!(o.mask&bits):keys.some(k=>floorMask(o,k)));
 return {role:'group',group:true,key,keys,bits,name,shut,mixed:partial}
}
function boatPart(o,i,j){
 const grille=j===-1,stairs=j===-2,k=grille?4096:stairs?marineSet(o)[2]:1<<(4*i+j),v=marineMask(o);
 return {role:stairs?'group':'boat',group:stairs,valve:k,name:grille?'甲板開口':stairs?'梯間上下端':['下層','中層','上層'][i]+'水密門 '+(j+1),shut:(v&k)===k,mixed:!!(v&k)&&(v&k)!==k}
}
// Only copy mutable teaching choices, never a drawing cache or computed arrays.
const sharedKeys=['wetSource','mask','steps','pipeFloor','upperWindow','extraLandings','gateRows','defects','bits','valves','heat','ventBase','ventLog','proof','chair'];
function copyParts(o){let d={};for(const k of sharedKeys)d[k]=o[k];return d}
function pinRight(o){return {...o,...o.alt,alt:undefined,refFan:undefined}}
function recordTap(){
 stopDemo();
 gateStack.push({state:stateCopy({...opt,alt:undefined}),alt:opt.alt?copyParts(opt.alt):null,duo});
 if(gateStack.length>36)gateStack.shift()
}
function reverseTap(){
 if(!gateStack.length||!canTouchGate())return;
 const r=gateStack.pop();const live=opt.time,prev=opt;
 opt={...r.state,labels:opt.labels,smoke:opt.smoke,rate:opt.rate,line:opt.line,cam:opt.cam};
 if(r.alt)opt.alt=r.alt;
 if(!liveBuilding(opt)&&!!prev.real===!!opt.real)opt.time=live;
 duo=r.duo;gateCommit('已復原上一步',true)
}
function playPart(a,force,index=0){
 if(!a||!canTouchGate())return;
 if(a.detailPause){if(!running&&opt.time>=horizon()){opt.time=0;refreshPlayhead()}play(!running);dropGate();return}
 if(a.zoom){floorZoom(a.i,a.cx);return}
 if(a.vent){
  let p=panes[index],t=opt.time,log=(p.o.ventLog||[]).filter(e=>e[0]<t);
  if(log.length>=256){gateLabel('操作已達上限，可在模擬設定重設排煙模式。',true);return}
  recordTap();const enabled=!p.G.vent.at(t).on;
  const edits={ventLog:[...log,[t,enabled]],ventBase:p.o.ventBase||'auto'};
  if(fanPair()){
   opt.refFan=index?edits:{ventBase:panes[1].o.ventBase,ventLog:panes[1].o.ventLog||[]};
   if(!index)Object.assign(opt,edits)
  }else if(duo){
   opt.alt=copyParts(panes[1].o);Object.assign(index?opt.alt:opt,edits)
  }else Object.assign(opt,edits);
  let target=duo&&index&&!fanPair()?opt.alt:opt;
  if(target?.steps)target.steps=target.steps.filter(e=>e[0]<=t);
  gateCommit((duo?(index?'乙圖　':'甲圖　'):'')+'進排風'+(enabled?'已啟動':'已停止')+' · '+sl(t)+' 秒');
  play(true);return
 }
 recordTap();
 if(a.trial){
  if(a.role==='fuel'){opt.chair=!opt.chair;opt.time=opt.chair?179:169}
  else{opt.proof=panes[index].o.proof==='a'?'d':'a';if(duo)duo=false}
  gateCommit('已切換原始試驗　'+condition(opt));return
 }
 const fromTrial=!!opt.real;
 if(fromTrial){
  const fresh=newTheme(opt.unit,true);opt={...fresh,line:opt.line,labels:opt.labels,smoke:opt.smoke};duo=false
 }
 const both=duo&&!fanPair()&&!liningPair();
 if(both)opt.alt=copyParts(panes[1].o);
 const d=both&&index?opt.alt:opt,open=force??!a.shut;
 if(a.inlet)d.wetSource=open===!opt.dry?undefined:open;
 else if(a.valve){
  const tmp={...opt,...d},v=marineMask(tmp);
  saveMarine(tmp,open?v|a.valve:v&~a.valve);
  d.bits=tmp.bits;d.valves=tmp.valves
 }else if(a.role==='heat'||a.role==='heater')d.heat=open;
 else if(inStudio()){
  if(a.riserFloor)d.pipeFloor=open?undefined:false;
  else if(a.windowLevel!=null){
   let upper=windowIsOpen(d,true);
   if(a.windowLevel)upper=open;else d.mask=open?d.mask|1:d.mask&~1;
   d.upperWindow=upper===!!(d.mask&1)?undefined:upper
  }else if(a.landing>0){
   let b=1<<(a.landing-1),m=d.extraLandings??7;
   d.extraLandings=open?m|b:m&~b
  }else if(a.allLandings){d.mask=open?1:0;d.extraLandings=open?7:0}
  else d.mask=open?d.mask|a.bits:d.mask&~a.bits
 }else{
  let tmp={...opt,...d,defects:{...d.defects},gateRows:d.gateRows?{...d.gateRows}:undefined};
  if(a.demo){delete tmp.gateRows?.[a.key];if(open)tmp.defects[a.key]=true;else delete tmp.defects[a.key]}
  else if(a.group){for(let k of a.keys)setFloorMask(tmp,k,open?allFloors:0)}
  else{let v=floorMask(tmp,a.key);setFloorMask(tmp,a.key,open?v|1<<a.i:v&~(1<<a.i))}
  d.defects=tmp.defects;d.gateRows=tmp.gateRows
 }
 if(a.role==='stairFuel'&&!open&&pileBurning(a,index)){
  // Removing already burning fuel begins a fresh trial. Door clicks never erase the past.
  clearActions(opt);opt.time=0;gateCommit('已重設並淨空 · '+a.name,true);return
 }
 const name=a.name;
 const words=actionWords[a.role]||actionWords.door;
 const n=a.group&&!isBoat()&&!inStudio()?' 16 層':'';
 gateCommit((fromTrial?'已切換為自由推演　':'')+name+n+'　'+words[+open])
}

// Store tap zones for printed labels at their exact projected locations.
function partNotes(canvas,p){
 const o=p.o,f=p.frame,{ft,sc,project:P}=f,i=o.unit;
 f.directLabels=[];
 if(!o.labels||!f.label||picking||isBoat()||o.real)return;
 const g=canvas.getContext('2d');
 function note(a,txt,x,z,limit=4.4){
  let [u,v]=P([x,0,z]),size=Math.min(ft*.81,sc*.564);
  const w=Math.min(limit*sc,size*txt.length*1.06);
  printOn(g,txt,u,v,size,a.shut?'#b64908':jadeline,'center',720,w);
  f.directLabels.push({a,x:u,y:v,w,h:size*1.21})
 }
 if(!f.line||!inStudio())return;
 let first=gateUnit(o,1),second=gateUnit(o,2);
 if(i===0){
  for(const [a,name,x,dir] of [[first,'第一道門',-1.86,-1],[second,'第二道門',2.08,1]]){
   let z=4.41,xx=x+dir*.92,pt=P([x,0,2.27]),u=P([xx,0,z-.34]),col=a.shut?'#ae4a0c':jadeline;
   trace(g,...pt.slice(0,2),...u.slice(0,2),Math.max(2,ft*.14),'#ffffffdd');
   trace(g,...pt.slice(0,2),...u.slice(0,2),Math.max(.92,ft*.063),col);
   
   note(a,name,xx,z,2.97)
  }
 }
 if(i===3||i===8){
  note(first,(i===3?'下層梯口':'下層')+(first.shut?'開':'關'),0,2.59);
  note(second,(i===3?'上層梯口':'上層')+(second.shut?'開':'關'),0,6.18)
 }
 if(i===6)note(second,'區劃門',0,2.39);
 if(i===7){
  note(second,'維修門',-.84,6.28);
  note(first,first.shut?'牆孔留縫':'牆孔封堵',-1.03,2.19,2.55);
  let deck=gateUnit(o,4),xx=Math.min(4.36,(f.w-f.x)/sc-1.38);
  if(xx>3.64){
   let a=P([2.41,0,3.49]),b=P([xx-1.016,0,3.78]);trace(g,a[0],a[1],b[0],b[1],Math.max(1,ft*.069),pencil);dotOn(g,a[0],a[1],ft*.12,pencil)
  }else xx=1.48;
  note(deck,deck.shut?'樓板留縫':'樓板封堵',xx,xx>3.64?3.78:3.92,2.43)
 }
 if(i===9){
  const upper=gateUnit(o,1,1);
  note(first,'下窗'+(first.shut?'開':'關'),.19,2.84);
  note(upper,'上窗'+(upper.shut?'開':'關'),.19,6.44);
  note(second,second.shut?'邊縫連通':'邊縫封堵',-1.71,3.6,2.76)
 }
 if(i===13)for(let j=0;j<4;j++){
  let a=gateUnit(o,1,j);
  note(a,(4+j)+'F '+(a.shut?'開':'關'),.14,2.72+3.6*j,2.62)
 }
}
function checkDirect(d,s,expect){
 if(d.cam==='studio'&&d.unit===7&&s.pipeFloor===false)d.pipeFloor=false;
 validateSteps(d,s,expect);
 if(d.cam==='studio'&&!d.real){
  if(!d.steps&&d.unit===9&&typeof s.upperWindow==='boolean')d.upperWindow=s.upperWindow;
  if(!d.steps&&d.unit===13&&s.extraLandings!=null){expect(Number.isInteger(s.extraLandings)&&s.extraLandings>=0&&s.extraLandings<=7);d.extraLandings=s.extraLandings}
 }
 if(d.variant==='ship'&&typeof s.wetSource==='boolean')d.wetSource=s.wetSource;
 if(d.variant==='ship'&&s.valves!=null){
  expect(Number.isInteger(s.valves)&&s.valves>=0&&s.valves<8192);saveMarine(d,s.valves)
 }
 if(d.fanCompare&&s.refFan){
  let ref={...d,ventLog:undefined};readVent(ref,s.refFan,expect);
  d.refFan={ventBase:ref.ventBase,ventLog:ref.ventLog||[]}
 }else if(!d.real&&s.alt&&typeof s.alt==='object'){
  let b={...d,steps:undefined,pipeFloor:undefined,wetSource:undefined,upperWindow:undefined,extraLandings:undefined,gateRows:undefined,valves:undefined,ventLog:undefined,...s.alt,variant:d.variant,unit:d.unit,cam:d.cam,real:false,fanCompare:false,alt:undefined,refFan:undefined};
  let other=validated({version:4,model:b,duo:false,cs:emptyCamera()}).o;
  d.alt=copyParts(other)
 }
}

// Direct manipulation of a building opening and groups of stair doors.
const gateNames={safe:'室內安全梯門',open:'一般梯入口',outer:'第一道門（教室側）',inner:'第二道門（梯間側）',outdoor:'戶外安全梯門',lab:'一般梯側連通門',read:'閱覽區分隔門',classroom:'教學區門',office:'辦公室門',zone:'走廊區劃門',pipe:'維修門',low:'分間牆',slab:'管線貫穿處',window:'防火窗',edge:'外牆層間縫',duct:'風管閘門'};
gateNames.stairBlock='戶外梯對外開口';
// Keep the order of legacy save-file columns. The two penetration columns remain reserved.
Object.assign(gateNames,{fuelOpen:'一般樓梯紙箱',fuelSafe:'室內安全梯紙箱',fuelInner:'特別安全梯紙箱',fuelOutdoor:'戶外梯紙箱'});
const retiredTowerPath=k=>k==='slab'||k==='duct';
const stairFuelKey=k=>typeof k==='string'&&k.startsWith('fuel');
const gateKeys=Object.keys(gateNames),gateGroups={
 safe:['室內安全梯','safe'],open:['一般樓梯','open'],special:['特別安全梯','outer','inner'],outdoor:['戶外安全梯','outdoor'],all:['三座安全梯','safe','outer','inner','outdoor']
};
const allFloors=65535;
function floorMask(o,key){
 if(o.cam!=='demo'&&retiredTowerPath(key))return 0;
 if(o.gateRows&&Object.prototype.hasOwnProperty.call(o.gateRows,key))return o.gateRows[key];
 if(!o.defects[key])return 0;
 return !o.scope||o.scope==='all'||['duct','slab','edge'].includes(key)?allFloors:(1<<o.f)|(o.scope==='pair'?1<<o.targetFloor:0)
}
function setFloorMask(o,key,value){
 if(o.cam!=='demo'&&retiredTowerPath(key))value=0;
 const rows={...o.gateRows},d={...o.defects};
 if(value)d[key]=true;else delete d[key];
 if(!value||!stairFuelKey(key)&&value===allFloors&&(o.scope==='all'||['duct','slab','edge'].includes(key)))delete rows[key];else rows[key]=value;
 o.defects=d;o.gateRows=Object.keys(rows).length?rows:undefined
}
function floorCheck(input,k){
 if(isBoat()||!gateKeys.includes(k)||opt.cam==='demo')return;
 const v=floorMask(opt,k),n=v.toString(2).split('1').length-1;
 input.indeterminate=n>0&&n<16;
 if(input.indeterminate||opt.gateRows?.[k]!=null){
  let a=(k==='window'?'鄰戶外窗':gateNames[k])+'　'+n+(k==='stairBlock'?'/16 層遭封堵':'/16 層連通');
  input.nextElementSibling.textContent=a;input.setAttribute('aria-label',a);
  input.nextElementSibling.title=(k==='stairBlock'?'封堵樓層　':'開啟樓層　')+floors.filter((_,i)=>v&1<<i).join('、')
 }else input.nextElementSibling.title=''
}
const canTouchGate=()=>!picking&&!['roof','exterior'].includes(opt.cam);
function unitStair(){return ['special','outdoor','safe','open'][opt.unit]}
function stairAction(key){return stairState(key,opt)}
function singleAction(k,i){return gateUnit(opt,k,i)}
let gateStack=[],gateMessage='',gateOwner=null,gateSignature='',hoveredGate=null;
const gateFingerprint=()=>JSON.stringify([opt.unit,opt.mask,opt.pipeFloor,opt.upperWindow,opt.extraLandings,opt.heat,opt.wetSource,opt.bits,opt.valves,opt.scope,opt.f,opt.targetFloor,opt.defects,opt.gateRows,opt.alt,opt.ventLog,opt.refFan,opt.smokeLimit,opt.limitLog,opt.stairSeconds,opt.stairLog]);
function gateHint(){return hintFor()}
function gateLabel(t='',active=false){
 let el=$('gateInfo');$('gateBar').setAttribute('data-alert',t&&t.includes('上限')?'yes':'no');el.textContent=t||gateMessage||gateHint();el.className=active||!t&&gateMessage?'active':''
}
function dropGate(){
 if(hoveredGate){hoveredGate=null;if(canTouchGate())gateLabel()}
 $('gateFocusB').hidden=true;if($('cvB').style)$('cvB').style.cursor='';$('cvB').title='';
 $('gateFocus').hidden=true;$('cv').style&&($('cv').style.cursor='');$('cv').title=''
}
function groupControl(){
 let key=inStudio()?unitStair():$('gateStair').value;
 if(!gateGroups[key]){$('gateStair').value='all';key='all'}
 return stairAction(key)
}
function refreshGroup(){
 const a=groupControl(),some=inStudio()?!!(opt.mask&a.bits):a.keys.some(k=>floorMask(opt,k));
 $('gateOpen').disabled=a.shut;$('gateShut').disabled=!some;
 const many=inStudio()&&(opt.unit===0||opt.unit===3);
 put('gateOpen',inStudio()?many?'兩道全開':'開梯門':'全開');put('gateShut',inStudio()?many?'兩道全關':'關梯門':'全關');
 for(let [id,t] of [['gateOpen','開啟'],['gateShut','關閉']]){
  let hint=t+a.name+(inStudio()?'全部梯口':' 16 層全部梯口');
  $(id).setAttribute('aria-label',hint);$(id).title=hint
 }
}
function gateSync(){
 dropGate();let sig=gateFingerprint(),enabled=canTouchGate();
 if(gateOwner!==opt||gateSignature!==sig){gateStack=[];gateMessage='';gateOwner=opt;gateSignature=sig}
 show('gateBar',enabled);syncDoorLegend();ventControls();directUI();if(!enabled)return;
 let group=!isBoat()&&(inStudio()?!!unitStair():opt.cam!=='demo');
 show('gateAll',group);show('gateStair',!inStudio());
 if(group)refreshGroup();
 $('gateUndo').disabled=!gateStack.length;
 if(!inStudio()&&opt.gateRows&&opt.cam!=='demo')put('gateHelp','圖上逐層設定優先。下方勾選會依所選範圍重設該項。');
 gateLabel();
 
}
function gateCommit(message,undo=false){
 const changed=!undo&&rememberOpenings(message);
 const playing=!undo&&(running||changed&&opt.time>0);
 gateMessage=changed?stepStamp(opt.time)+'　'+message:message;gateSignature=gateFingerprint();gateOwner=opt;
 rebuild(true);if(playing)play(true)
}
function changeGate(a,toOpen,idx=0){playPart(a,toOpen,idx)}
function undoGate(){reverseTap()}
tap('gateOpen',()=>changeGate(groupControl(),true));tap('gateShut',()=>changeGate(groupControl(),false));
tap('gateUndo',undoGate);
tap('stairFuel',()=>{
 if(!canTouchGate()||$('stairFuel').hidden)return;
 changeGate(singleAction(stairFuels[nearbyLanding(opt)],opt.f))
});
on('gateStair',()=>{refreshGroup();gateMessage='';gateLabel()});
// Project each portal, its open leaf and the stairs with the same camera as the drawing.
function gateHull(pts){
 let sorted=pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),h=[];
 for(let j=0;j<2;j++){
  let s=[];for(const p of sorted){
   while(s.length>1){let a=s.at(-2),b=s.at(-1);if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;s.pop()}
   s.push(p)
  }s.pop();h.push(...s);sorted.reverse()
 }return h
}
function gateTargets(p){
 const f=p.frame,{project:P,line,ft,sc}=f,o=p.o,marks=[],studio=inStudio(),which=o.unit;
 function add(a,pts,pad=0){
  const poly=gateHull(pts),xs=poly.map(v=>v[0]),ys=poly.map(v=>v[1]);
  marks.push({a,poly,pad,l:Math.min(...xs),r:Math.max(...xs),t:Math.min(...ys),b:Math.max(...ys)})
 }
 function box(a,l,r,b,t,y=0,v=y,pad=0){
  let pts=[];for(let x of [l,r])for(let h of [b,t])for(let d of [y,v])pts.push(P([x,d,h]));add(a,pts,pad)
 }
 function label(a,x,y,w,h=ft*1.28){add(a,[[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]],ft*.2)}
 if(o.section){for(let b of f.directLabels)label(b.a,b.x,b.y,b.w,b.h);return marks}
 function word(a,x,z,w=3.7){if(f.label&&line){let [u,v]=P([x,0,z]);label(a,u,v,Math.min(w*sc,ft*5.5))}}
 let one=(k,i)=>gateUnit(o,k,i),stairs=k=>stairState(k,o);
 function inlet(){return {name:'進水處',role:'inlet',inlet:true,shut:isFlooding(o)}}
 function unitDoor(x,bit=1,b=0,withWord=false,level=0){
  const a=one(bit,level),d=-1.06;
  if(which===1){
   box(a,.64,2.06,0,2.36,1.37,1.61);
   if(!line&&a.shut)box(a,1.89,2.01,0,2.28,.13,1.42);
   word(a,1.36,2.67,1.78);return
  }
  box(a,x-.095,x+.095,b,b+2.31,d-.73,d+.73);
  if(!line&&a.shut&&which!==3&&which!==13&&which!==8)box(a,x,x+1.35,b,b+2.27,d+.47,d+.74);
  if(withWord)word(a,x,b+2.645)
 }
 if(isBoat()){
  const split=o.cam==='split',only=o.cam.startsWith('floor')?Number(o.cam.slice(-1)):-1;
  for(let i=0;i<3;i++){
   if(only!==-1&&only!==i)continue;
   const z=i*(split?5.91:3.54);
   if(i===(o.topic===1?0:2)){
    const bx=o.topic===3?-8.57:-17.42;
    box(inlet(),bx-1.28,bx+1.27,z+.16,z+2.64,.5,4.43)
   }
   for(let [k,x] of [-10.62,-2.78,2.78,10.62].entries()){
    let a=boatPart(o,i,k);
    box(a,x-.25,x+.61,z+.04,z+2.61,-3.08,-.65);
    if(a.shut)box(a,x-.15,x+.54,z+.12,z+2.45,-.57,1.56);
    box(a,x-.49,x+.59,z+1.02,z+1.78,2.42,3.49)
   }
   if(i===2)box(boatPart(o,i,-1),-16.19,-13.98,z-.21,z+.48,-3.17,.36);
   box(boatPart(o,i,-2),-2.51,2.47,z,z+3.39,-1.49,3.14)
  }
 }else if(studio){
  if(o.real&&(which===11||which===14)){
   const a=which===14?{trial:true,name:'牆面材料',role:'lining',shut:o.proof==='a'}:{trial:true,name:'沙發',role:'sofa',shut:o.proof==='a'};
   let z=p.G.layout.zones[0];
   if(which===14){
    box(a,z.l-.21,z.l+.38,0,3.6,-2.18,2.18);box(a,z.r-.38,z.r+.21,0,3.6,-2.18,2.18);
    if(!line)box(a,z.l,z.r,.25,3.61,1.94,2.15);
    box({trial:true,name:'試驗火源',role:'fuel',shut:!!o.chair},-2.62,-.84,0,1.57,-1.61,1.39)
   }else box(a,-1.74,1.74,.05,1.45,-1.41,1.16)
   if(line&&f.label)label(a,f.x,f.y-sc*f.yMax-ft*1.59,ft*9)
  }
  if(which<=3){
   unitDoor(which===0?-1.86:0,1,0,which!==3);
   if(which===0){
    unitDoor(2.08,2,0,true);
    if(line&&f.label){const [x,y]=P([.115,0,3.81]);label({vent:true,name:'排煙室進排風'},x,y-.89*ft,ft*4.5)}
   
    for(let pt of ventPorts(f))label({vent:true,name:'排煙室進排風'},pt.x,pt.y,pt.w*1.18,pt.h*1.5)
   }
   if(which===1){box(one(2),-.14,.151,.95,2.58,-1.56,.22);word(one(2),-.98,2.94,2.51)}
   if(which===3)unitDoor(0,2,3.6);
   let a=stairs(unitStair()),l=which===0?2.08:0;
   if(which===1)box(a,2.73,8.26,.02,4.62,-2.1,-.22);
   else box(a,l+.12,l+5.91,.02,which===3?7.2:4.45,-1.94,1.88);
   if(line&&f.label){
    let y=f.y-sc*f.yMax-ft*1.59;
    if(which!==3)label(a,P([which===1?5.85:l+2.955,0,0])[0],f.y+ft*1.403,ft*5.4);
    if(which===3)label(a,P([2.955,0,0])[0],y,ft*5.25)
   }
  }else if(which===4)unitDoor(0,1,0,true);
  else if(which===5||which===12)box(one(1),-.24,.24,0,3.57,-2,2);
  else if(which===6){unitDoor(0,2);box(one(1),-4.09,4.09,2.69,3.39,-.4,1.04)}
  else if(which===7){
   const {width,head,sill,route}=p.G.layout.paths.at(-1),a=one(2),far=route[0][1]+width/2;
   box(a,-.124,.124,3.6+sill,3.6+head,far-width,far);
   if(!line&&a.shut)box(a,.1,.1+width,3.6+sill,3.6+head,far-.1,far);
   box(one(4),.36,2.44,3.21,3.78,-1.19,.54);box(one(1),-1.55,1.08,2.21,2.91,-1.55,-.36)
  }
  else if(which===8){unitDoor(0);unitDoor(0,2,3.6);box(one(2),.49,3.13,3.95,6.42,-.32,1.24)}
  else if(which===9){for(let z of [0,3.6])box(one(1,z?1:0),-.13,.13,z+.98,z+2.55,-2.08,2.04);box(one(2),-.87,1.38,3.24,3.84,-2,2)}
  else if(which===13){
   for(let j=0;j<4;j++)unitDoor(0,1,j*3.6,false,j);
   const section={name:'全部梯口',role:'group',group:true,allLandings:true,shut:[0,1,2,3].every(i=>levelPassage(o,i))};
   box(section,.31,5.88,0,14.38,-1.79,1.95);
   if(line&&f.label)label(section,P([2.72,0,0])[0],f.y-sc*f.yMax-ft*1.59,ft*4.92)
  }
  if(!o.real){
   const src=p.G.src.p,h={name:'起火處',role:'heat',shut:!!o.heat};
   box(h,src[0]-.555,src[0]+.555,src[2],src[2]+1.12,src[1]-.32,src[1]+.32,.065*ft);
   if(f.label){
    let [x,y]=P([src[0],src[1],src[2]+.203]),dir=x>f.w*.62?-1:1,yy=y-1.29*ft;
    if(yy<ft)yy=y+1.06*ft;
    label(h,x+dir*2.7*ft,yy,ft*2.68,ft*.96)
   }
  }
  if(f.label&&line){
   const by=f.y+ft*1.403,ty=f.y-sc*f.yMax-ft*1.59;
   if([4,5,6,12].includes(which))label(one(1),f.x,ty,ft*6.18);
   if(which===3)label(one(1),P([2.955,0,0])[0],by,ft*4.24);
   if(which===7||which===8||which===9){
    label(one(which===7?4:which===9?2:1),P([1.875,0,0])[0],by,ft*5.94);
    label(one(which===7?4:which===8?2:1,1),P([1.875,0,0])[0],ty,ft*5.44)
   }
   if(which===0)label({vent:true,name:'排煙室進排風'},P([.11,0,0])[0],by,ft*3.05)
  }
 }else if(o.cam==='demo'){
  let a=one('lab',o.f);box(a,-5.47,-3.78,0,2.73,-.13,.13);if(a.shut)box(a,-5.53,-4.75,0,2.73,-1.71,.01);
  box(one('window',o.f),-2.66,-.72,1,2.92,-.2,.32);
  box(one('slab',o.f),.917,2.776,.72,2.091,-1.77,.34);
  const {x,y,z}=detailDuct;
  box(one('duct',o.f),x-.91,x+.91,z-.528,z+.528,y-.22,y+.22);
 }else{
  let lo=p.m.opts.start??0,hi=p.m.opts.end??15;
  if(line&&f.label){
   const [xx,y]=P([16.77,0,0]),ty=y+ft*1.647;
   label(one('pipe',o.f),P([-3.7,0,0])[0],ty,ft*3.26);
   label(one('window',o.f),P([32.899,0,0])[0]+ft*.18,ty,ft*3.45);
   label({vent:true,name:'排煙室進排風'},xx,ty,ft*3.26)
  }
  if(p.G?.vent&&o.f>=lo&&o.f<=hi){
   let [x,y]=towerPort(f,o),d=Math.min(ft*1.8,Math.max(6,sc*1.26));
   label({vent:true,name:'排煙室進排風'},x,y,d,d)
  }
  for(let i=lo;i<=hi;i++){
   let z=3.6*i;
   for(const [k,[x,y]] of Object.entries(stairPiles)){
    if(o.cam==='specialview'&&k!=='inner')continue;
    const a=one(stairFuels[k],i);
    // Confine the empty target to the front landing. Stair flights still operate all doors.
    box(a,x-.88,x+.88,z+.03,z+(a.shut?1.45:.63),line?0:y-.45,line?0:y+.45,Math.min(sc*.14,2))
   }
   if(o.cam!=='specialview'){
    const {x,y,width,sill,head}=stairAirOpening;
    box(one('stairBlock',i),x-.17,x+.17,z+sill,z+head,line?0:y-width/2,line?0:y+width/2)
   }
   if(line){
    box(one('low',i),-22.24,-21.76,z+2.43,z+3.46);
    if(f.label){let {x,y,size}=floorBadge(f,i);label({zoom:true,i,name:(i+1)+'F'},x-size*1.04,y,size*2.17,Math.min(sc*2.1,ft*1.12))}
    for(const [k,x0,x1,z0,z1] of floorSymbols)box(one(k,i),x0,x1,z+z0,z+z1);
    for(const d of floorDoors){
     const a=one(d.key,i);
     box(a,d.x-.22,d.x+.22,z+d.sill+.02,z+d.head+.03);
     if(a.shut){
      // Match the horizontal open leaf drawn by elevationDraw, even when
      // zooming puts its tip outside the jamb's screen-space tap margin.
      const mid=z+d.head-.01,half=1.56*Math.max(.54,Math.min(ft*.129,sc*.106))/sc;
      box(a,d.x,d.x+(d.service?d.w:1.48),mid-half,mid+half)
     }
    }
   }else{
    if(o.cam==='specialview'){
     for(const {x,key,y,w} of floorDoors.filter(q=>q.key==='outer'||q.key==='inner')){
      let a=one(key,i);box(a,x-.126,x+.126,z+.014,z+2.34,y-w*.5,y+w*.5);
      if(a.shut)box(a,x,x+w,z+.01,z+2.27,y+w*.5-.125,y+w*.5+.02)
     }
     continue
    }
    box(one('low',i),-22.21,-21.8,z+2.36,z+3.38,-2.17,4.19);
    box(one('window',i),31.85,34.11,z+.89,z+2.52,-4.598,-4.288);
    box(one('edge',i),26.42,34.75,z-.15,z+.77,-4.72,-4.21);
    box(one('edge',i),26.48,34.77,z-.216,z+.149,-6.74,-4.53);
    for(const d of floorDoors){
     const {key,x,w,y,sill,head}=d,a=one(key,i);
     box(a,x-.126,x+.126,z+sill+.014,z+head+.03,y-w*.5,y+w*.5);
     if(a.shut)box(a,x,x+w,z+sill+.01,z+head-.04,y+w*.5-.125,y+w*.5+.02)
    }
   }
  }
  for(let [k,l,r,x]of [['safe',-36,-30,-32],['open',-11,-5,-8.11],['special',20.4,26.4,22.67],['outdoor',34.8,40.9,38.16]]){
   if(o.cam==='specialview'&&k!=='special')continue;
   let a=stairs(k);box(a,l,r,lo*3.6,(hi+1)*3.6,-1.84,3.89);
   if(f.label&&line){let [u,v]=P([x,0,57.6]);label(a,u,v-ft*1.57,Math.min(ft*4.45,sc*10.53))}
  }
 }
 for(let {t,x,y,sz,width,tip} of f.gateLabels||[]){
  const mark=a=>{label(a,x,y,width,sz*1.25);if(tip&&t!=='風管閘門')label(a,...tip,sz*.55,sz*.55)};
  if(isBoat()){
   const selected=o.cam.startsWith('floor')?+o.cam.slice(-1):null;
   if(['上層進水','破口封閉','停止進水','船殼破口'].includes(t))mark(inlet());
   else if(['水密門關妥','門洞敞開','分隔艙壁','同層艙壁','水密艙壁','隔艙進水','隔艙乾燥'].includes(t))mark(boatPart(o,o.topic===1?0:2,0));
   else if(t==='水密門')mark(boatPart(o,selected??0,0));
   else if(['甲板開口','完整甲板','分層甲板','水流到下一層','下層乾燥'].includes(t))mark(boatPart(o,2,-1));
   else if(['中央梯間','跨層梯間'].includes(t))mark(boatPart(o,2,-2));
   else if(t==='梯間入口')mark(boatPart(o,2,1));
   else if(['底層相鄰艙進水','底層相鄰艙乾燥'].includes(t))mark(boatPart(o,0,2));
   else if(['右側水密門','艙壁','右側艙室'].includes(t))mark(boatPart(o,selected??0,3));
   else if(t==='左側艙室')mark(boatPart(o,selected??0,0));
   continue
  }
  if(t==='排煙室'&&p.G?.vent){label({vent:true,name:'排煙室進排風'},x,y,width,sz*1.25);continue}
  if(studio&&which===7){if(t==='穿牆孔隙')mark(one(1));if(t==='上層維修門')mark(one(2));if(t==='管道間'||t==='樓板貫穿處')mark(one(4));continue}
  if(studio&&which===13&&t==='四樓梯口'){mark(one(1,0));continue}
  if(studio&&which===13&&(t==='樓梯間'||t==='一般樓梯')){label({name:'全部梯口',role:'group',group:true,allLandings:true,shut:[0,1,2,3].every(i=>levelPassage(o,i))},x,y,width,sz*1.25);continue}
  if(!studio&&t.includes('對外開口')){mark(one('stairBlock',o.f));continue}
  if(!studio&&t==='梯間防火門'){mark(one('outdoor',o.f));continue}
  const k=({'特別安全梯':'special','室內安全梯':'safe','一般樓梯':'open','樓梯間':studio?'open':'special','戶外安全梯':'outdoor','戶外梯':'outdoor','戶外平台':'outdoor'})[t];
  if(k&&(!studio||unitStair())){mark(stairs(k));continue}
  const n=studio?({'教室側防火門':1,'梯間側防火門':2,'鄰戶外窗':2,'入口防火門':1,'梯間防火門':1,'下層梯口':1,'區劃門':which===6?2:1,'防火閘門':1,'分間牆頂':1,'管線貫穿處':1,'防火窗':1,'井道出入口':1,'電梯井':2,'管道間':2,'陽臺外側':2,'天花板':1,'防火區劃牆':1,'區劃牆':1})[t]:
   ({'安全梯門':'safe','一般梯入口':'open','第一道門':'outer','第二道門':'inner','維修門':'pipe','走廊防火門':'zone','防火門':'zone','防火門與門弓器':'lab','固定式防火窗':'window','防火窗':'window','風管防火閘門':'duct','風管閘板':'duct','風管閘門':'duct','通風豎井':'duct','風管':'duct','管線與貫穿部位':'slab','分間牆頂':'low','分間牆':'low','管道間':'pipe','鄰戶外窗':'window','區劃門':'zone','區劃牆':'zone','外牆交接':'edge','陽臺':'edge','閱覽區':'read'})[t];
  if(n)mark(one(n,studio?0:o.f))
 }
 for(let b of f.directLabels||[])label(b.a,b.x,b.y,b.w,b.h);
 for(let b of f.signalHits||[]){label(b.a,b.x,b.y,b.w,b.h);marks[marks.length-1].signal=true}
 return marks
}
function gateAt(e,cv){
 const p=panes[cv===$('cvB')?1:0];if(!p?.frame||!canTouchGate())return null;
 const f=p.frame,rc=cv.getBoundingClientRect(),sx=rc.width/f.w,sy=rc.height/f.h;
 if(sx<=0||sy<=0)return null;
 if(!f.gateHits)f.gateHits=gateTargets(p);
 const x=(e.clientX-rc.left)/sx,y=(e.clientY-rc.top)/sy;
 let best=null,score=Infinity;
 const touch=e.pointerType==='touch';
 for(const mark of f.gateHits){
  const {l,r,t,b,pad,poly,a}=mark;
  const margin=pad||Math.min((touch?20:12)/sx,(inStudio()||opt.cam==='demo'?.55:1.04)*f.sc);
  const widen=a.key==='pipe'?Math.min(margin,.24*f.sc):margin;
  if(x<l-widen||x>r+widen||y<t-widen||y>b+widen)continue;
  let inside=true,near=Infinity;
  for(let i=0;i<poly.length;i++){
   let [u,v]=poly[i],[h,k]=poly[(i+1)%poly.length],dx=h-u,dy=k-v;
   if(dx*(y-v)-dy*(x-u)<0)inside=false;
   let t=clamp(((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy||1),0,1);
   near=Math.min(near,Math.hypot(x-u-t*dx,y-v-t*dy))
  }
  if(!inside&&near>widen)continue;
  let sc=(a.group?100000:0)+(inside?0:near)+Math.hypot(x-(l+r)/2,y-(b+t)/2)*.008;
  if(inside&&mark.signal)sc-=1.56;
  if(inside&&a.vent)sc-=.35;if(inside&&a.zoom)sc-=.75;
  if(inside&&a.role==='heat')sc+=.25;
  if(a.role==='stairFuel'&&!a.shut)sc+=3;
  if(sc<score){best=mark;score=sc}
 }
 return best
}
function showGate(mark,cv){
 if(hoveredGate===mark)return;
 if(!mark){dropGate();return}
 dropGate();hoveredGate=mark;
 let index=cv===$('cvB')?1:0;
 let {a,l,r,t,b}=mark,f=panes[index].frame,rc=cv.getBoundingClientRect(),sx=rc.width/f.w,sy=rc.height/f.h;
 const info=detailsFor(a,index);
 const msg=(duo?(index?'乙圖　':'甲圖　'):'')+a.name+(a.group&&!isBoat()&&!inStudio()?' · 16 層':'')+'　'+info.now+' → '+info.next;
 let el=$(index?'gateFocusB':'gateFocus');el.hidden=!isBoat()&&(a.group||['open','door','lift'].includes(a.role)||/門|梯口/.test(a.name));el.className=a.group?'gateGroup':'';
 let x=Math.max(1,(l+r)*sx/2-Math.max(7,(r-l)*sx/2+4)),y=Math.max(1,t*sy-4);
 Object.assign(el.style,{left:x+'px',top:y+'px',width:Math.min(rc.width-1-x,Math.max(14,(r-l)*sx+8))+'px',height:Math.min(rc.height-1-y,(b-t)*sy+8)+'px'});
 if(cv.style)cv.style.cursor='pointer';cv.title=msg;gateLabel(msg,true)
}

// One independent opening history per diagram. A record contains the complete
// portal state after an action. Geometry follows the playhead in both directions.
function liveBuilding(o){return o.variant==='school'&&!o.real&&o.cam!=='demo'&&o.cam!=='roof'}
function portalCode(o){
 return o.cam==='studio'?[o.mask,o.upperWindow==null?-1:+o.upperWindow,o.extraLandings??-1,+!!o.heat,+(o.pipeFloor!==false)]:gateKeys.map(k=>floorMask(o,k))
}
function useCode(o,c){
 if(o.cam==='studio'){
  o.mask=c[0];o.upperWindow=c[1]<0?undefined:!!c[1];o.extraLandings=c[2]<0?undefined:c[2];o.heat=!!c[3];o.pipeFloor=c[4]===0?false:undefined
 }else{
  o.defects={};o.gateRows=undefined;
  for(let i=0;i<c.length;i++)if(c[i]&&fieldIds.includes(gateKeys[i]))setFloorMask(o,gateKeys[i],c[i])
 }
 return o
}
const codesEqual=(a,b)=>a.length===b.length&&a.every((k,i)=>k===b[i]);
function lastAt(log,t){
 let a=0,b=(log?.length||0)-1;
 while(a<=b){let m=(a+b)>>1;if(log[m][0]<=t+1e-9)a=m+1;else b=m-1}
 return b<0?null:log[b]
}
function historyFor(o){return o.steps?.length?o.steps:[[0,portalCode(o),'初始分隔']]}
function validateSteps(d,s,expect){
 if(!s.steps||d.real||d.variant!=='school')return;
 expect(Array.isArray(s.steps)&&s.steps.length>0&&s.steps.length<=4096);
 let last=-1;
 d.steps=s.steps.map((e,j)=>{
  expect(Array.isArray(e)&&e.length===3&&Number.isFinite(e[0])&&e[0]>=0&&e[0]<=10000&&e[0]>last&&(!j?e[0]===0:true));
  const c=e[1];expect(Array.isArray(c)&&c.every(Number.isInteger));
  if(d.cam==='studio')expect(c.length===5&&[0,1].includes(c[4])&&c[0]>=0&&c[0]<=numPaths(d.unit)&&c[1]>=-1&&c[1]<=1&&c[2]>=-1&&c[2]<=7&&[0,1].includes(c[3]));
  else expect(c.length===gateKeys.length&&c.every(n=>n>=0&&n<=65535));
  last=e[0];return [last,c.slice(),String(e[2]).replace(/[<>&"']/g,'').slice(0,66)]
 });
 useCode(d,lastAt(d.steps,d.time)[1])
}
function clearActions(o){
 if(o.stairLog){o.stairSeconds=stairSecondsAt(o,o.time);delete o.stairLog}
 if(o.limitLog){o.smokeLimit=towerLimitAt(o,o.time);delete o.limitLog}
 delete o.steps;delete o.flashAt;delete o.rightFlashAt;delete o.ventLog;delete o.refFan;
 if(o.alt){o.alt={...o.alt};delete o.alt.steps;delete o.alt.ventLog}
}
function rememberOpenings(note){
 if(!liveBuilding(opt)||!panes[0]?.G?.flow)return false;
 const pair=duo&&!fanPair()&&!liningPair();
 if(pair&&!opt.alt)opt.alt=copyParts(panes[1].o);
 let changed=false;
 for(let j=0;j<(pair?2:1);j++){
  const before=panes[j].o,dst=j?opt.alt:opt;
  const code=portalCode(j?pinRight(opt):opt),old=portalCode(before),t=opt.time;
  if(codesEqual(old,code))continue;
  let log=historyFor(before).filter(e=>e[0]<t-1e-9);
  if(!log.length||!codesEqual(log.at(-1)[1],code))log.push([t,code,t>0?note:'初始分隔']);
  dst.steps=log;
  if(dst.ventLog)dst.ventLog=dst.ventLog.filter(e=>e[0]<=t);
  if(fanPair()&&opt.refFan)opt.refFan={...opt.refFan,ventLog:(opt.refFan.ventLog||[]).filter(e=>e[0]<=t)};
  changed=true
 }
 return changed
}
function refreshPlayhead(){
 if(!liveBuilding(opt))return;
 let changed=false;
 for(const side of [0,1]){
  if(side&&(!duo||!opt.alt||fanPair()))continue;
  let dst=side?opt.alt:opt;if(!dst.steps?.length)continue;
  let row=lastAt(dst.steps,opt.time);if(!row)continue;
  let ref=side?pinRight(opt):opt;
  if(!codesEqual(row[1],portalCode(ref))){
   useCode(ref,row[1]);if(side)opt.alt=copyParts(ref);changed=true
  }
 }
 if(!changed)return;
 const was=running,clock=last;
 gateOwner=opt;gateMessage='';gateSignature=gateFingerprint();
 rebuild(true,true);
 if(was){running=true;last=clock;put('play','暫停')}
}
function editPanel(note,fn){
 if(!liveBuilding(opt)){fn();rebuild(true);return}
 recordTap();fn();gateCommit(note)
}
function timeMarks(){
 const a=[];
 if(liveBuilding(opt))for(let [j,p] of panes.entries()){
  const prefix=duo?(j?'乙圖　':'甲圖　'):'';
  if(!j||!fanPair())for(let [t,code,label]of p.o.steps||[]){
   if(t>0)a.push([t,(fanPair()?'兩圖　':prefix)+label])
  }
  for(let [t,on]of p.o.ventLog||[])a.push([t,prefix+'進排風'+(on?'啟動':'停止')])
 }
 if(liveBuilding(opt)&&!inStudio())for(const [t,value] of opt.stairLog||[]){
  if(t>0)a.push([t,value?'樓梯累計受煙 '+value+' 秒':'已關閉樓梯計時'])
 }
 if(liveBuilding(opt)&&!inStudio())for(const [t,value] of opt.limitLog||[]){
  if(t>0)a.push([t,value?'濃煙引燃　居室 '+value+'% · 雜物 '+clutterLimit(value)+'%':'已關閉濃煙引燃'])
 }
 return a.sort((a,b)=>a[0]-b[0])
}
let actionTicks=[],stepText='';
function listActions(){
 actionTicks=timeMarks();stepText='';
 const end=horizon(),on=actionTicks.length>0,guide=lessonContext();
 const marks=panes.map(p=>p.G?.flow?.flashAt).filter(t=>Number.isFinite(t)&&t<=end);
 const ignitions=panes.flatMap(p=>{
  const h=p.G?.flow?.roomHeat;
  if(!h)return [];
  return [...h.spread,...h.smokeEvents.filter(e=>e.t!==e.source.t)]
 }).filter(s=>s.t<=end);
 show('eventTicks',on||!!guide||marks.length||ignitions.length);show('historyTray',on);
 html('eventTicks',ignitions.map(s=>'<i class="spread" style="left:'+(100*s.t/end).toFixed(3)+'%"></i>').join('')+marks.map(t=>'<i class="auto" style="left:'+(100*t/end).toFixed(3)+'%"></i>').join('')+(guide?guide.stops.map(([t])=>'<i class="stop" style="left:'+Math.min(100,100*t/end).toFixed(3)+'%"></i>').join(''):'')+actionTicks.map(([t])=>'<i style="left:'+Math.min(100,100*t/end).toFixed(3)+'%"></i>').join(''));
 html('historyLog',actionTicks.map(([t,label])=>'<button data-when="'+t+'"><b>'+stepStamp(t)+'</b> '+label+'</button>').join(''));
 $('zero').title=on?'重播操作（R）':'從頭播（R）'
}
function liveHint(){
 if(!liveBuilding(opt)||picking||hoveredGate||!actionTicks.length)return;
 const t=opt.time,a=lastAt(actionTicks,t),i=a?actionTicks.indexOf(a):-1,next=actionTicks[i+1];
 const s=a?stepStamp(a[0])+'　'+a[1]+(next?'　｜　下一步 '+stepStamp(next[0]):''):next?'將於 '+stepStamp(next[0])+'　'+next[1]:'';
 if(s&&($('gateInfo').textContent!==s||s!==stepText)){stepText=gateMessage=s;gateLabel(s,true)}
}
$('historyLog').onclick=e=>{const a=e.target.closest('[data-when]');if(a){atTime(+a.dataset.when);panel(false)}};
tap('blankRun',()=>{
 recordTap();clearActions(opt);opt.time=0;gateMessage='';
 gateSignature=gateFingerprint();panel(false);rebuild(true)
});

// Store per-zone smoke, sensible heat and door flux at 0.1 s intervals.
const smokeHz=10;
// Classroom scenario parameters. Neither number predicts carton ignition
// in a real stair. A smoke sample alone never qualifies as a heat source.
const towerPileSeconds=30;
const towerPileSmokeLimit=.005;
function atSample(a,t){
 if(!a||t<0)return 0;
 const k=Math.min(t*smokeHz,a.length-1),i=Math.floor(k);
 return i>=a.length-1?a[i]:a[i]+(a[i+1]-a[i])*(k-i)
}
// Never interpolate a future first arrival back into a smoke-free room.
function cellLoad(a,t){return t<a.t?0:atSample(a.col,t)}
// Use the same upper gas properties and source, heat loss, and aperture
// functions for the small sections and the linked building. SI units.
// Lower air is an ambient reservoir. No pressure or oxygen balance is solved.
const gasRho=1.204,gasCp=1.005,gasT=293.15,gasK=8700;
// A teacher-controlled relative smoke index, NOT a flammability limit.
// Normalize soot to the room volume or one metre of the ascending core
// at a landing. A roof landing is a reservoir. Use tenths for the slider,
// comparison labels and solver alike to avoid rounding a near miss into a hit.
function towerSmokeIndex(a,soot){
 if(!(soot>0))return 0;
 const ref=a.shaft&&a.level<N-1?a.flowArea*1:a.V;
 return Math.round(-1000*Math.expm1(-gasK*soot/ref))/10
}
function towerLimitAt(o,t){return lastAt(o.limitLog,t)?.[1]??o.smokeLimit??0}
function clutterLimit(value){return value*4/10}
const gasVolume=(m,E)=>(m+E/(gasCp*gasT))/gasRho;
function coolGas(a,dt){
 a.E*=Math.exp(-dt/65);
 if(a.E<=0||a.m<=1e-9)return;
 const rise=a.E/(a.m*gasCp),filled=Math.min(1,4*gasVolume(a.m,a.E)/a.V);
 const excess4=rise*rise*(6*gasT*gasT+4*gasT*rise+rise*rise);
 a.E=Math.max(0,a.E-dt*.40*5.670374419e-11*a.A*filled*excess4)
}
function firePlumeMass(Q,z,dT,L,D=.55){
 const qc=.65*Q,z0=.08469*Math.pow(Q,.4)-1.02*D;
 const entrain=(.07136*Math.cbrt(qc)*Math.pow(Math.max(0,Math.max(z,L)-z0),5/3)+.001929*qc)*Math.min(1,z/L);
 return dT>0?Math.min(entrain,qc/(gasCp*dT)):entrain
}
function apertureFlow(W,reduced,top,base,h){
 if(h>=top)return 0;
 return .7*2/3*W*Math.sqrt(2*reduced)*(Math.pow(top-h,1.5)-Math.pow(Math.max(0,base-h),1.5))
}
const fireLength=Q=>Math.max(.05,.22383*Math.pow(Q,.4)-1.02*.55);

// Upper-layer model for classroom sections. SI: s, kg, m, kJ, K.
// Ambient pressure, cool lower layer at 293.15K. Track upper gas, excess
// sensible enthalpy and soot independently, including in-transit parcels.
// Teaching approximation (not a CFAST executable or a pressure network).
function upperLayers(o,network){
 const {bins,links,starts,vent,frames,unitID}=network,dt=1/smokeHz,source=starts[0];
 const ops=o.ventLog||[],auto=o.ventBase!=='off',start=source.bin;
 const horizon=5*Math.ceil(Math.max(180,25/o.vh+18/o.vv,(frames.at(-1)?.[0]||0)+95,(ops.at(-1)?.[0]||0)+95,o.time||0)/5);
 const max=horizon*smokeHz+1,series=()=>new Float64Array(max),future=new Array(max);
 const T0=gasT,cp=gasCp,g=9.81,D=.55,K=gasK;
 const fireH=Math.max(0,source.p[2]-start.geo.z);
 // The material pair shares one bounded burner, an equivalent open doorway
 // and an instantaneous thermal indicator. The boards have no measured
 // ignition, toxic-product or flame-spread data in this teaching example.
 const pairRoom=unitID==='lining',thresholdC=600,holdSeconds=pairRoom?0:3,fillNeeded=0,canFlash=!!start.geo.fuels&&!start.outside;
 const extraPower=series(),dwell=series(),extraCase=pairRoom&&o.proof==='a';
 // Spatial order is an explicit classroom scenario, not a material test.
 // The same rug is exposed in either room. Its radiant dose is evaluated
 // separately from the smoke index and the upper-layer flashover indicator.
 const surfaces=pairRoom?{top:series(),wall:series(),rug:series(),flux:series(),carpetPower:series()}:null;
 let rugDose=0,rugAt=Infinity;
 const pairDoor=pairRoom?{raw:{kind:'door',width:.8,head:2.15,sill:0},start:[0,0,2.15]}:null;
 let flashAt=Infinity,firstHot=-1,extraStart=Infinity;
 // Common prescribed fire. The presentation's growth caps are assumptions.
 const ultra=o.hrr==='ultra'||(unitID==='tower'&&o.hrr==='tower5');
 const cap=pairRoom?300:ultra?(o.hrr==='tower5'?5000:3000):1055;
 const growth=ultra?75:o.hrr==='fast'?150:o.hrr==='medium'?300:0;
 const volume=gasVolume;
 const heat=series(),flame=series(),power=series(),created=series(),extracted=series(),outside=series(),travelling=series(),fanVol=series(),stored=series();
 let made=0,removed=0,lost=0,flying=0,pumped=0,j=0,w=0,manual=null;
 const activate=(a,t,p,via,blast=0)=>{
   if(t>=a.t)return;
   a.t=t;a.entry=p;a.via=via;a.blast=blast;
   for(const e of a.paths){
     let back=a===e.right,target=back?e.end:e.start;
     let dist=Math.hypot(target[0]-p[0],target[1]-p[1]);
     let travel=a.shaft?Math.max(0,target[2]-p[2])/o.vv+Math.abs(target[0]-p[0])/Math.max(1.45,o.vh):
       Math.max(0,dist-blast)/o.vh;
     e[back?'bReady':'aReady']=t+travel+(back?e.backLead:e.lead)
   }
 };
 for(const a of bins){
   const z=a.geo;a.H=Math.min(z.h,4.16);a.A=(z.r-z.l)*z.d*2;a.V=a.H*a.A;
   Object.assign(a,{t:Infinity,entry:null,paths:[],pulses:[],m:0,E:0,S:0,inFlight:0,vol:0,c:0,col:series(),soot:series(),thermal:series(),mass:series(),shaft:z.l===0&&['lift','pipe','floors','ordinary','window'].includes(unitID)});
   if(a.riser){
     // Open vertical cut, not a smoke reservoir. Track each arrival's
     // transit time to the top. Side openings remove a proportional share
     // from the passing stream, without changing its speed or first arrival.
     a.parcels=[];a.top=z.z+a.H;a.feed=series();a.logPass=series();a.logKeep=0
   }
 }
 for(const e of links){
   Object.assign(e,{t:Infinity,firstPlus:Infinity,firstMinus:Infinity,firstExit:Infinity,aReady:Infinity,bReady:Infinity,q:null,releases:[],open:false});
   e.left.paths.push(e);if(e.both)e.right.paths.push(e)
 }
 // Integrate a buoyant outward flux from an assumed neutral plane at
 // the layer base. No cold return flow carries soot. Widths in metres.
 function flux(a,e,back,t){
   if(a.vol<1e-8||a.S<=1e-15)return 0;
   const type=e.raw.kind,z=(back?e.end:e.start)[2]-a.geo.z;
   const head=a.H-a.h;
   const reduced=g*Math.max(0,a.dT/T0);
   if(type==='v'){
     const area=unitID==='pipe'?.14:unitID==='window'&&a.geo.l<0?.065:1.45;
     return .67*area*Math.sqrt(2*reduced*Math.min(3.6,head+1.2))
   }
   if(['duct','sleeve','hole'].includes(type)){
     const area=type==='duct'?.24:type==='sleeve'?.105:.092;
     const h=Math.max(0,z+.16-a.h);
     return .65*area*Math.min(1,h/.32)*Math.sqrt(2*reduced*h)
   }
   if(type==='gap')return .7*2/3*4.32*Math.sqrt(2*reduced)*(Math.pow(head,1.5)-Math.pow(Math.max(0,head-.56),1.5));
   const window=type==='jet',W=e.raw.width??(window?1.6:1.28),top=e.raw.head??(window?2.55:2.285),base=e.raw.sill??(window?1.03:0);
   if(a.riser&&(a===start||unitID==='pipe')){
     // A jet in an open shaft can cross a maintenance door or a landing
     // before the upper gas would fill the volume down to the door head.
     const dz=a.geo.z+Math.min(z,top)-a.entry[2];
     if(dz<0||passAt(a,t,dz)<=1e-9)return 0;
     return .68*W*Math.min(.65,head)*Math.sqrt(2*reduced*1.6)
   }
   if(a.outside||a.shaft&&unitID!=='pipe'){
     // An upward jet can intercept an open landing before filling a storey.
     return .68*W*Math.min(.65,head)*Math.sqrt(2*reduced*1.6)
   }
   return apertureFlow(W,reduced,top,base,a.h)
 }
 function withdraw(a,v,byTop=false){
   const f=Math.max(0,Math.min(1,v/Math.max(1e-15,volume(a.m,a.E))));
   const m=a.m*f,E=a.E*f,S=a.S*f;
   if(a.riser&&!byTop)a.logKeep+=Math.log(Math.max(1e-30,1-f));
   a.m-=m;a.E-=E;a.S-=S;return [m,E,S]
 }
 function enterRise(a,k,m,E,p){
   if(!a.riser||k>=max||m<=0)return;
   const ticks=Math.max(1,Math.ceil((a.top-p[2])/o.vv*smokeHz-1e-8));
   a.parcels.push({due:k+ticks,m,keep:a.logKeep});
   a.feed[k]+=volume(m,E)/dt
 }
 function dischargeRise(a,k){
   a.logPass[k]=a.logKeep;
   // The upper pipe may also be entered from its maintenance door, at
   // a higher elevation. Such parcels have a shorter time to the cut.
   let exitKg=0,kept=0;
   for(const packet of a.parcels){
     if(packet.due<=k)exitKg+=packet.m*Math.exp(a.logKeep-packet.keep);
     else a.parcels[kept++]=packet
   }
   a.parcels.length=kept;
   if(exitKg>0&&a.m>0)lost+=withdraw(a,volume(a.m,a.E)*(kept?exitKg/a.m:1),true)[2]
 }
 // Delayed equivalent inlet flow in m³/s, attenuated by lateral losses.
 // Temperatures and entrained mass remain in the visible-volume balance.
 function passAt(a,t,dz){
   const entered=t-dz/o.vv;
   if(dz<0||entered+1e-9<a.t||t<a.t)return 0;
   return atSample(a.feed,entered)*Math.exp(Math.min(0,atSample(a.logPass,t)-atSample(a.logPass,entered)))
 }
 for(let i=0;i<max;i++){
   const t=i/smokeHz;
   while(j+1<frames.length&&frames[j+1][0]<=t+1e-8)j++;
   while(w<ops.length&&ops[w][0]<=t+1e-9)manual=ops[w++][1];
   if(future[i])for(const [a,m,E,S,e,jet] of future[i]){
     a.m+=m;a.E+=E;a.S+=S;flying-=S;a.inFlight=Math.max(0,a.inFlight-volume(m,E));
     const inlet=e.left===a?e.start:e.end;
     activate(a,t,inlet,e,jet);
     enterRise(a,i,m,E,inlet)
   }
   future[i]=null;
   if(t>=source.time-1e-9)activate(start,t,source.p,null);
   let sum=0;
   for(const a of bins){
     if(a.riser)dischargeRise(a,i);
     a.vol=volume(a.m,a.E);
     a.col[i]=a.c=Math.min(1,a.vol/a.V);
     a.h=a.H*(1-a.c);a.soot[i]=a.S;
     a.thermal[i]=a.dT=a.m>1e-9?a.E/(a.m*cp):0;
     a.mass[i]=a.m;sum+=a.S
   }
   stored[i]=sum;travelling[i]=Math.max(0,flying);created[i]=made;extracted[i]=removed;outside[i]=lost;fanVol[i]=pumped;
   const baseQ=frames[j][2]===false?50:growth?Math.min(cap,1055*(t/growth)**2):o.hrr==='low'?100:300;
   if(extraCase&&baseQ>100){
     if(extraStart===Infinity)extraStart=t;
     const age=t-extraStart;
     extraPower[i]=1800*Math.min(1,(age/47)**2);
     surfaces.top[i]=Math.min(1,age/17);
     surfaces.wall[i]=clamp((age-17)/28,0,1);
   }else extraStart=Infinity;
   if(surfaces){
     // Grey layer with a bounded optical-path proxy. Visible soot extinction
     // does not directly give thermal emissivity. This is a teaching closure.
     const path=Math.max(0,start.H-start.h),kgm3=start.vol>1e-6?start.S/start.vol:0;
     const eps=1-Math.exp(-(.085+2000*kgm3)*path);
     const F=.84,net=F*eps*5.670374419e-11*((gasT+start.dT)**4-gasT**4);
     surfaces.flux[i]=Math.max(0,net);
     // The demonstration rug is outside the initial flame footprint. Direct
     // contact, liquid spread and burning drips are excluded. No smoke trigger.
     if((!extraCase||surfaces.wall[i]>=1)&&net>15)rugDose+=(net-15)*dt;
     else rugDose=Math.max(0,rugDose-dt);
     if(rugDose>=22&&rugAt===Infinity)rugAt=t;
     if(t>rugAt){
       const area=clamp((t-rugAt)/7,0,1);
       surfaces.rug[i]=area;
       surfaces.carpetPower[i]=180*area;
       extraPower[i]+=surfaces.carpetPower[i]
     }
   }
   const Q=baseQ+extraPower[i];
   power[i]=Q;
   if(canFlash&&start.c>=fillNeeded&&start.dT+20>=thresholdC){
     if(firstHot<0)firstHot=i;
     dwell[i]=(i-firstHot)/smokeHz;
     if(dwell[i]>=holdSeconds&&flashAt===Infinity)flashAt=t
   }else firstHot=-1;
   // Independently of the visibility of smoke, only the first qualifying
   // source compartment flashes. The 2.8 s graphic ramp adds no heat.
   if(t>=flashAt)flame[i]=Math.min(1,(t-flashAt)/2.8)*2.57;
   const L=Math.max(.05,.22383*Math.pow(Q,.4)-1.02*D);
   // Keep the localized flame identical in both rooms. Added surface
   // burning is drawn on the lining itself, not on the common burner.
   const burnerL=pairRoom?Math.max(.05,.22383*Math.pow(baseQ,.4)-1.02*D):L;
   heat[i]=Math.min(1.4,Math.max(.04,burnerL/2.51));
   if(i===max-1)break;
   // Only gas present at this instant can leave; in-flight parcels retain
   // their mass and heat even if the opening closes before they arrive.
   for(const e of links){
     if(!(e.open=frames[j][1][e.id]))continue;
     let left=t+1e-9>=e.aReady?flux(e.left,e,false,t):0;
     let right=e.both&&t+1e-9>=e.bReady?flux(e.right,e,true,t):0;
     const net=left-right,rev=net<0;
     if(Math.abs(net)<1e-9)continue;
     const a=rev?e.right:e.left,b=rev?e.left:e.right;
     const v=Math.min(Math.abs(net)*dt,volume(a.m,a.E)*.45,Math.max(0,b.V-volume(b.m,b.E)-b.inFlight));
     if(v<1e-10)continue;
     const [m,E,S]=withdraw(a,v),speed=Math.min(1.25,v/dt*.41);
     const due=i+Math.max(1,Math.ceil((rev?e.backDelay:e.delay)*smokeHz-1e-7));
     if(due<max)(future[due]??=[]).push([b,m,E,S,e,speed]);
     flying+=S;b.inFlight+=v;
     if(!e.q){e.q=series();e.t=t;e.firstExit=due/smokeHz;e.reverse=rev}
     if(rev)e.firstMinus=Math.min(e.firstMinus,t);else e.firstPlus=Math.min(e.firstPlus,t);
     if(i===0||e.q[i-1]*(rev?-1:1)<=0)e.releases.push({t,rev,boost:speed,exit:due/smokeHz});
     e.q[i]=(rev?-1:1)*v/dt
   }
   // Both rooms have the same atmospheric opening. Remove enthalpy, gas
   // mass and soot together via the ordinary buoyant door flow equation.
   if(pairDoor&&start.m>0)lost+=withdraw(start,flux(start,pairDoor,false,t)*dt)[2];
   if(vent&&(manual??(auto&&t>=vent.t))){
     // The ceiling exhaust also takes lower-layer air when the layer is thin.
     const v=4*dt*Math.min(1,Math.max(0,(vent.H-vent.h)/.60));
     const [m,E,S]=withdraw(vent,v);pumped+=volume(m,E);removed+=S
   }
   for(const a of bins){
     if(a.outside&&a.m>0)lost+=withdraw(a,volume(a.m,a.E)*dt/4)[2];
     // The linear 65 s loss alone overpredicts hot-layer temperatures as
     // the interface approaches the floor. Approximate additional radiative
     // loss over one plan area, with 0.40 effective coupling at depth H/4.
     // Remove the linear term already covered by the ambient loss model.
     // Re-evaluate after transport, and never remove more heat than remains.
     coolGas(a,dt)
   }
   if(start.t<=t&&Q>0){
     const z=Math.max(.03,start.h-fireH),qc=.65*Q,entrain=firePlumeMass(Q,z,start.dT,L,D);
     // Prescribed source terms, not a product classification. Use the same
     // effective heat equivalent to separate HRR and optical effects.
     const fuel=Q/35200,S=pairRoom?(baseQ*.004+extraPower[i]*.0377)*dt/35200:fuel*.0377*dt;
     start.m+=(entrain+fuel)*dt;start.E+=qc*dt;start.S+=S;made+=S;
     enterRise(start,i+1,(entrain+fuel)*dt,qc*dt,source.p);
     // Atmospheric-pressure volume closure. Excess displacement is booked,
     // not assigned to a shut door or silently counted as fan extraction.
     let excess=volume(start.m,start.E)+start.inFlight-start.V;
     if(excess>0)lost+=withdraw(start,excess)[2]
   }
 }
 const sample=(a,t)=>{let c=cellLoad(a,t),vol=c*a.V,soot=t<a.t?0:atSample(a.soot,t);
   return {c,vol,h:a.H*(1-c),kg:atSample(a.mass,t),dT:atSample(a.thermal,t),soot,opacity:vol>1e-6?-Math.expm1(-K*soot/vol):0}
 };
 const balance=t=>{
   const total=atSample(created,t),store=atSample(stored,t),travel=atSample(travelling,t),removed=atSample(extracted,t),loss=atSample(outside,t);
   return {stored:store,travel,sent:total,removed,outside:loss,error:total-store-travel-loss-removed}
 };
 const fan=vent&&{arrival:vent.t,fan:4,volume:vent.V,at(t){
   const last=lastAt(ops,t),on=last?last[1]:!!(auto&&t>=vent.t);
   return {...sample(vent,t),arrival:vent.t,on,last:last?.[0]??null,elapsed:Math.max(0,t-vent.t),removed:atSample(fanVol,t),Q:on?4:0,label:on?'運轉中':last?'已停機':auto?'待命':'停用'}
 }};
 function thermalAt(t){
   const k=Math.max(0,Math.min(max-1,Math.floor(t*smokeHz+1e-8)));
   return {upperC:20+atSample(start.thermal,t),flashed:t>=flashAt,hotFor:dwell[k]}
 }
 const riser=bins.find(b=>b.riser);
 function riseAt(t){
   const a=riser;if(!a||t<a.t||!a.entry)return null;
   const layer=sample(a,t),base=a.entry[2],top=a.top,speed=o.vv;
   return {id:a.id,label:a.geo.label,distance:(t-a.t)*speed,start:a.t,base,top,
     entry:a.entry,speed,volume:layer.vol,soot:layer.soot,opacity:layer.opacity,
     feed:passAt(a,t,0),atHeight:z=>z>top||layer.vol<=1e-10?0:passAt(a,t,z-base)}
 }
 return {cells:bins,links,bins,horizon,heat,flame,fan,balance,power,sample,layerModel:true,
   thermalAt,flashAt,canFlash,holdSeconds,thresholdC,fillNeeded,extraPower,surfaces,rugAt,riseAt}
}
// Coupled building calculation. A room has an ambient lower layer and one
// upper gas inventory. A vertical flight carries parcels between landings.
// In transit they have left the upstream mass, heat and soot ledgers. A
// later change of door state must not recall, duplicate or age them twice.
const furnishedKeys=['read','lab','classroom','office'];
const stairShaft=k=>k==='open'||k==='safe'||k==='inner'||k==='outdoor'||k==='pipe';
function towerBin(a){
 const {k,i}=a,shaft=stairShaft(k),room=furnishedKeys.includes(k);
 // Room and landing dimensions match the full and cutaway meshes.
 // The three aisle bays share the strip in front of the service shaft.
 const ranges={
  safe:[-36,-30],read:[-30,-22],lab:[-22,-11],open:[-11,-5],
  pipe:[-5,-2,-2.04,4.53],h0:[-5,-2,-4.58,-2.04],h1:[-2,1],h2:[1,5.72],
  classroom:[5.72,15.9],outer:[15.9,20.4],inner:[20.4,26.4],
  office:[26.4,34.8,-4.492,4.53],outdoor:[34.8,40.9,-4.492,4.53],
  // Exterior and above-partition paths represent local passing jets only.
  low:[-22.1,-21.9,-2.44,4.53],window:[31.82,33.81,-6.77,-4.492],edge:[27.01,28.71,-4.97,-4.49]
 };
 const [l,r,y0=-4.58,y1=4.53]=ranges[k],H=shaft?DH:DH-.23;
 const geo={l,r,y0,y1,d:(y1-y0)/2,cy:(y1+y0)/2,z:i*DH,h:H,fuels:room};
 const A=(r-l)*(y1-y0);
 return {id:a.id,k,level:i,geo,H,A,V:H*A,room,shaft,jet:['window','edge','low'].includes(k),
   flowArea:k==='pipe'?1.1:shaft?4.1:.75,
   outside:['window','edge','outdoor'].includes(k),stairBit:k==='outdoor'?1<<i:0}
}
function transit(o,network){
 if(network.unit)return upperLayers(o,network);
 const {bins,links,origins,vent,frames,node}=network,dt=1/smokeHz,ops=o.ventLog||[],auto=o.ventBase!=='off';
 const lastChange=Math.max(frames.at(-1)[0],ops.at(-1)?.[0]||0,o.secondary?.time||0,o.limitLog?.at(-1)?.[0]||0,o.stairLog?.at(-1)?.[0]||0);
 const tail=Math.max(125,Math.ceil(72/o.vh+56/o.vv));
 // Reserve time for delayed arrival via an exhausted lobby and for
 // successive landing fires. A late change can start a new chain.
 const chain=towerPileTail(frames),windowSeconds=chain?Math.max(390,tail)+chain:tail;
 const horizon=5*Math.ceil(Math.max(450,(o.secondary?.time||0)+210,lastChange+windowSeconds,o.time||0)/5);
 const max=smokeHz*horizon+1,series=()=>new Float32Array(max),accurate=()=>new Float64Array(max);
 const cells=[],inbound=new Array(max),madeLog=accurate(),heldLog=accurate(),movingLog=accurate(),
  outsideLog=accurate(),ventLog=accurate(),ventVolume=accurate(),overflowLog=accurate();
 let made=0,held=0,moving=0,outside=0,removed=0,pumped=0,overflow=0,fi=0,vi=0,manual=null;
 const outdoorFraction=-Math.expm1(-3*dt);
 const available=links.filter(e=>frames.some(row=>row[1][e.id]));
 for(const a of bins)Object.assign(a,{t:Infinity,c:0,m:0,E:0,S:0,inFlight:0,col:null,entry:null,paths:[],fire:null});
 for(const e of available){
  Object.assign(e,{t:Infinity,firstPlus:Infinity,firstMinus:Infinity,firstExit:Infinity,
   aReady:Infinity,bReady:Infinity,q:null,open:false,reverse:false});
  e.left.paths.push(e);if(e.both)e.right.paths.push(e);
  const {port,kind,a,b}=e.raw;
  e.up=kind==='v';
  e.gap=a.k==='low'||b.k==='low';
  e.facade=kind==='outside';
  e.aisle=!e.up&&!e.gap&&!e.facade&&!port;
  e.door=port?.key==='window'?{w:1.99,head:2.45,sill:.96}:port?.w?port:null;
  e.trips=[e.delay,e.backDelay].map(d=>Math.max(1,Math.ceil(d*smokeHz-1e-7)))
 }
 function activate(a,t,p,via){
  if(a.t!==Infinity)return;
  a.t=t;a.entry=p;a.via=via;a.col=series();a.soot=series();a.thermal=series();cells.push(a);
  for(const e of a.paths)if(e.left===a)e.aReady=t+e.lead;else e.bReady=t+e.backLead
 }
 // Fire origin and flashover are tracked separately for each furnished room.
 // A room already affected by smoke keeps that inventory when it ignites.
 const heat={rooms:[],piles:[],spread:[],smokeEvents:[],flashAt:Infinity,at:heatAt},radiation=[];
 const burning=new Set(),fires=[],pending=origins.slice().sort((a,b)=>a.t-b.t);
 function startFire(s){
  const a=s.a.bin;
  if(burning.has(s.a)&&!a.fire?.smokeOnly)return;
  if(!origins.includes(s)){
   const later=origins.findIndex(x=>x.a===s.a&&x.t>=s.t&&!x.smokeOnly);
   if(later>=0)origins.splice(later,1);
   origins.push(s)
  }
  if(a.fire?.smokeOnly)a.fire.ends=s.t;
  a.fire=s;fires.push(s);burning.add(s.a);
  if(!a.room)return;
  s.time=s.t+(a.H-(s.p[2]-a.geo.z))/o.vv;
  const win=a.paths.find(e=>e.raw.port?.key==='window'),windowHistory=[];
  if(win)for(const [t,flags] of frames){
   const open=!!flags[win.id];
   if(windowHistory.at(-1)?.[1]!==open)windowHistory.push([t,open])
  }
  const room={source:s,speed:o.vv,geo:a.geo,flashAt:Infinity,smokeAt:Infinity,hotSince:Infinity,hot:series(),power:series(),
   layerAt:t=>sample(a,t),
   windowAge(t){
    const w=lastAt(windowHistory,t);
    return w?.[1]?Math.max(0,t-Math.max(w[0],this.flashAt)):0
   },
   thermalAt(t){
    const flashed=t>=this.flashAt;
    return {upperC:flashed?null:20+sample(a,t).dT,hotFor:flashed?3:atSample(this.hot,t),
     smokeInvolved:t>=this.smokeAt,smokeAt:this.smokeAt,flashed,flashAt:this.flashAt,flashEligible:t>=s.t,flashLimit:3,thresholdC:600,fireFloor:s.f+1}
   }};
  a.roomFire=room;heat.rooms.push(room);
  towerExposure(room,node,frames,radiation,burning)
 }
 // A threshold event is a separate teaching cue. Never set flashAt from
 // smoke. In an already burning room it expands the existing source once.
 function checkFurnishings(a,t,limit){
  if(!a.room||!limit||a.roomFire?.smokeAt<=t||a.roomFire?.flashAt<=t)return;
  const score=towerSmokeIndex(a,a.S);
  if(score<limit)return;
  let room=a.roomFire;
  if(!room){
   const n=node(a.k,a.level);
   const fire={a:n,s:a.k,f:a.level,t,p:[n.p[0],n.p[1],a.geo.z+.515],
    spread:'濃煙達標示意',from:a.via?(a.via.right===a?a.via.left.id:a.via.right.id):null};
   startFire(fire);heat.spread.push(fire);room=a.roomFire
  }
  if(!room||t<room.source.t)return;
  const source=room.source;
  source.smokeAt=room.smokeAt=t;
  heat.smokeEvents.push({t,source,score,limit})
 }
 const checkPiles=towerPileStepper(o,network,heat,startFire,max);
 function heatAt(t){
  const r=heat.rooms.find(r=>r.flashAt<=t)||heat.rooms.find(r=>r.source.t<=t);
  const state=r?r.thermalAt(t):{upperC:null,hotFor:0,flashed:false,flashEligible:false,flashAt:Infinity,flashLimit:3,thresholdC:600};
  let latest;for(const s of heat.spread){if(s.t>t)break;latest=s}
  return latest?{...state,latestSpread:latest}:state
 }
 function snapshot(a,i){
  a.vol=gasVolume(a.m,a.E);a.col[i]=a.c=Math.min(1,Math.max(0,a.vol/a.V));a.h=a.H*(1-a.c);
  a.thermal[i]=a.dT=a.m>1e-9?a.E/(a.m*gasCp):0;a.soot[i]=a.S;
  // An ascending stream occupies a portion of the flight, not a horizontal
  // layer spanning the entire stair. Use its soot inventory for presence.
  a.smoky=a.S*gasK>towerPileSmokeLimit*a.flowArea*a.H;
  if(a.roomFire&&i/smokeHz>=a.roomFire.source.t){
   const r=a.roomFire;
   if(a.dT>=580){
    if(!Number.isFinite(r.hotSince))r.hotSince=i;
    r.hot[i]=(i-r.hotSince)/smokeHz;
    if(r.hot[i]>=3&&!Number.isFinite(r.flashAt)){
     r.flashAt=i/smokeHz;heat.flashAt=Math.min(heat.flashAt,r.flashAt)
    }
   }else r.hotSince=Infinity
  }
 }
 function sample(a,t){
  const ok=t>=a.t,c=ok?cellLoad(a,t):0,soot=ok?atSample(a.soot,t):0,vol=c*a.V;
  return {c,vol,h:a.H*(1-c),soot,index:towerSmokeIndex(a,soot),dT:ok?atSample(a.thermal,t):0,
   opacity:vol>1e-7?-Math.expm1(-gasK*soot/vol):0}
 }
 // All sinks and transfers withdraw the same fraction of each inventory.
 function take(a,v){
  const frac=Math.min(1,Math.max(0,v/Math.max(1e-14,gasVolume(a.m,a.E))));
  const m=a.m*frac,E=a.E*frac,S=a.S*frac;
  a.m-=m;a.E-=E;a.S-=S;
  return [m,E,S]
 }
 function drive(a,e){
  if(a.vol<1e-8||a.S<1e-15)return 0;
  if(e.up){
   // At the configured vertical speed, gas traverses each flight in a
   // delay queue, plus a short mixing interval on the landing. Downstream
   // inventory limits capacity but equal soot fractions cannot stop ascent.
   const transfer=-Math.expm1(-dt*o.vv/.82);
   return Math.min(a.vol*transfer/dt,o.vv*a.flowArea)
  }
  const g=9.81*Math.max(0,a.dT/gasT);
  if(a.jet||a.shaft){
   const port=e.door;
   const fraction=a.jet?.31:a.k==='outdoor'?.06:.045;
   const rate=a.vol*fraction/dt;
   return Math.min(rate,port?port.w*(port.head-port.sill)*Math.max(.15,Math.sqrt(g)):4.5)
  }
  if(e.gap)return apertureFlow(6.97,g,a.H,2.30,a.h);
  if(e.door)return apertureFlow(e.door.w,g,e.door.head,e.door.sill,a.h);
  if(e.facade)return apertureFlow(.19,g,a.H,a.H-.27,a.h);
  return o.vh*2.54*(a.H-a.h)
 }
 function send(e,i,t){
  if(!e.open)return;
  const left=t+1e-9>=e.aReady?drive(e.left,e):0;
  const right=e.both&&t+1e-9>=e.bReady?drive(e.right,e):0;
  const rate=left-right;if(Math.abs(rate)<1e-9)return;
  const back=rate<0,a=back?e.right:e.left,b=back?e.left:e.right;
  const v=Math.min(Math.abs(rate)*dt,gasVolume(a.m,a.E)*.85,b.V-gasVolume(b.m,b.E)-b.inFlight);
  if(v<=1e-10)return;
  const [m,E,S]=take(a,v),due=i+e.trips[+back];
  if(due<max)(inbound[due]??=[]).push(b,m,E,S,e);
  moving+=S;b.inFlight+=v;
  if(!e.q){e.t=t;e.firstExit=due/smokeHz;e.reverse=back;e.q=series()}
  if(back)e.firstMinus=Math.min(e.firstMinus,t);else e.firstPlus=Math.min(e.firstPlus,t);
  e.q[i]=(back?-1:1)*v/dt
 }
 function emit(s,t,i){
  const a=s.a.bin;
  if(s!==a.fire)return;
  const Q=towerFirePower(s,t);
  if(a.roomFire)a.roomFire.power[Math.max(0,i-Math.round(s.t*smokeHz))]=Q;
  if(t+1e-9<s.time)return;
  const z=Math.max(.03,a.h-(s.p[2]-a.geo.z));
  const mass=s.smokeOnly?gasRho*1.4:firePlumeMass(Q,z,a.dT,fireLength(Q))+Q/35200;
  const soot=dt*(s.smokeOnly?.0003:Q*.0377/35200);
  a.m+=mass*dt;a.E+=.65*Q*dt;a.S+=soot;made+=soot;
  // The constant-pressure closure accounts separately for expansion beyond
  // the available volume. It cannot create a flow through a closed door.
  const excess=gasVolume(a.m,a.E)+a.inFlight-a.V;
  if(excess>0)overflow+=take(a,excess)[2]
 }
 for(let i=0;i<max;i++){
  const t=i/smokeHz;
  let changed=!i;
  while(fi+1<frames.length&&frames[fi+1][0]<=t+1e-9){fi++;changed=true}
  if(changed)for(const e of available)e.open=frames[fi][1][e.id];
  while(vi<ops.length&&ops[vi][0]<=t+1e-9)manual=ops[vi++][1];
  for(const s of pending)if(s.t<=t+1e-9&&!burning.has(s.a))startFire(s);
  const arrivals=inbound[i];
  if(arrivals){
   for(let j=0;j<arrivals.length;j+=5){
    const a=arrivals[j],m=arrivals[j+1],E=arrivals[j+2],S=arrivals[j+3],e=arrivals[j+4];
    a.m+=m;a.E+=E;a.S+=S;moving-=S;
    a.inFlight=Math.max(0,a.inFlight-gasVolume(m,E));
    activate(a,t,e.left===a?e.start:e.end,e)
   }
   inbound[i]=null
  }
  for(const s of fires)if(t+1e-9>=s.time)activate(s.a.bin,t,s.a.p,null);
  held=0;
  for(const a of cells){snapshot(a,i);held+=a.S}
  const limit=towerLimitAt(o,t);
  if(limit)for(const a of cells)checkFurnishings(a,t,limit);
  if(checkPiles)checkPiles(i,frames[fi],limit);
  madeLog[i]=made;heldLog[i]=held;movingLog[i]=Math.max(0,moving);
  outsideLog[i]=outside;overflowLog[i]=overflow;ventLog[i]=removed;ventVolume[i]=pumped;
  if(i===max-1)break;
  const fanOn=manual??(auto&&vent&&t>=vent.t);
  if(fanOn&&vent?.m>0){
   const v=Math.min(vent.vol,4*dt*Math.min(1,(vent.H-vent.h)/.60));
   removed+=take(vent,v)[2];pumped+=v
  }
  for(const a of cells)if(a.outside&&a.m>0&&!(a.stairBit&frames[fi][3])){
   outside+=take(a,a.vol*(a.stairBit?outdoorFraction:.065*dt))[2]
  }
  for(const e of available)send(e,i,t);
  for(const a of cells)coolGas(a,dt);
  for(const s of fires)emit(s,t,i);
  for(const r of radiation){
   if(burning.has(r.target))continue;
   const fire=r.advance(t,frames[fi][1]);
   if(fire&&fire.t<=horizon){heat.spread.push(fire);startFire(fire)}
  }
 }
 origins.sort((a,b)=>a.t-b.t);
 heat.spread.sort((a,b)=>a.t-b.t);
 heat.piles.sort((a,b)=>a.source.t-b.source.t);
 function balance(t){
  const sent=atSample(madeLog,t),stored=atSample(heldLog,t),travel=atSample(movingLog,t),removed=atSample(ventLog,t),
   outside=atSample(outsideLog,t),overflow=atSample(overflowLog,t);
  return {sent,stored,travel,removed,outside,overflow,error:sent-stored-travel-removed-outside-overflow}
 }
 function outdoorAt(t,floor){
  const a=node('outdoor',floor)?.bin;
  if(!a)return {blocked:false,load:0,outflow:0};
  const blocked=!!(lastAt(frames,t)?.[3]&a.stairBit),load=cellLoad(a,t);
  return {blocked,load,outflow:blocked?0:load*a.V*outdoorFraction/dt}
 }
 const fan=vent&&{arrival:vent.t,volume:vent.V,fan:4,at(t){
  const last=lastAt(ops,t),on=last?last[1]:!!(auto&&t>=vent.t);
  return {...sample(vent,t),on,last:last?.[0]??null,arrival:vent.t,elapsed:Math.max(0,t-vent.t),removed:atSample(ventVolume,t),Q:on?4:0,
   label:on?'運轉中':last?'已停機':auto?'待命':'停用'}
 }};
 return {cells,links:available,bins,horizon,fan,balance,roomHeat:heat,outdoorAt,sample}
}

// For each end of a path, wait for the front to reach the opening before
// releasing a parcel. Long ducts have a travel time on each side of the damper.
function studioTransit(o,G){
 const {zones,paths,id}=G.layout,src=G.src;
 // Only a shaft that continues beyond the drawing has this open top.
 // The lower pipe stays a bounded compartment until its slab path opens.
 const bins=zones.map(a=>({geo:a,id:a.id,outside:id==='window'&&a.l===0||id==='outside'&&a.id===1,
   riser:id==='special'&&a.id===2||id==='inside'&&a.id===1||id==='pipe'&&a.id===3}));
 const links=paths.map((k,i)=>{
  const s=k.route,kind=k.kind,duct=kind==='duct',vertical=kind==='v',gate=vertical&&id==='window'&&k.a===0;
  let travel=0;
  for(let j=1;j<s.length;j++){const a=s[j-1],b=s[j];travel+=Math.max(Math.hypot(a[0]-b[0],a[1]-b[1])/o.vh,Math.abs(a[2]-b[2])/o.vv)}
  const lead=duct||gate?travel/2:0;
  const delay=duct||vertical?travel-lead:kind==='gap'?.37:kind==='hole'?.34:.2;
  return {left:bins[k.a],right:bins[k.b],both:!vertical,start:s[0],end:s.at(-1),rate:kind==='sleeve'?2.28:duct?1.34:kind==='gap'?2.15:kind==='hole'?.82:vertical?(gate?1.65:5.8):kind==='jet'?3.9:5.4,
   id:i,raw:k,delay,backDelay:delay,lead,backLead:lead}
 });
 const frames=historyFor(o).map(([t,c])=>[t,plan(useCode({...o},c)).paths.map(e=>!!e.enabled),!!c[3]]);
 const zone=zones[src.z],rise=bins[src.z].riser?0:(zone.z+Math.min(zone.h,4.16)-src.p[2])/o.vv;
 const flow=G.flow=transit(o,{unit:true,unitID:id,pipe:id==='pipe',bins,links,frames,starts:[{bin:bins[src.z],time:rise,p:src.p}],vent:hasVent(o)?bins[1]:null});
 G.vent=flow.fan;G.maxTime=flow.horizon;
 G.routes.length=0;
 for(let a of bins){
  const h=G.hits[a.id];h.t=a.t;h.p=a.entry;h.link=a.via?{from:a.via.left===a?a.via.right.id:a.via.left.id}:null
 }
 for(let e of links)if(e.q){
  const r=e.raw;
  G.routes.push({s:r.route,link:r,line:[e.t,e.firstExit],from:r.a,to:r.b,stream:e})
 }
 const base=G.at;
 G.at=t=>{
  let st=base(t);st.fire=atSample(flow.heat,t);st.ceiling=flow.canFlash&&t>flow.flashAt?atSample(flow.flame,t):0;
  Object.assign(st,flow.thermalAt(t));
  st.rise=flow.riseAt(t);
  if(G.vent)st.fan=G.vent.at(t);
  for(const a of st.ms){
   const z=a.zobj,c=bins[a.z],load=cellLoad(c,t);
   a.load=load;a.age=t-c.t;a.layer=flow.sample(c,t);
   if(id==='pipe'&&z.l===0&&!c.riser&&c.entry&&c.via)a.age-=Math.max(0,z.z+3.36-c.entry[2])/o.vv;
   if(a.age<0||load<.000005){a.op=0;a.depth=0;continue}
   let span=o.vh*a.age+(c.blast||0)*(1-Math.exp(-a.age/1.1));
   a.start=Math.max(z.l,a.cx-span-.06);a.end=Math.min(z.r,a.cx+span+.06);
   a.depth=load;a.op=a.layer.opacity;
   a.exhaustFactor=Math.min(1,.13+2.1*load);
  }
  st.smoked=st.ms.filter(a=>a.op>.008);
  return st
 };
 return G
}

// 16-storey network. The gate belongs to the crossing, not to the shaft:
// closing a landing does not interrupt a plume already rising in the stair.
function towerTransit(o){
 const allOpen={...o,defects:Object.fromEntries(gateKeys.map(k=>[k,true])),gateRows:undefined,scope:'all'};
 const {ns,edges,node,starts}=compute(allOpen,true);
 const bins=ns.map(a=>{
  a.t=Infinity;a.prev=null;
  return a.bin=towerBin(a)
 });
 const flags=Object.fromEntries(gateKeys.map((k,i)=>[k,i]));
 const links=edges.map((e,id)=>{
  const {a,b,kind,sec}=e,A=a.k,B=b.k,up=kind==='v',ex=kind==='outside',hall=/^h\d/.test(A);
  let gate=null,f=a.i,extra=0;
  if(up){
   if(['edge','window'].includes(A)){gate=A;f=b.i}
  }else if(e.port)gate=e.port.key;
  else if(hall)gate=null;
  else if(A==='outer'&&B==='inner')gate='inner';
  else if(A==='low'||B==='low')gate='low';
  else if(B==='edge'){gate=B;extra=f<15?1<<(f+1):0}
  else if(B==='window')gate='window';
  else gate=A;
  const gated=gate!=null&&Object.hasOwn(flags,gate);
  // Each door crossing uses the exact distance to the threshold. If the
  // front has already reached the leaf, only the remaining distance is due.
  const fraction=!gated?0:e.port?e.fraction:up?.46:hall?.5:A==='lab'&&B==='low'?.79:A==='low'?.08:.68;
  const lead=sec*fraction,backLead=gated?sec*(1-fraction):0;
  return e.stream={id,left:bins[a.id],right:bins[b.id],both:e.both,start:a.p,end:b.p,raw:e,
   lead,backLead,delay:Math.max(.1,sec-lead),backDelay:Math.max(.1,sec-backLead),key:gated?flags[gate]:-1,mask:(1<<f)|extra}
 });
 // Keep the actual per-floor fuel masks with each action. The all-open
 // graph used to enumerate passages above must never supply landing fuel.
 const frames=historyFor(o).map(([t,c])=>[t,links.map(e=>e.key<0||!!(c[e.key]&e.mask)),true,c[flags.stairBlock]??0,c]);
 for(const e of links)if(e.key>=0)e.openAt=t=>!!lastAt(frames,t)?.[1][e.id];
 for(let i=0;i<starts.length;i++){
  const source=starts[i];
  if(!stairFuels[source.s])continue;
  // A second point selected on an already lit pile is the same fire.
  if(i&&starts[0].a===source.a&&starts[0].pile){starts.splice(i--,1);continue}
  if(towerHasPile(source.a,lastAt(frames,source.t)))lightTowerPile(o,source);
  else source.smokeOnly=true
 }
 const flow=transit(o,{unit:false,bins,links,frames,node,origins:starts,vent:hasVent(o)?node('outer',o.f).bin:null});
 const roomHeat=flow.roomHeat;
 flow.flashAt=roomHeat.flashAt;
 for(const a of ns){a.t=a.bin.t;let via=a.bin.via?.raw;if(via)a.prev=via.a===a?via.b:via.a}
 const active=ns.filter(a=>isFinite(a.t)).sort((a,b)=>a.t-b.t);
 const arrivals=Array.from({length:N},(_,i)=>{
  const list=active.filter(a=>a.i===i);
  return {floor:i,first:list[0],hall:list.find(a=>/^h\d/.test(a.k)),rooms:list.find(a=>['lab','office','classroom','read'].includes(a.k)),vert:list.find(a=>shaftAbbr.includes(a.k))}
 });
 const wet=edges.filter(e=>e.stream.q),spans=wet.filter(e=>e.kind==='v');
 const entry=Math.min(Infinity,...spans.map(e=>e.stream.t));
 return {ns,node,active,starts,edges:wet,arrivals,spans,flow,vent:flow.fan,maxTime:flow.horizon,at(t){
  const now=active.filter(a=>a.t<=t),levels=new Set(now.map(a=>a.i)),top=Math.max(o.f+1,...now.map(a=>a.i+1));
  let highest=null,lead=null;
  for(let a of spans){
   const v=a.stream;if(t<v.t)continue;
   const r=clamp((t-v.t)/Math.max(.1,v.firstExit-v.t),0,1);
   let z=a.a.p[2]+(v.lead/a.sec+(1-v.lead/a.sec)*r)*a.dist;
   if(!highest||z>highest.z){highest={z,k:a.a.k,a};lead=r<1?a:null}
  }
  return {...roomHeat.at(t),entry,highest,lead,now,top,levels,rooms:now.filter(a=>['lab','read','office','classroom'].includes(a.k)).length,fan:flow.fan?.at(t)}
 }}
}
function smokeModel(o){
 if(o.section)return sectionModel(o);
 if(!liveBuilding(o))return o.cam==='studio'?study(o):compute(o);
 return o.cam==='studio'?studioTransit(o,study(o)):towerTransit(o)
}

function towerHasPile(a,frame){
 return !!(frame?.[4]?.[gateKeys.indexOf(stairFuels[a.k])]&(1<<a.i))
}
function lightTowerPile(o,source){
 source.pile=true;
 source.p=[...stairPiles[source.s],source.f*DH+stairFlameZ];
 source.time=source.t+(source.a.p[2]-source.p[2])/o.vv;
 return source
}
// Illustrative local landing fire in kW. Its growth and smoke contribution
// continue after the door closes. It cannot flash over an entire stair.
function towerFirePower(s,t){
 if(t<s.t)return 0;
 if(s.pile||s.landing)return towerPilePower(s,t);
 if(s.smokeOnly)return 0;
 const base=Math.min(5000,1055*((t-s.t)/75)**2);
 if(!(t>=s.smokeAt))return base;
 // Widespread burning starts immediately. Ramp the existing burner to the
 // same cap to avoid an instantaneous jump in smoke inventory or heat.
 return base+(5000-base)*Math.min(1,(t-s.smokeAt)/15)
}
function towerPilePower(source,t){
 return t<source.t?0:60+540*Math.min(1,(t-source.t)/45)**2
}

// Leave time for sequential heating to reach the last landing, even when
// the first of sixteen stacked piles is on the ground floor.
function towerPileTail(frames){
 let longest=0;
 for(const fuel of Object.values(stairFuels)){
  const index=gateKeys.indexOf(fuel);
  let run=frames.reduce((m,row)=>m|row[4][index],0),count=0;
  while(run){count++;run&=run<<1}
  longest=Math.max(longest,count)
 }
 return longest*towerPileSeconds
}

// Each simulated landing keeps its own exposure clock. An interruption
// pauses it. Leaving a landing clear means no cartons, but the optional
// scenario assumes other ignitable material nearby. This event is not
// flashover and does not assign flammability to the stairs or to smoke.
const stairDurations=[0,15,30,45,60,90,120];
function stairSecondsAt(o,t){return lastAt(o.stairLog,t)?.[1]??o.stairSeconds??towerPileSeconds}
function stairReading(o,a,t,has){
 const ticks=a?.smokeTicks,elapsed=ticks?ticks[Math.min(ticks.length-1,Math.floor(t*smokeHz+1e-7))]/smokeHz:0;
 const sec=stairSecondsAt(o,t),target=has?clutterLimit(sec):sec;
 const fire=a?.fire;
 if(fire&&fire.t<=t&&!fire.smokeOnly)return fire.pile?'紙箱起火':'平台起火';
 return target?'累計 '+Math.floor(elapsed)+' / '+target+' 秒':has?'堆放紙箱':'無紙箱'
}
function towerPileStepper(o,network,heat,addSource,max){
 const {node,frames,origins}=network,sites=[];
 const adjacent={safe:'read',open:'lab',inner:'classroom',outdoor:'office'};
 for(const [k,fuel] of Object.entries(stairFuels)){
  const fuelKey=gateKeys.indexOf(fuel),door=gateKeys.indexOf(k);
  const outer=k==='inner'?gateKeys.indexOf('outer'):-1;
  for(let f=0;f<N;f++){
   const bit=1<<f,a=node(k,f),room=node(adjacent[k],f);
   const manual=origins.find(s=>s.pile&&s.a===a);
   sites.push({a,room,manual,bit,door,outer,fuelKey,fire:null,elapsed:0,previous:false,first:-1})
  }
 }
 return (i,frame,limit)=>{
  const t=i/smokeHz,c=frame[4],seconds=stairSecondsAt(o,t);
  for(const site of sites){
   const {a,manual,room,bit,door,outer,fuelKey}=site,bin=a.bin;
   if(site.fire){
    if(room.bin.fire||!seconds)continue;
    // The adjacent room is exposed only across a continuously open path.
    // The extra five seconds is a narrated delay, not a material property.
    if(!(c[door]&bit)||(outer>=0&&!(c[outer]&bit))||!room.bin.smoky){
     site.first=-1;continue
    }
    if(site.first<0)site.first=i;
    if(i-site.first<5*smokeHz)continue;
    const ar=room.bin.geo,x=ar.l>bin.geo.l?ar.l+.79:ar.r-.79;
    const local={a:room,s:room.k,f:a.i,t,p:[x,room.p[1],ar.z+.47],from:a.id,spread:'樓梯經開啟的門延燒至同層',landingTransfer:true};
    addSource(local);if(room.bin.fire===local)heat.spread.push(local);
    continue
   }
   if(manual&&t>=manual.t-1e-9){
    site.fire=manual;heat.piles.push({source:manual,powerAt:t=>towerPilePower(manual,t)});continue
   }
   if(t<bin.t||bin.fire&&!bin.fire.smokeOnly)continue;
   if(!bin.smokeTicks)bin.smokeTicks=new Uint32Array(max);
   if(site.previous)site.elapsed++;
   bin.smokeTicks[i]=site.elapsed;
   site.previous=!!seconds&&!!bin.smoky;
   const has=!!(c[fuelKey]&bit),target=has?clutterLimit(seconds):seconds;
   const score=limit&&has?towerSmokeIndex(bin,bin.S):0;
   const density=has&&limit&&score>=clutterLimit(limit);
   if(!density&&!(seconds&&site.elapsed>=target*smokeHz&&(bin.smoky||bin.smokeTicks[i]>bin.smokeTicks[i-1])))continue;
   const source=lightTowerPile(o,{a,s:a.k,f:a.i,t,spread:a.label+(has?'紙箱':'平台')+(density?'（濃煙達標示意）':'（累計受煙示意）'),
     landing:true,exposureSeconds:site.elapsed/smokeHz,viaTimer:!density});
   if(!has){
    source.pile=false;source.p[2]=a.i*DH+.14;source.time=source.t+(a.p[2]-source.p[2])/o.vv
   }
   if(density)heat.smokeEvents.push({t,source,score,limit:clutterLimit(limit)});
   addSource(source);
   if(bin.fire!==source)continue;
   site.fire=source;bin.smokeTicks.fill(site.elapsed,i);
   heat.spread.push(source);
   if(source.pile)heat.piles.push({source,powerAt:t=>towerPilePower(source,t)})
  }
 }
}

// A target represents combustible contents next to a particular opening.
// Effective radiation factors, cooling and ignition dose are teaching
// assumptions, NOT measured material or door ratings. Only the exposed fuel
// can ignite. Stair smoke or the stair structure alone is never a fuel.
function towerExposure(room,node,frames,radiation,burning){
 const {source}=room,{s,f,t:ignition}=source;
 const through=(from,to)=>from?.adj.find(([n])=>n===to)?.[2].stream.id;
 function expose(target,paths,x,y){
  if(!target||burning.has(target))return;
  const routes=paths.filter(p=>p.ids.every(id=>id!=null)&&frames.some(([,v])=>p.ids.every(i=>v[i])));
  if(!routes.length)return;
  const dt=1/smokeHz,decay=Math.exp(-dt/55),ambient=gasT;
  let stored=0,hot=0;
  radiation.push({target,advance(t,flags){
   stored*=decay;
   if(t<ignition||source.a.bin.t>t)return;
   const a=source.a.bin;
   if(t<=room.flashAt)hot=Math.min(580,a.dT*Math.min(1,a.vol/a.A/.38));
   let factor=0,name;
   for(const route of routes)if(route.factor>factor&&route.ids.every(i=>flags[i])){
    factor=route.factor;name=route.name
   }
   if(!factor)return;
   const incident=factor*5.67e-11*((ambient+hot)**4-ambient**4);
   stored+=Math.max(0,incident-10)*dt;
   if(stored<125)return;
   const when=(Math.round(t*smokeHz)+1)/smokeHz,p=[x,y,target.i*DH+.515];
   return {a:target,s:target.k,f:target.i,p,t:when,time:when+(target.p[2]-p[2])/room.speed,spread:name,from:source.a.id}
  }})
 }
 const a=source.a;
 if(s==='lab'||s==='read'){
  const b=node(s==='lab'?'read':'lab',f),gap=node('low',f);
  expose(b,[
   {ids:[through(a,b)],factor:.58,name:'連通門'},
   {ids:[through(a,gap),through(gap,b)],factor:.44,name:'牆頂空隙'}
  ],s==='lab'?-24:-19.7,-2.5)
 }
 if(f+1>=N||s!=='office')return;
 const b=node(s,f+1);
 function vertical(k,factor,name){
  const below=node(k,f),above=node(k,f+1);
  return {ids:[through(a,below),through(below,above),through(above,b)],factor,name}
 }
 expose(b,[vertical('window',.47,'上下層外窗'),vertical('edge',.43,'外牆層間縫')],31.2,-2.93)
}

// Draw the parcel that actually crossed at its own departure time. After a
// closure the tail advances and clears the opening, while room smoke remains.
const tracerWeight=x=>x>0?Math.min(1,1.18*Math.pow(x,.32)):0;
function streamAt(e,t,reverse=false){
 if(!e.q||t<0||e.openAt&&!e.openAt(t))return 0;
 let j=Math.min(e.q.length-1,Math.floor(t*smokeHz+1e-7));
 return Math.max(0,(reverse?-1:1)*e.q[j])
}
function drawReleases(g,f,o,G,t,haze){
 const {zones,id}=G.layout;
 for(let e of G.flow.links){
  if(!e.q||t<=e.t)continue;
  const k=e.raw;
  for(let reverse of [false,true]){
   if((reverse?e.firstMinus:e.firstPlus)>=t)continue;
   const path=reverse?k.route.slice().reverse():k.route;
   const to=zones[reverse?k.a:k.b],from=zones[reverse?k.b:k.a],end=path.at(-1),start=path[0];
   const L=reverse?e.backDelay:e.delay,vertical=k.kind==='v',duct=k.kind==='duct';
   const shaft=id==='pipe'&&to.l===0,sleeve=k.kind==='sleeve';
   const dir=to.l>=from.r-.1?1:-1;
   if(G.flow.bins[to.id].riser)continue; // risingPlume samples smoke that has crossed the opening.
   if(id==='outside'&&k.kind==='h'){
    // The stair door is perpendicular to the neighbour's window.
    // Its plume moves along depth rather than from the far end of the flight.
    if(!to.cy||!f.line){
     g.save();clipCell(g,f,to);
     for(let i=0;i<28;i++){
      const u=(i+(t*11)%1)/28,q=streamAt(e,t-L-u*2.3,reverse);if(q<=0)continue;
      haze([1.35+.19*Math.sin(6*u+t),end[1]+(reverse?1.13:-2.3)*u,end[2]+(reverse?1.41:2.12)*u],
       .31+u*.81,.56*tracerWeight(q/2)*(1-u*.67),i,1.05)
     }
     g.restore()
    }
   }else if(!vertical&&!duct&&!(id==='pipe'&&to.l===0)){
    // At the lintel the hot jet bends upward, then spreads below the ceiling.
    g.save();clipCell(g,f,to);
    for(let n=0;n<36;n++){
     const d=(n+((t*12.245)%1))/36,flight=d*2.94;
     const rate=streamAt(e,t-flight,reverse);if(rate<.00003)continue;
     const fast=Math.min(1,rate/4.5),xrise=(1.13+fast*1.29)*(1-Math.exp(-flight*1.6))+.29*flight;
     let x=(dir>0?to.l:to.r)+dir*xrise;
     let peak=to.z+Math.min(to.h,4.13)-.21,endZ=end[2],z=endZ+(peak-endZ)*(1-Math.exp(-flight*1.47));
     const j=n%5+.3*to.id,sw=t*3.1-flight*3.6+1.8;
     const rad=(k.kind==='hole'?.129:k.kind==='gap'?.207:.296)+Math.min(.94,flight*.55);
     let alpha=.77*Math.min(1,Math.sqrt(rate/1.49))*(1-d*.91);
     if(id==='outside'&&to.id===1)alpha*=Math.max(0,1-1.34*d);
     haze([x+.114*Math.sin(sw*1.9),end[1]+.117*Math.cos(sw),z+.125*Math.sin(sw)],rad,alpha,j,.86);
     if(fast>.55&&n<17)haze([x-dir*.092,end[1]-.094,z-.14],rad*.77,alpha*.53,j+2,1.03)
    }
    g.restore()
   }
   if(id==='pipe'&&shaft){
    // The lower plume originates in the wall sleeve. The upper plume starts
    // at the slab gap. The two shafts have independent geometric clips.
    const duration=(to.z+3.44-end[2])/o.vv;
    g.save();clipCell(g,f,to,to.l+.06,to.r-.07,0,3.49);
    for(let j=0;j<(sleeve?2:3);j++){
     const n=sleeve?23:42;
     for(let i=0;i<n;i++){
      let u=(i+((t*o.vv*9.7+j*.31)%1))/n;
      let age=u*Math.max(.26,duration),rate=streamAt(e,t-L-age,reverse);
      if(rate<.0001)continue;
      const phase=t*3.98-age*4.71+j*1.67;
      const z=end[2]+u*(to.z+3.43-end[2]);
      const x=sleeve?.17+.99*Math.pow(u,.76)+j*.206:[.83,1.39,1.97][j]+.19*Math.sin(u*4.7+j);
      const rad=(sleeve?.194:.257)+u*(sleeve?.374:.51);
      const alpha=Math.min(.595,Math.pow(rate*.79,.48)*.39)*(sleeve?.72:.94);
      haze([x+rad*(.37*Math.sin(phase)+.19*Math.sin(2.13*phase)),sleeve?-.975+j*.27:-.628+.22*Math.cos(phase*.89),z],rad,alpha,j*2.3+i*.37,1.17)
     }
    }
    g.restore()
   }
   if((id==='outside'&&k.kind==='jet'||id==='window')&&to.l===0){
    g.save();clipCell(g,f,to);
    for(let n=0;n<28;n++){
     const u=(n+(t*12)%1)/28,q=streamAt(e,t-L-u*2.3,reverse);if(q<=0)continue;
     const rise=id==='outside'?1.995:3.3;
     const fade=id==='outside'?(1-u)**2:1-u*.68;
     haze([end[0]+u*1.176+.116*Math.cos(6*u+t),end[1],end[2]+u*rise],.403+u*.902,.42*tracerWeight(q/2)*fade,n,1.07)
    }
    g.restore()
   }
   if(vertical&&id!=='pipe'||duct){
    let total=0,seg=[];
    for(let j=1;j<path.length;j++){let a=path[j-1],b=path[j],length=Math.hypot(...a.map((x,i)=>x-b[i]));seg.push([a,b,length]);total+=length}
    let pos=0;
    for(let [a,b,len] of seg){
     let n=Math.max(3,Math.ceil(len/.17));
     for(let j=0;j<n;j++){
      const h=(j+((t*8)%1))/n,u=(pos+len*h)/total;
      let d=duct?u*2-1:u;
      if(duct&&d<0){
       const bin=reverse?e.right:e.left;
       if(t<bin.t+Math.hypot(bin.entry[0]-start[0],bin.entry[1]-start[1])/o.vh+u*2*e.lead)continue;
       const q=atSample(bin.col,t);haze(a.map((x,k)=>k===2&&f.line?3.02:x+(b[k]-x)*h),.209,.67*tracerWeight(q),j,.795);
       continue
      }
      const q=streamAt(e,t-Math.max(0,d)*L,reverse);if(!q)continue;
      let p=a.map((x,i)=>x+(b[i]-x)*h);if(duct&&f.line)p[2]=3.02;
      if(!duct)p[0]+=.099*Math.sin(j+t*3);
      haze(p,duct?.244:id==='window'&&k.a===0?.224:.579,Math.min(.68,Math.sqrt(q)*.494),j,duct?.7:1.15)
     }
     pos+=len
    }
   }else{
    // Very short openings, including the annular space around vertical pipes.
    for(let i=0;i<6;i++){
     let u=(i+.5)/6,q=streamAt(e,t-u*L,reverse);if(!q)continue;
     const p=start.map((v,k)=>v+(end[k]-v)*u);
     haze(p,vertical?.231:sleeve||k.kind==='hole'?.203:.341,Math.min(.68,.42*Math.sqrt(q)),i,.81)
    }
   }
  }
 }
}
function towerTraces(G,t,m,puff){
 const lo=m.opts.start||0,hi=m.opts.end??15;
 for(const e of G.edges){
  const {a,b,stream:s}=e;
  if(s.t>t||Math.max(a.i,b.i)<lo||Math.min(a.i,b.i)>hi)continue;
  const up=e.kind==='v',pipe=up&&a.k==='pipe';
  if(up&&(pipe||a.k==='safe'||a.k==='open'||a.k==='inner')){
   // One travelling lattice per shaft. The packet number follows the
   // particle into the next storey, so neither its shape nor its lateral
   // position restarts at a landing. Use the solver's rounded travel time.
   const travel=s.firstExit-s.t;
   const delay=Number.isFinite(travel)&&travel>0?Math.round(travel*smokeHz)/smokeHz:s.delay;
   const count=pipe?24:16,phase=t*count/delay,last=Math.floor(phase);
   const x=a.p[0],y=a.p[1]-(pipe?.45:.69);
   for(let j=0;j<count;j++){
    const u=(phase-last+j)/count,z=a.p[2]+(b.p[2]-a.p[2])*u;
    if(z<lo*DH||z>=(hi+1)*DH)continue;
    // Only sample what actually left this landing. An earlier door
    // closure cuts off the feed but cannot remove the in-flight tail.
    const rate=streamAt(s,(last-j)*delay/count);
    if(rate<1e-8)continue;
    const packet=last-j-a.i*count,seed=packet*3.179+x*2.87;
    const density=Math.sqrt(rate/(rate+(pipe?.14:1.08)));
    const wave=packet*7.83/count+x*.71+z*.42;
    const drift=.54*Math.sin(wave)+.28*Math.cos(wave*1.67)+.18*Math.sin(seed);
    const r=(pipe?.63:1.31)*(.56+.44*density)*(1+.16*Math.cos(wave*1.52)+.09*Math.sin(seed*2));
    const opacity=density*(.74+.15*Math.sin(wave*1.24)+.08*Math.cos(seed));
    puff([x+(pipe?.24:.71)*drift,y+.26*Math.cos(wave+seed),z],r,opacity,1.19,seed,0,0)
   }
   continue
  }
  const hatch=e.port?.service;
  // The entry and exit legs are on opposite sides of the leaf. Read the
  // historical mask, never the solver's final state after running ahead.
  const gated=s.key>=0&&!!s.openAt,closed=gated&&!s.openAt(t);
  const n=Math.max(3,Math.ceil(e.dist/(hatch?.31:up?.45:.79)));
  for(let rev of [false,true]){
   if(t<(rev?s.firstMinus:s.firstPlus))continue;
   const A=rev?b:a,B=rev?a:b,delay=rev?s.backDelay:s.delay,lead=rev?s.backLead:s.lead;
   const crossing=gated?streamAt(s,t,rev):0;
   // Move the sample positions with the gas, so a short release does
   // not disappear in a succession of stationary patches.
   const duration=lead+delay,phase=up?0:t*n/duration,step=Math.floor(phase);
   for(let j=0;j<(up?n+1:n);j++){
    const u=(j+phase-step)/n,lag=u*duration-lead;
    // Stop the approach at the instant of closure. On the receiving
    // side draw only parcels released before it, moving away from the leaf.
    if(closed&&lag<=0)continue;
    let q=lag>=0?streamAt(s,t-lag,rev):atSample(A.bin.col,t-lag-lead)*1.66;
    if(gated&&lag<0)q=Math.min(q,crossing*2);
    if(q<1e-8)continue;
    const alpha=tracerWeight(q*.51),k=a.id*3.187+b.id*.32+(j-step)*3.179;
    let p=A.p.map((x,i)=>x+(B.p[i]-x)*u);
    if(e.aperture){
     const v=rev?1-u:u,m=e.fraction,H=e.aperture;
     p=v<m?a.p.map((x,i)=>x+(H[i]-x)*v/m):H.map((x,i)=>x+(b.p[i]-x)*(v-m)/(1-m))
    }
    if(p[2]<lo*3.6-.069||p[2]>(hi+1)*3.6)continue;
    if(up){p[0]+=.105*Math.sin(4.2*t-u*8);p[1]-=.42}
    if(!up&&!hatch)p[2]-=.19*alpha;
    const radius=up?1.32:hatch?Math.min(.79,e.port.w*.36+Math.abs(p[0]-e.port.x)*.38):1.037;
    // The tail may still reach the landing centre. Leave a clear seam
    // at the shut leaf even while that smoke is moving downstream.
    let extent=radius*(.56+.44*alpha);
    if(closed&&e.aperture&&e.port){
     const axis=e.port.key==='window'?1:0;
     const clearance=Math.abs(p[axis]-e.aperture[axis])-.13;
     if(clearance<.05)continue;
     extent=Math.min(extent,clearance*.84)
    }
    puff(p,extent,alpha*(up?.82:.74),up?1.24:.76,k);
    if(up&&j<n){
     const j2=(j+(t/Math.max(.1,delay)*n)%1)/n;
     if(j2*(delay+lead)-lead>t-s.t)continue;
     puff([p[0]+Math.sin(k)*.14,p[1]-.18,A.p[2]+j2*e.dist],radius*.755,alpha*.52,1.29,k+2.33)
    }
   }
  }
 }
}

// Draw a travelling plume at the open cut. A sample at z comes from an
// earlier door/shaft entry, so closing the door leaves a moving tail.
function risingPlume(g,f,a,r,t,haze,pipe){
 const [x0,y0]=r.entry,height=r.top-r.base;
 if(height<.01||r.volume<1e-8)return;
 g.save();clipCell(g,f,a,a.l+.02,a.r-.06,Math.max(0,r.base-a.z-.22),r.top-a.z);
 const count=Math.ceil(height*11),phase=(t*r.speed*count/height)%1;
 for(let i=0;i<count;i++){
  const u=(i+phase)/count,step=u*height,z=r.base+step;
  const q=r.atHeight(z);if(q<=.000001)continue;
  const d=tracerWeight(q/(pipe?.13:2.1)),beta=1-Math.exp(-1.27*step);
  const x1=pipe?a.l+1.4:a.l+2.02;
  const center=x0+(x1-x0)*beta;
  const w=(pipe?.19:.26)+beta*(pipe?.48:.74);
  for(let j=-1;j<2;j++){
   const phase=(i+Math.floor(t*r.speed*count/height)*.001)*.3+j*3.12+1.42*t;
   const x=clamp(center+w*(.53*j+.21*Math.sin(phase)),a.l+.10,a.r-.11);
   const y=y0+beta*(.24*j+.1*Math.sin(z*4+t*2.5));
   haze([x,y,z],w*(.94+.12*Math.sin(phase+2.4)),(.22+.20*(1-u))*d*(j===0?1:.68),j*4+17+i*.565,1.17)
  }
 }
 g.restore()
}
function riseDistance(r){return Math.min(r.distance,54).toFixed(1)+' m'}
function riseLabel(g,f,a,r,t,pipe){
 const {w,h,sc,project,ft}=f;
 const size=Math.min(ft*1.03,w/26,h/15),bh=1.76*size,bw=size*8.45;
 const x0=pipe?a.l+1.41:a.l+2.13;
 let [ax,ay]=project([x0,-.75,r.top-.13]);
 if(ax<-size||ax>w+size||ay>h+size)return;
 const limit=r.distance>=54;
 let x=pipe?project([a.r,.94,r.top])[0]+bw*.66:project([a.l+3.16,0,r.top])[0],y;
 if(pipe)y=ay+size*1.65;
 else if(f.line)y=ay-1.6*size;
 else y=ay+size*.36;
 x=clamp(x,bw/2+.34*size,w-bw/2-.34*size);y=clamp(y,bh/2+.24*size,h-bh/2-.23*size);
 g.save();g.lineCap='round';g.lineJoin='round';
 const ink='#143746',arrow='#f5bc67',fy=clamp(ay+size*1.29,size*.42,h-size*1.4);
 const tail=fy+Math.min(sc*.66,1.57*size);
 if(Math.abs(x-ax)>bw/2)for(const [color,weight] of [['white',.25],[ink,.085]])trace(g,ax,fy,x,y,weight*size,color);
 if(fy>y+bh*.5||Math.abs(ax-x)>bw*.55){
  for(const [c,weight] of [['white',.328],[ink,.141]]){
   trace(g,ax,tail,ax,fy,weight*size,c);
   for(let side of [-1,1])trace(g,ax,fy,ax+side*size*.36,fy+.42*size,weight*size,c)
  }
 }
 g.beginPath();g.roundRect(x-bw/2,y-bh/2,bw,bh,size*.28);
 g.fillStyle=ink;g.fill();g.strokeStyle='#fff';g.lineWidth=.096*size;g.stroke();
 const cx=x-bw*.411;
 trace(g,cx,y+.424*size,cx,y-.421*size,.132*size,arrow);
 for(let side of [-1,1])trace(g,cx,y-.421*size,cx+side*.29*size,y-.061*size,.132*size,arrow);
 printOn(g,(limit?'已達 ':'上升 ')+riseDistance(r),x+.52*size,y+.001*size,size*.99,'white','center',710,bw-size*1.67,false);
 g.restore()
}


// Mechanism close-ups. The clock is an illustration progress parameter.
// No temperature, activation time, or fire resistance can be inferred from it.
const sectionNames={60:'冷氣風管貫穿部放大',70:'塑膠管受熱與膨脹封堵'};
const sectionIndex=o=>o.section?o.unit*10:o.unit;
const stepStamp=t=>opt.section?Math.round(t/24*100)+'%':sl(t)+' 秒';
function sectionLesson(index){
 const o=newTheme(index/10,true);
 o.section=index===70?'plastic':'air';o.smokeDuct=index===60&&ductChoice==='extract';o.time=0;o.mask=index===70?1:2;o.line=true;o.heat=true;
 return o
}
function sectionModel(o){
 const layout=plan(o),plastic=o.section==='plastic',history=historyFor(o),data=[];
 const curve=(x,a,b)=>{let u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)};
 const extract=!plastic&&!!o.smokeDuct,limit=extract?280:hvacLimit;
 let sensor=20,tripAt=Infinity,detectAt=Infinity;
 let warm=0,passHeat=0,exitHeat=0,gapHeat=0;
 let exposure=0,foam=0,damage=0,internal=0,outer=0,blade=0,smoke=0,throughHeat=0;
 const dt=.05;
 for(let j=0;j<=480;j++){
  let time=j*dt,c=lastAt(history,time)[1],hot=!!c[3],missing=plastic&&!!(c[0]&1),gap=!!(c[0]&2);
  if(extract&&smoke>.60&&detectAt===Infinity)detectAt=time;
  const inlet=extract?(detectAt===Infinity?0:curve(time,detectAt,detectAt+.95)):1;
  if(!plastic&&sensor>=limit&&tripAt===Infinity)tripAt=time;
  const tripped=tripAt!==Infinity;
  if(tripped)blade=curve(time,tripAt,tripAt+1.0);
  let aperture=plastic?Math.max(0,damage-foam):1-blade;
  // Here a normally shut smoke inlet commands extraction. A separate
  // thermal damper and fan interlock close the example branch afterwards.
  const fan=extract&&inlet>.97&&aperture>.001;
  const flow=aperture*smoke*(extract?(fan?inlet:0):1),leak=!plastic&&gap?smoke:0;
  // Illustrative failure of duct connections only. The sleeve and the
  // damper have separate support. Leaking smoke around a sleeve is not a
  // trigger for separation on the unexposed side.
  const leftDrop=plastic||extract?0:curve(exposure,8.1,10.4);
  const rightDrop=plastic||extract?0:curve(throughHeat,12.3,14.6);
  data.push({time,hot,warm,passHeat,exitHeat,gapHeat,limit,inlet,fan,detectAt,extract,sensor,tripped,tripAt,missing,gap,smoke,foam,damage,exposure,aperture,internal,outer,flow,leak,blade,leftDrop,rightDrop});
  // Independent, dimensionless heat response to exposure and passage.
  warm+=((hot?1:0)-warm)*dt*1.14;
  const input=warm*aperture*(extract?(fan?inlet:0):1);
  exitHeat+=(passHeat*.73-exitHeat)*dt*.75;
  passHeat+=(input*.88-passHeat)*dt*(input>.02?1.32:.28);
  gapHeat+=((gap&&!plastic?warm*.6:0)-gapHeat)*dt*.78;
  if(hot&&!plastic)throughHeat+=dt*aperture;
  if(hot)exposure+=dt;
  smoke+=((hot?1:0)-smoke)*dt*.72;
  damage=curve(exposure,3.6,10.7);
  if(plastic&&!missing)foam=Math.max(foam,curve(exposure,3.2,10.2));
  // A first-order thermal element. The diagram uses illustrative progression
  // units, not a test of response time. Once released the linkage stays shut.
  if(extract){
    const gas=hot?20+410*curve(exposure,1,8)*inlet:20;
    sensor+=(gas-sensor)*(-Math.expm1(-dt/8))
  }else if(!plastic)sensor+=((hot?175:20)-sensor)*(-Math.expm1(-dt/12));
  internal=clamp(internal+dt*(flow*.52*(1-internal)-.038*internal),0,1);
  outer=clamp(outer+dt*(leak*.36*(1-outer)-.047*outer),0,1)
 }
 return {section:true,flow:true,layout,hits:[],src:layout.spots[0],maxTime:24,at:t=>data[Math.min(480,Math.max(0,Math.floor(t*20+1e-7)))]}
}
function sectionTitle(){
 if(!inStudio())return;
 const focus=!!opt.section,pipe=opt.unit===7,can=pipe;
 show('detailLink',can&&!picking);
 show('fastChoices',!focus);show('deeper',!focus&&opt.unit!==14);show('sequence',!focus);
 if(!can&&!focus)return;
 put('detailLink',focus?(pipe?'返回管道間':'返回風管'):pipe?'放大封堵':'放大閘板');
 if(!focus)return;
 for(let k of ['rates','setPoint','solidTab','inkTab','pairKind','contrast','ignSet'])show(k,false);
 $('units').value=String(sectionIndex(opt));
 put('title',pipe?'塑膠管熔損時，套環內的膨脹材向內封住孔洞':opt.smokeDuct?'排煙口開啟後，風機把煙排到戶外':'冷氣風管的防火閘板達 '+hvacLimit+'°C 自動關閉');
 put('number','貫穿部構造放大');$('zero').title='從頭播（R）';
 put('trackTitle','構造示意');put('speednote','動畫進度，不代表實際受熱時間');
 put('end','100%');put('resetCase','重播構造示意');
 put('teachNote',pipe?'套環固定在受火側，限制膨脹方向，使膨脹材往中心擠壓軟化的塑膠管。管外原有的環形縫隙和管子熔掉後留下的孔洞，要分開看。':'兩側防火閘板都依感溫元件作動。閘板關閉後，比較管外留縫與完整填塞。點火焰可停止或恢復加熱，點閘板可暫停觀察。');
 put('caution',pipe?'以適用於塑膠管的膨脹型防火套環為例。實際選用須核對管材、管徑、牆體及經認可的整組構造。':opt.smokeDuct?'消防排煙示例採 280°C 感溫關閉，實際設定與連動依核准系統。':'冷氣風管示例　正常運轉最高溫假設 '+hvacNormal+'°C，另加 28°C 作動。接管脫落與升溫歷程均為示意。');
}
function sectionFeedback(st){
 const pipe=opt.section==='plastic',t=opt.time;
 $('seek').value=t;put('time',stepStamp(t));
 const states=panes.map(p=>p.G.at(t));
 for(let [i,v]of states.entries()){
  let text=pipe?(v.missing?'未設膨脹型套環':'設有膨脹型套環'):(v.gap?'外圍留縫':'外圍已填塞')+'　·　'+(v.extract?(!v.inlet?'待命':v.blade>=1?'閘板關閉':v.tripped?'閘板關閉中':v.fan?'排煙中':'排煙口開啟中'):v.blade>=1?'已關閉':v.tripped?'關閉中':'開啟');
  put(i?'capB':'capA',(i?'乙圖　':'甲圖　')+text)
 }
 let txt;
 if(pipe){
  const v=states.find(a=>!a.missing)||st;
  txt=v.exposure<3.3?'塑膠管水平穿牆，從左側受熱。':v.foam<.99?'塑膠管逐漸軟化、塌陷。受套環約束的膨脹材往管心擠壓。':'甲圖塑膠管熔損後留下通道，乙圖膨脹材向內封住管孔。';
  if(states.some(a=>!a.hot))txt='已停止加熱的那一側，熔損與膨脹狀態會保留。再點熱源可繼續加熱。'
 }else{
  const shut=states.every(a=>a.blade===1);
  if(st.extract){
   txt=shut?'閘板已關閉，管外留縫仍可漏煙。':st.tripped?'感溫元件達示例設定，牆心閘板關閉中。':st.fan?'排煙口已開，風機將煙排至戶外。':'平時排煙口關閉，偵煙後連動開啟。';
  }else
  if(!shut)txt=states.some(a=>a.tripped)?'感溫元件達到作動溫度，閘板開始關閉。降溫後仍保持關閉。':'冷氣風管平時通風。點火焰可停止加熱，感溫元件降溫後，關閉時間會跟著改變。';
  else txt=(states.some(a=>a.leftDrop>.98)?'接管已脫落，閘板仍固定在牆心。':'兩側閘板已關閉。')+
    (states.some(a=>a.gap)?'管外留縫處仍會漏煙。':'兩處管外縫隙均已封堵，先前通過的煙仍會移動。')
 }
 put('feedback',txt)
}
let detailBack=null;
tap('detailLink',()=>{
 if(opt.section){
  if(detailBack&&detailBack.opt.unit===opt.unit){
   let back=detailBack;detailBack=null;opt=back.opt;cs=back.cs;duo=back.duo;rebuild(true)
  }else switchTopic(opt.unit)
 }else{
  const prev={opt,duo,cs};switchTopic(opt.unit*10);detailBack=prev
 }
});
function modelHelp(){
 dialog('貫穿部與防火填塞','<h3>塑膠管受熱後，孔洞由誰封住</h3><p>管子完好時，管外環形縫隙已做填塞。塑膠管遇熱軟化或熔損時，原來由管身占據的地方也可能變成通道。此圖示範塑膠管水平穿牆。套環的位置與數量須核對該組認可構造。套環限制膨脹方向，膨脹材向內擠壓軟化的管子，封住開孔。非膨脹型填塞材料不具這種膨脹效果。</p><h3>風管有兩條路徑</h3><p>一條在牆與風管之間，另一條在風管裡。《建築技術規則》建築設計施工編第 85 條要求在貫穿部位任一側的風管內設防火閘門或閘板，並就與貫穿部位合成的構造要求一小時以上防火時效。示意圖將關閉的閘板當作阻隔，實際遮煙與漏煙性能另須核對。</p><h3>冷氣風管的感溫關閉</h3><p>依<a target="_blank" rel="noopener" href="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0070117&amp;flno=94">建築設備編第 94 條第 5 至 7 款</a>，防火閘板的作動溫度比正常運轉的最高溫度高 28°C。本例假設最高 '+hvacNormal+'°C，因此感溫元件到 '+hvacLimit+'°C 時釋放閘板，關閉後保持原位。牆心安裝為本示例的固定方式，實際位置與固定方式依核准圖說及認可構造核對。</p><p>剖面以 20°C 起始，開啟熱源時假設元件周圍為 175°C。感溫元件會逐步升溫，熱源停止則逐步冷卻。進度僅表示先後順序，沒有套用產品實測秒數。排煙室進排風管另依《各類場所消防安全設備設置標準》第 189 條檢討。</p><h3>消防排煙風管</h3><p>本例是一般場所機械排煙，依<a target="_blank" rel="noopener" href="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0120029&amp;flno=188">設置標準第 188 條</a>示範偵煙後打開平時關閉的排煙口，風機連動抽排。穿越防火區劃另設防火閘門，並應核對防火時效與認可例外。</p><p>示例採用 280°C 關閉的感溫閘板，並假設此單支路全關時風機停止。此溫度、升溫過程與停機邏輯僅示範一種配置，實際依核准設計及設備規格。主圖對照的是風管外圍填塞。</p><h3>管道間與樓板</h3><p>先看樓板是否連續。防火構造建築物內，屬第 79 條之 2 第 1 項的垂直貫穿樓板管道間，其維修門須具一小時以上防火時效及遮煙性能。若管道間內的防火構造樓板連續，風管或管線與貫穿部位合成的構造符合第 85 條且未形成樓板缺口，四周牆壁及維修門得免適用第 79 條之 2 第 1 項。</p><p><a target="_blank" rel="noopener" href="https://www.nlma.gov.tw/ch/titlelist/interpcomp/16526">營署建管字第 1111144557 號函</a></p><h3>上課時請提醒</h3><p>現場可核對被貫穿構造、孔徑、貫穿物材質與尺寸、填塞組合及固定方式。動畫為機理示意，時間軸百分比只表示進度，不能當成耐火試驗結果。</p><p><a target="_blank" rel="noopener" href="https://www.nlma.gov.tw/uploads/files/57006561ec2ef8b8f9cd860348013312.pdf#page=5">國土署工程規範 2.1.7</a>　<a target="_blank" rel="noopener" href="https://www.pcc.gov.tw/upload/Upload/old/oldupload/upload/article/Electromechanical_device_1_3.pdf#page=23">工程會教材，防火填塞材料</a>　<a target="_blank" rel="noopener" href="https://www.nlma.gov.tw/ch/legislation/regsearch/6175">建築設計施工編第 85 條</a></p>')
}

function paintSection(canvas,p,t,w,h,tex){
 const view=typeof cs!=='undefined'?cs:{scale:1,panX:0,panY:0};
 const st=p.G.at(t),o=p.o,plastic=o.section==='plastic',z=Math.min(w/700,h/466)*view.scale,xo=(w-700*z)/2+w*view.panX,yo=(h-466*z)/2+h*view.panY;
 if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
 let g=canvas.getContext('2d');g.save();g.setTransform(z,0,0,z,xo,yo);g.fillStyle='white';g.fillRect(-xo/z,-yo/z,w/z,h/z);
 const f=p.frame={w,h,label:true,ft:z*22,line:true,sc:z,project:r=>[xo+r[0]*z,yo+r[2]*z,r[1]],directLabels:[]};
 const hit=(a,x,y,u,v)=>f.directLabels.push({a,x:xo+x*z,y:yo+y*z,w:u*z,h:v*z});
 const navy='#172e39',teal='#09685e',hot='#b34317',steel='#4c616a',fine='#718890';
 const text=(s,x,y,size=21,c=navy,align='center',max=248)=>printOn(g,s,x,y,size,c,align,700,max);
 const line=(x,y,X,Y,c=navy,width=1.7)=>trace(g,x,y,X,Y,width,c);
 const rect=(x,y,w,h,c,out=null,b=1.45)=>{g.fillStyle=c;g.fillRect(x,y,w,h);if(out){g.strokeStyle=out;g.lineWidth=b;g.strokeRect(x,y,w,h)}};
 const disk=(x,y,r,c,out=null,b=1.6)=>{if(r<.15)return;dotOn(g,x,y,r,c);if(out){g.strokeStyle=out;g.lineWidth=b;g.stroke()}};
 const grad=(x,y,X,Y,colors)=>{let v=g.createLinearGradient(x,y,X,Y);colors.forEach((c,i)=>v.addColorStop(i/(colors.length-1),c));return v};
 function call(s,x,y,u,v,c=navy,align='left',max=172){
  let end=x+(align==='left'?-9:9),k=end+(align==='left'?-22:22);
  for(let i=0;i<2;i++){
   line(u,v,k,y,i?c:'white',i?1.45:4.8);line(k,y,end,y,i?c:'white',i?1.45:4.8)
  }
  disk(u,v,3.4,c,'white');text(s,x,y,20,c,align,max)
 }
 function concrete(x,y,w,h){
  rect(x,y,w,h,'#e4e9e9',steel,2.1);
  g.save();g.beginPath();g.rect(x+1,y+1,w-2,h-2);g.clip();
  for(let i=0;i<w*h/108;i++){
   let u=x+w*turbulent(i*13.54,513),v=y+h*turbulent(i*3.14,16.73),r=.53+1.86*turbulent(i*7.21,3);
   if(i%3)disk(u,v,r*.46,'#859398');else{
    g.beginPath();g.moveTo(u-r,v+.2);g.lineTo(u+.9,v-r);g.lineTo(u+r,v+r);g.closePath();g.strokeStyle='#a3aeaf';g.lineWidth=.97;g.stroke()
   }
  }g.restore()
 }
 function fogAt(x,y,s,a,i){
  if(roomView!=='smoke'||o.smoke===false||!tex?.naturalWidth||a<=.001)return;g.save();g.translate(x,y);g.rotate(i*4+t*.28);g.globalAlpha=clamp(a,0,1);
  let k=i%12;g.drawImage(tex,(k%4)*224,(k>>2)*224,224,224,-s,-s,s*2,s*2);g.restore()
 }
 function burn(x,y,size,ix){
  if(roomView==='heat')return;
  if(!st.hot)return;
  const heat=clamp(st.exposure*.86,.06,1),r=heat*size*(.87+.14*Math.sin(t*5.3+ix));
  g.save();g.translate(x,y);
  let a=g.createRadialGradient(0,-r*.38,0,0,-r*.38,r*.76);
  a.addColorStop(0,'#ffa22c77');a.addColorStop(1,'#fe662000');g.fillStyle=a;g.fillRect(-r,-1.3*r,2*r,1.57*r);
  g.drawImage(plumeSprite(t,ix),-.49*r,-r,.98*r,r);g.restore()
 }
 function charTexture(x,y,w,h,color,n){
  for(let j=0;j<n;j++){
   let xx=x+turbulent(j*4.3,31.6)*w,yy=y+turbulent(3.89,j*8.95)*h;
   disk(xx,yy,.72+1.7*turbulent(j*4.15,13.9),j%3?color:'#1c252544')
  }
 }
 function circle(x,y,r,cl){g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.closePath();g.fillStyle=cl;g.fill()}
 const steelGrad=(x,y,X,Y)=>grad(x,y,X,Y,['#647881','#bcc7c9','#f3f6f6','#899ba2','#566971']);
 const heater={role:'heater',name:'局部加熱',shut:o.heat};
 // Both penetrations share one datum. Only the exposed pipe can sag.
 const left=282,right=406,thick=right-left,cx=(left+right)/2;
 const top=159,base=305,cy=(top+base)/2,start=85,finish=625;
 function clipped(l,r,up,down,paint){
  g.save();g.beginPath();g.rect(l,up,r-l,down-up);g.clip();paint();g.restore()
 }
 function wall(){
  concrete(left,32,thick,100);concrete(left,332,thick,95)
 }
 function centreline(){
  g.save();
  line(cx,8,cx,450,'#ffffff',4.6);line(cx,8,cx,450,'#1b5777',2.4);
  g.restore();
  text('牆心',cx,67,22,'#164864');text('區劃牆',cx,383,22)
 }
 if(plastic){
  const loss=st.damage,fm=st.foam,gap=st.missing,rad=56,inner=rad-11;
  const collar=left-55,end=start+(left-12-start)*loss,sag=loss*(1-loss)*118;
  const detail={detailPause:true,role:'playback',name:'管口動畫',shut:running};
  // The annulus stays filled in BOTH examples. Smoke can only pass inside.
  wall();
  for(const y of [132,cy+rad]){
   rect(left,y,thick,44,'#36766e',teal);
   for(let x=left+3;x<right-16;x+=11)line(x,y+40,x+15,y+4,'#a4c4ba',1.1)
  }
  // The flame stays upright. As the exposed end melts, the plume approaches
  // the opening from the left. Only the damaged lumen admits the hot stream.
  clipped(10,left,25,439,()=>{
   for(let j=0;j<31;j++){
    const v=(j/31+t*.29)%1;
    fogAt(76+23*(j%6)+65*v*loss+18*Math.sin(j*2.7+t),389-v*283,32+v*35,.34*st.smoke*Math.sin(v*3.14),j)
   }
   for(let j=0;j<6;j++)burn(63+30*j,422,106+35*Math.sin(j*.74)+31*loss,j)
  });
  if(st.flow>.001)clipped(80,left,cy-inner,cy+inner,()=>{
   for(let j=0;j<18;j++){
    const v=(j/18+t*.69)%1;
    fogAt(120+v*164,cy+Math.sin(j*2)*11,41,.61*st.flow*v,j)
   }
  });
  rect(left,cy-inner,finish-left,2*inner,'#f1f5f6');
  for(const sign of [-1,1]){
   const y=cy+sign*rad;
   const skin=steelGrad(0,y,0,y-sign*11);
   rect(left,sign<0?y:y-11,finish-left,11,skin,navy,1.5);
   const tip=cy+sag+sign*(rad-22*loss*(1-loss));
   const pinch=cy+sign*rad*(1-fm);
   const neck=Math.max(end,left-34),dist=neck-end;
   g.beginPath();g.moveTo(left,y);
   g.bezierCurveTo(left-6,y,neck+6,pinch,neck,pinch);
   g.bezierCurveTo(neck-.36*dist,pinch,end+.36*dist,tip,end,tip);
   g.lineTo(end+5*loss,tip-sign*11*(1-.61*loss));
   g.bezierCurveTo(end+dist*.4,tip-sign*11,neck-dist*.33,pinch-sign*11*(1-fm),neck,pinch-sign*11*(1-fm));
   g.lineTo(left,y-sign*11);g.closePath();
   g.fillStyle=loss>.06?'#8298a1':skin;g.fill();g.strokeStyle=steel;g.lineWidth=1.6;g.stroke();
   if(loss>.06)line(end,tip,end+5*loss,tip-sign*11*(1-.61*loss),'#78432a',3)
  }
  if(st.internal>.0001){
   clipped(left-12,finish,cy-inner+1,cy+inner-1,()=>{
    for(let j=0;j<48;j++){
     const v=(j/48+t/2.2)%1,age=v*2.2;
     if(t<age)continue;
     fogAt(left-12+(finish-left+12)*v,cy-7+14*Math.sin(j*3.2+t),41,.78*p.G.at(t-age).internal,j)
    }
   });
   clipped(finish,700,36,cy+inner,()=>{
    for(let j=0;j<19;j++){
     const v=(j/19+t*.77)%1,age=2.2+v*1.3;
     if(t<age)continue;
     fogAt(finish+44*v,cy-8-125*v*v,36+12*v,.55*p.G.at(t-age).internal*(1-v),j)
    }
   })
  }
  if(!gap){
   for(let sign of [-1,1]){
    const y=cy+sign*81,bolt=y+sign*22,lo=cy+sign*rad;
    rect(left-7,sign<0?y-32:y-2,7,34,steelGrad(left-7,0,left,0),navy);
    rect(left-9,bolt-3,36,6,'#586a71');rect(left-13,bolt-6,6,12,'#728288',steel);
    rect(collar,y-5,49,10,steelGrad(0,y-5,0,y+5),navy);
    rect(collar-4,sign<0?y-5:y-23,7,28,'#82959a',navy);
    rect(collar+3,sign<0?y+5:lo,45,20,grad(0,y,0,lo,['#993319','#e48043','#88351c']),'#753921');
    if(fm>.001){
     const h=fm*rad,y0=sign<0?lo:lo-h;
     rect(collar+3,y0,45,h,'#4c3830');
     charTexture(collar+4,y0,43,h,'#b3836388',100*fm)
    }
   }
   if(fm>.985)rect(collar+3,cy-2,45,4,'#48362f')
  }
  centreline();
  sectionObservation(g,p,st,t,cx,cy,true);
  const u=494,v=382,r=61,hole=1-fm;
  // This inset is a view along the horizontal pipe at the collar.
  disk(u,v,r+5,'#e3e9e8');disk(u,v,r+2,'white');
  circle(u,v,r,steelGrad(u-r,v,u+r,v));circle(u,v,r-5,gap?'#c4d3d8':'#be562b');
  circle(u,v,46,gap?'#f9fbfa':'#46352d');
  if(!gap&&fm>0)for(let j=0;j<161;j++){
   const a=j*2.4,d=44*Math.sqrt(turbulent(j*7.67,5.35));if(d<46*hole)continue;
   disk(u+Math.sin(a)*d,v+Math.cos(a)*d,.7+(j%4)*.45,j%2?'#815944':'#302824')
  }
  if(hole>.001){
   circle(u,v,46*hole,'#fafbfa');
   if(loss<.985){
    g.save();g.translate(u,v);g.scale(1,1-.19*loss);circle(0,0,46*hole,steelGrad(-45,0,45,0));circle(0,0,(46-9*(1-loss))*hole,'#f9fbfb');g.restore()
   }
  }
  if(st.internal>.001){g.save();g.beginPath();g.arc(u,v,45*hole,0,Math.PI*2);g.clip();
   for(let j=0;j<18;j++)fogAt(u+27*Math.sin(j*11.7),v+27*Math.cos(j*4.38+t*.5),33,st.internal*.9,j);g.restore()}
  const status=fm>.99?'管孔已封堵':loss>.965?'留下開孔':fm>.006?'向內膨脹':loss>.02?'管壁軟化':'管身完整';
  text(status,626,402,22,fm>.99?teal:loss>.02?hot:navy,'center',134);
  if(o.labels){
   call(gap?(loss>.83?'熔損處':'塑膠管'):'膨脹材',148,69,gap?end+8:collar+22,gap?cy+sag-rad+22*loss+4:cy-rad-10,gap&&loss<.83?navy:hot,'right',120);
   call('管外填塞',535,92,right-27,153,teal,'left',120);
   text('管口斷面',626,364,20,steel);
   text(st.hot?'加熱中':'加熱停止',134,447,20,st.hot?hot:steel)
  }
  hit(heater,125,392,192,132);
  hit(detail,u,v,135,138);hit(detail,625,385,124,78);
  hit(detail,(left+finish)/2,cy,finish-left,2*rad);
  hit(detail,(collar+left)/2,cy,58,174);
  if(end<collar-5)hit(detail,(end+collar)/2,cy+sag*.5,collar-end,2*rad)
 }else{
  const boreT=top+8,boreB=base-8,inlet=left-12,outlet=right+12;
  const slot=(boreB-boreT)/3,axis=i=>boreT+slot*(i+.5);
  const gapH=27,gapYs=[top-gapH,base],{leftDrop,rightDrop}=st;
  wall();
  for(let y of gapYs){
   rect(left,y,thick,gapH,st.gap?'#fff':'#36766e',st.gap?'#b9653e':teal,1.2);
   if(!st.gap)for(let i=left+2;i<right-12;i+=10)line(i,y+24,i+12,y+3,'#a4c4ba',1)
  }
  // Only the free ducts translate and rotate. The central sleeve never moves.
  function shell(a,b,fixed){
   rect(a,top,b-a,base-top,fixed?'#e5edef':'#f1f5f6');
   for(let y of [top,boreB])rect(a,y,b-a,8,steelGrad(0,y,0,y+9),fixed?navy:steel,fixed?1.8:1.3);
   for(let y of [boreT+4,boreB-4])line(a,y,b,y,fixed?steel:'#b6c2c6',1)
  }
  function freeDuct(side,drop){
   const at=side<0?inlet:outlet;
   const a=at+side*drop*49,b=cy+drop*116,angle=-side*drop*.31;
   g.save();g.translate(a,b);g.rotate(angle);g.translate(-at,-cy);
   shell(side<0?start:at,side<0?at:finish,false);
   for(let y of [top,boreB]){
    const x=side<0?at-8:at;
    rect(x,y-2,8,12,drop>.05?'#755343':steel,navy);
    if(drop>.1)charTexture(x-3,y-1,13,10,'#5c4034',13)
   }
   g.restore();
   return {
    joint:[a+(cy-top-4)*Math.sin(angle),b-(cy-top-4)*Math.cos(angle)],
    outer:[a+((side<0?start:finish)-at)*Math.cos(angle)+(cy-top-4)*Math.sin(angle),
           b+((side<0?start:finish)-at)*Math.sin(angle)-(cy-top-4)*Math.cos(angle)],
    lip:[a+side*113*Math.cos(angle)-(cy-top-4)*Math.sin(angle),
         b+side*113*Math.sin(angle)+(cy-top-4)*Math.cos(angle)]
   }
  }
  const leftEnd=freeDuct(-1,leftDrop),rightEnd=freeDuct(1,rightDrop);
  shell(inlet,outlet,true);
  // Retaining angles and fasteners connect both ends of the sleeve to
  // the wall independently of the removable ducts.
  for(let side of [-1,1]){
   const x=side<0?left:right;
   for(let d of [-1,1]){
    const y=d<0?top:base;
    const anchor=y+d*40;
    rect(x+(side<0?-6:0),Math.min(y,y+d*48),6,48,'#85979d',navy,1.15);
    rect(x+(side<0?-12:0),d<0?y:y-8,12,8,'#82959a',navy,1.2);
    line(x+side*8,anchor,x-side*19,anchor,navy,3);
    rect(x+(side<0?-10:6),anchor-4,4,8,steel,navy,1)
   }
  }
  // The upstream smoke front stops exactly at the centre plane. Downstream
  // parcels retain the aperture at the time they crossed it.
  g.save();g.beginPath();
  g.rect(inlet,boreT,cx-inlet,boreB-boreT);
  g.rect(start-leftDrop*65,boreT-leftDrop*70,inlet-start+leftDrop*65,boreB-boreT+leftDrop*120);
  g.clip();
  {
   for(let j=0;j<45;j++){
    const u=(j/45+t*.31)%1,x=start+u*(cx-start);
    const drift=leftDrop*clamp((inlet-x)/135,0,1);
    fogAt(x,210+23*Math.cos(j*1.163)+32*drift,45+11*drift,.68*st.smoke*(st.extract?st.inlet:1)*(1-.53*drift),j)
   }
  }
  g.restore();
  clipped(cx,finish,boreT,boreB,()=>{
   for(let j=0;j<46;j++){
    const u=(j/46+t/2.54)%1,age=u*2.54,x=cx+(finish-cx)*u;
    if(t<age)continue;
    const q=p.G.at(t-age).flow;
    const faded=1-rightDrop*clamp((x-outlet)/72,0,1);
    fogAt(x,209+18*Math.sin(7.7*j+t),35,.56*q*faded,j)
   }
  });
  if(rightDrop>0)clipped(outlet,finish,0,boreB,()=>{
   for(let j=0;j<29;j++){
    const u=(j/29+t/1.73)%1,age=(outlet-cx)/(finish-cx)*2.54+u*1.73;
    if(t<age)continue;
    fogAt(outlet+155*u,204-124*u*u,27+28*u,.58*p.G.at(t-age).flow*rightDrop*(1-.6*u),j)
   }
  });
  for(let i=0;i<2;i++){
   const y=gapYs[i]+gapH*.5;
   // A sealed joint must not paint smoke over its fill. Previously
   // released smoke on the far side can continue to disperse.
   if(st.gap)clipped(left,right,y-gapH/2,y+gapH/2,()=>{
    for(let j=0;j<21;j++){
     const u=(j/21+t/.8)%1;
     fogAt(left+thick*u,y,14,.83*st.leak,j)
    }
   });
   clipped(right,finish,0,450,()=>{
    for(let j=0;j<22;j++){
     const u=(j/22+t/1.35)%1,age=u*1.35;
     if(t<age)continue;
     const x=right+u*171;
     fogAt(x,y-(x-right)*(i?.046:.57),15+u*31,.78*p.G.at(t-age).leak,j)
    }
   });
   if(st.gap)clipped(181,left,0,420,()=>{
    for(let j=0;j<11;j++){
     const u=(j/11+t/.62)%1;
     fogAt(189+93*u,y+(i?34:17)*(1-u),16,.63*st.leak,j)
    }
   })
  }
  for(let j=0;j<6;j++)burn(63+j*30,422,98+35*Math.sin(j),j);
  for(let j=0;j<22;j++){
   let u=(j/22+t*.47)%1;
   fogAt(83+j%7*20,351-210*u,33+u*23,st.smoke*.31,j)
  }
  if(leftDrop>0){
   g.save();g.globalAlpha=leftDrop*.84;
   line(...leftEnd.outer,...leftEnd.joint,navy,8);
   line(...leftEnd.outer,...leftEnd.joint,'#849297',5);
   g.restore()
  }
  sectionObservation(g,p,st,t,cx,cy,false);
  // The solid wall centreline passes through all three bearing axes.
  centreline();
  for(let j=0;j<3;j++){
   const y=axis(j);g.save();g.translate(cx,y);g.rotate(-Math.PI*.5*st.blade);
   rect(-slot/2,-4,slot,8,steelGrad(-slot/2,0,slot/2,0),navy,1.6);g.restore();
   disk(cx,y,4,navy,'#fcfcfc')
  }
  for(let yy of [top-1,boreB-1])rect(cx-13,yy,26,10,'#62767a',navy);
  text('牆心',cx,67,22,'#164864');text('區劃牆',cx,383,22);
  if(st.extract){
   // Inlet at the room, damper at the wall and fan at the exterior.
   const spin=st.fan?t*5.2:0;
   g.save();g.translate(start,cy);
   for(let i=-1;i<=1;i++){
    g.save();g.translate(0,i*39);g.rotate(st.inlet*Math.PI/2);
    rect(-3,-19,6,38,st.inlet>.9?teal:steel,navy);g.restore()
   }
   g.restore();
   if(st.fan)for(let j=0;j<5;j++){
     const u=(j/5+t*.25)%1,x=start+27+u*(finish-start-82),y=cy+26;
     if(Math.abs(x-cx)<39)continue;
     line(x-14,y,x+10,y,'white',7);line(x-14,y,x+10,y,teal,4);
     line(x+1,y-7,x+10,y,teal,4);line(x+1,y+7,x+10,y,teal,4)
   }
   disk(finish,cy,39,'#f5fafa',navy,3);
   g.save();g.translate(finish,cy);g.rotate(spin);
   for(let j=0;j<5;j++){
    g.rotate(Math.PI*.4);g.fillStyle=st.fan?teal:'#9aadb4';g.beginPath();
    g.moveTo(0,-4);g.bezierCurveTo(15,-8,19,-30,2,-31);
    g.bezierCurveTo(-14,-31,1,-21,0,-4);g.fill()
   }
   g.restore();disk(finish,cy,6,navy);
   if(st.fan)for(let j=0;j<12;j++){
    const u=(j/12+t*.47)%1;
    if(p.G.at(t-2.54-u).flow>.01)fogAt(finish+40+u*46,cy-64*u*u,13+17*u,.35,j)
   }
   text(st.inlet>.98?'排煙口已開':st.inlet>0?'排煙口開啟中':'排煙口關閉',114,cy,19,st.inlet>.98?teal:navy,'center',120);
   text(st.fan?'排至戶外 →':st.tripped?'風機停止':'風機待命',610,328,20,st.fan?teal:steel,'center',160)
  }
  const gate={detailPause:true,role:'playback',name:st.extract?'排煙風管防火閘板':'冷氣風管防火閘板',shut:running};
  const seal={bits:2,role:'slab',name:'風管周邊',shut:!!(o.mask&2)};
  if(o.labels){
   call('防火閘板',154,44,cx,axis(0),navy,'right',132);
   text((st.extract?'示例關閉 ':'關閉溫度 ')+st.limit+'°C',97,79,22,navy,'center',187);
   text('感溫元件 '+Math.floor(st.sensor)+'°C',97,112,21,st.tripped?hot:teal,'center',183);
   call(st.gap?'管外留縫':'管外填塞',548,89,right-27,top-gapH/2,st.gap?hot:teal,'left',127);
   if(leftDrop>.6)call('接管脫落',141,198,...leftEnd.joint,hot,'right',110);
   if(rightDrop>.6)call('接管脫落',561,426,...rightEnd.joint,hot,'left',110);
   else call(st.extract?'排煙風管':'冷氣風管',555,408,...rightEnd.lip,navy,'left',113);
   text(st.blade>=1?'閘板已閉合':st.tripped?'閘板作動中':st.extract?'閘板開啟':'管內連通',st.extract?490:525,st.extract?197:234,22,st.blade>.99||st.extract?teal:hot);
   text(st.hot?'加熱中':'加熱停止',134,447,20,st.hot?hot:steel);
   hit(gate,100,79,179,106);hit(gate,525,234,144,38);
   hit(seal,588,89,103,38)
  }
  hit(gate,cx,cy,slot+20,boreB-boreT);
  for(let y of gapYs)hit(seal,cx,y+gapH*.5,thick,gapH);
  hit(heater,125,392,192,132)
 }
 g.restore();return st
}

let onlyPenetrations=false;
function penTabs(){}

// Optional narrated stops. The free model and the guided examples have
// exactly the same opening records, transport solver and playback clock.
let walkthrough=null;
const lessons=[
 ['doors','開門、關門與排煙',0,[[0,'從固定火源開始'],[17,'煙層接近門楣'],[35,'第一道門開啟'],[52,'第一道門關閉'],[60,'啟動進排風'],[72,'觀察關門後的排煙']]],
 ['pair','同一門況，兩種排煙設定',0,[[15,'兩圖門況相同'],[35,'同步開第一道門'],[55,'第二道門開啟'],[79,'比較梯間煙流'],[90,'關門後的餘煙']]],
 ['riser','管道間的三段煙路',7,[[15,'下層牆孔已連通'],[45,'樓板孔連通'],[114,'上層維修門開啟'],[148,'維修門關閉'],[159,'觀察上層餘煙']]],
 ['ring','塑膠管熔損與膨脹封堵',70,[[0,'管外已填塞'],[3,'管身仍完整'],[7,'管材軟化，膨脹材向內擠壓'],[14,'對照兩個管孔']]],
 ['duct','冷氣風管的感溫閘板',60,[[0,'先看關閉溫度與感溫元件'],[3,'兩側閘板尚未達溫'],[6,'兩側防火閘板都已關閉'],[14,'接管脫落，從管外留縫處觀察漏煙']]],
 ['tower','16 層的梯間與走廊',-1,[[0,'實作教室起火'],[55,'觀察起火層的煙層下降'],[78,'觀察樓梯內的煙前緣'],[86,'先看頂層梯間'],[97,'再看頂層走廊']]]
];
function lessonMenu(){
 const rows=lessons.filter(a=>a[2]!==-1&&(!onlyPenetrations||[7,70,60].includes(a[2])));
 html('demoPlan','<option value="">選擇分段示範…</option>'+rows.map(a=>'<option value="'+a[0]+'">'+a[1]+'</option>').join(''));
}
function lessonContext(){return walkthrough&&opt===walkthrough.owner?walkthrough:null}
function demoText(){
 const a=lessonContext();
 if(!a)return;
 const rows=a.stops,t=opt.time;let j=rows.findLastIndex?rows.findLastIndex(s=>s[0]<=t+.00001):rows.filter(s=>s[0]<=t+.00001).length-1;
 const caption=j<0?'準備示範':(j+1)+' / '+rows.length+'　'+rows[j][1];
 if(!hoveredGate&&!picking&&$('gateInfo').textContent!==caption)gateLabel(caption,true);
 const label=running?'暫停':j===rows.length-1?'繼續播放':'下一段';
 if($('play').textContent!==label)put('play',label)
}
function demoUI(){
 if(walkthrough&&walkthrough.owner!==opt)walkthrough=null;
 show('leaveDemo',!!lessonContext());
 if(!$('demoPlan').innerHTML)lessonMenu()
}
function stopDemo(){
 if(!walkthrough)return;
 walkthrough=null;$('gateBar').setAttribute('data-guided','no');show('leaveDemo',false);put('play',running?'暫停':'播放')
}
function pauseBefore(oldTime,target){
 let a=lessonContext();if(!a)return target;
 const hit=a.stops.find(r=>r[0]>oldTime+1e-8&&r[0]<=target+1e-8);
 if(!hit)return target;
 play(false);return hit[0]
}
function startDemo(key){
 const row=lessons.find(a=>a[0]===key);
 if(!row||onlyPenetrations&&![7,70,60].includes(row[2]))return;
 const i=row[2],stops=row[3],back=lessonContext()?.back||{opt,cs,duo,preferredLine,detailBack,stack:gateStack.slice()};
 play(false);picking=false;panel(false);detailBack=null;cs=emptyCamera();
 opt=i===-1?initial(0):i>14?sectionLesson(i):newTheme(i);
 duo=['pair','ring','duct','lining'].includes(key);
 if(i===-1){opt.cam='main';opt.rate=4;opt.smokeLimit=80}
 opt.line=true;opt.time=stops[0][0];opt.labels=true;
 if(i===0||i===7){
  opt.rate=i===7?4:2;
  const log=(time,mask,floor,label)=>[time,portalCode({...opt,mask,pipeFloor:floor}),label];
  if(i===7)opt.steps=[log(0,1,false,'穿牆處留縫'),log(45,1,true,'樓板孔連通'),log(114,3,true,'維修門開啟'),log(148,1,true,'維修門關閉')];
  else{
   opt.steps=[log(0,0,true,'兩道門關閉'),log(35,1,true,'第一道門開啟')];
   if(key==='doors'){
    opt.steps.push(log(52,0,true,'第一道門關閉'));opt.ventBase='off';opt.ventLog=[[60,true]]
   }else{
    opt.steps.push(log(55,3,true,'第二道門開啟'),log(79,0,true,'兩道門關閉'));
    opt.ventBase='auto';opt.fanCompare=true;opt.refFan={ventBase:'off',ventLog:[]}
   }
  }
  useCode(opt,opt.steps[0][1])
 }
 walkthrough={owner:opt,stops,back};rebuild(true);demoText()
}
on('demoPlan',e=>{const key=e.target.value;e.target.value='';e.target.blur();startDemo(key)});
tap('leaveDemo',()=>{
 const back=lessonContext()?.back;if(!back)return;
 stopDemo();play(false);opt=back.opt;cs=back.cs;duo=back.duo;preferredLine=back.preferredLine;detailBack=back.detailBack;picking=false;
 rebuild(true);gateStack=back.stack;$('gateUndo').disabled=!gateStack.length
});

function dialog(title,content){play(false);put('dialogTitle',title);html('dialogBody',content);if(!$('modal').open)$('modal').showModal();$('modal').scrollTop=0}
tap('close',()=>$('modal').close());
function refs(){return '<h3>核對資料</h3>'+refsList.map(([t,u])=>'<p><a target="_blank" rel="noopener noreferrer" href="'+u+'">'+t+'</a></p>').join('')}
const notes='<p>以 16 層、每層 3.6 公尺的假想剖面比較開口。低樓層常見的普通樓梯與安全梯刻意並列，不能用來判斷真實高樓的樓梯配置合規。圖面把居室和梯門排在同一直線上，僅保留中央井道前的連通走廊，所有平開門採同一示意方向。請勿據此判定實際設計的開門方向。</p>';
function laws(){if(opt.section){modelHelp();return}let key=inStudio()?chapters[opt.unit][8]:opt.cam==='demo'?'details':isBoat()?boats[ix()][5]:opt.cam==='balcony'||opt.src==='outdoor'?'outdoor':cases[ix()][8];
 dialog('防火區劃原理與條文',notes+'<p>本模擬器以面積區劃、層間區劃與豎道區劃示範分隔效果。以下是建築設計施工編教學摘要，個案仍須核對核准圖說、適用版本與例外。</p>'+[key,...Object.keys(texts).filter(k=>k!==key)].map(k=>'<details '+(k===key?'open':'')+'><summary>'+texts[k][0]+'</summary><p><b>'+texts[k][1]+'</b></p>'+texts[k].slice(2).map(t=>'<p>'+t+'</p>').join('')+'</details>').join('')+refs())}
tap('law',laws);tap('sectionLaw',laws);
const method='<h3>秒數的讀法</h3><p>基隆市消防局防火宣導所舉的水平擴散約每秒 0.5 至 1 公尺，受熱煙氣垂直上升約每秒 3 至 5 公尺。本教材選用水平 0.8、垂直 3.6 公尺／秒，方便示範。兩者均可調整。這些是示意速度，個案並無固定值。</p><p>每 0.1 秒計算各區存留的熱煙和通道內移動的煙。起火室的煙先沿天花板擴散，煙層降到門楣後才會從開啟的門流出。門關上時，示範假設該門完全阻煙。仍在燃燒的房間繼續蓄煙，已穿過門的煙繼續上升，可在梯間頂部累積。</p><p>高度從一樓地面起算，標示煙前緣曾到達的最高位置。畫面剖除部分牆體，煙霧深淺是視覺示意。開口可逐層切換，操作記在當下秒數。16 層模型只在第一起火層示範機械排煙。</p><p>模型在供氧充足的假設下計算煙氣、顯熱與碳煙。沒有求解壓力場、外風、門縫漏煙、門扇受熱失效、灑水或毒性。示範結果不能用來判斷實際避難時間、設計或簽證。</p>';
function showGuide(){if(inStudio()){explain();return}
 dialog('教學與操作', '<h3>從水密艙到校舍</h3><p>先選船舶分艙，切換「乾艙與拆層」和「三種區劃一起看」。用相同破口比較進水前水密門的開關狀態。每次從乾艙重新計算，藍色顯示可進水的範圍。船上水往下流，校舍的熱煙常沿豎道向上。</p><p>接回芝加哥天使聖母學校的後方樓梯。一樓走廊有防火門保護，二樓梯口敞開，煙流向二樓走廊。切回建築煙流，使用「指定樓層開口」比較各層走廊，再用一般梯情境，再與室內安全梯、特別安全梯比較。</p><h3>點圖切換</h3><p>點元件或它的標字切換，再點一次切回。點一扇門只改一層，點梯段可切換整座梯間的開口。點樓層號放大，按「回到全棟」復位。船舶的進水處、水密門、甲板開口也能分別點選。</p><h3>現場演示</h3><p>選情境後會停在關鍵畫面。按「從頭播」或「重播操作」從第 0 秒開始，會依時間重現已記錄的開關動作。「播放」從目前秒數接續。拖動時間軸可倒回。播放倍率調整觀看速度，煙流設定則改變示範到達時間。</p><p>拖曳預設平移。切到「旋轉」或按住中鍵拖曳，模型會繞視野中央轉動。滾輪以指標為中心縮放，雙指可同時平移縮放。按「正視」回正角度，按「復位」或連按兩下空白處還原。拖動後標示會暫時隱藏。全棟顯示垂直高度，近景只顯示目前切片。切到「開口構造特寫」可只講門窗及管線。</p><p>分隔對照可在兩圖分別切換。排煙對照會同步門況，風機可以分別啟停。移除缺口並不能熄滅火源，若直接在豎道內起火，煙仍能沿豎道上升。</p><p>「備課與匯出」可儲存教學情境、下載目前圖像、匯出 GLB 幾何檔。模型離線可用，只有連至下方原始資料時需要網路。</p><h3>快捷鍵</h3><p>空白鍵播放或暫停，R 從頭播，方向鍵或簡報筆前後換情境，方括號前後一秒。P 投影，C 對照，L 標示，B 切換船舶與建築，Home 復位。</p>'+notes+method+refs())
}
tap('guide',showGuide);
function jumpTag(t){return t==null?'未連通':'<button data-t="'+t+'">'+sl(t)+' 秒</button>'}
function timings(){
 let G=panes[0].G,arr=G.arrivals;
 const spread=G.flow?.roomHeat?.spread||[];
 const brief=spread.length?'<h3>延燒示意</h3>'+spread.map(s=>'<p>'+jumpTag(s.t)+'　'+s.spread+' → '+(s.f+1)+'F '+rnames[s.s]+'</p>').join('')+'<h3>煙前緣</h3>':'';
 dialog('逐層煙前緣到達時間',brief+'<p>點選秒數跳到該時刻。時間從起火算起。豎向通道包含樓梯、管道間及外牆路徑。走廊和房間分別記錄最早到達的節點。</p><p><b>'+rnames[opt.src]+' '+(opt.f+1)+'F 起火　水平 '+roundAt(opt.vh,2)+' m/s　垂直 '+roundAt(opt.vv,1)+' m/s</b></p><table><thead><tr><th>樓層</th><th>首條豎向通道</th><th>通道</th><th>走廊</th><th>房間</th></tr></thead><tbody>'+arr.slice().reverse().map(q=>'<tr><td>'+(q.floor+1)+'F</td><td>'+nameOf(q.vert)+'</td><td>'+jumpTag(q.vert?.t)+'</td><td>'+jumpTag(q.hall?.t)+'</td><td>'+jumpTag(q.rooms?.t)+'</td></tr>').join('')+'</tbody></table><p>空間的測點是示意節點。未連通不等於安全，煙抵達也不代表已達危險濃度。</p>'+method);
 for(let b of document.querySelectorAll('[data-t]'))b.onclick=()=>{$('modal').close();if(!['main','elev','shaft'].includes(opt.cam))camChange('main');atTime(Math.ceil((+b.dataset.t)*10)/10)}
}
tap('listTimes',timings);
function download(blob,name){let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},3000)}
function snapshot(){
 let can=document.createElement('canvas');can.width=3200;can.height=1800;let g=can.getContext('2d');
 g.fillStyle='white';g.fillRect(0,0,3200,1800);
 printOn(g,$('number').textContent,112,83,44,col.hot,'left',720,2120);
 printOn(g,$('title').textContent,110,196,78,col.ink,'left',730,3000);
 for(let i=0;i<panes.length;i++){
 let c=document.createElement('canvas'),w=duo?1510:2960,h=duo?1220:1320;
 paintPane(i,c,false,[w,h]);
 let x=duo?69+1550*i:120;
 if(duo)printOn(g,$(i?'capB':'capA').textContent,x+w/2,300,53,i?col.sea:col.hot);
 g.drawImage(c,x,duo?370:260)}
 let line=opt.section?stepStamp(opt.time)+'　｜　'+$('feedback').textContent:isBoat()||displayOnly()?$('feedback').textContent:'起火後 '+sl(opt.time)+' 秒　｜　'+$('speednote').textContent+'　｜　'+$('feedback').textContent;
 printOn(g,line,1610,1643,49,col.sea,'center',700,2970);
 printOn(g,$('caution').textContent,112,1736,33,col.line,'left',520,2960);
 can.toBlob(x=>download(x,(isBoat()?'船舶分艙':'建築煙流')+'_'+(inStudio()?chapters[opt.unit][1]:isBoat()?boats[ix()][0]:cases[ix()][0])+'.png'));request()
}
function config(){
 dialog('備課與匯出','<h3>目前的教學情境</h3><p>將起火點、時間、開口狀態、速度、濃煙引燃門檻、第二火源和視角存成一份設定。下次在本教材讀入，就能回到這個畫面。</p><div class="flow"><button class="major" id="outJSON">儲存情境</button><button id="inJSON">讀入情境</button></div><h3>簡報素材</h3><div class="flow"><button id="outPNG">儲存目前畫面 PNG</button><button id="outGLB">匯出 3D 模型 GLB</button></div><p>PNG 含標題、秒數、圖解及正安浮水印。GLB 匯出目前左側剖面的幾何物件，包括門扇與設備。煙流、文字與互動功能請使用 HTML。</p><p id="ioNote" role="status"></p>');
 if(opt.section)show('outGLB',false);
 tap('outJSON',()=>download(new Blob([JSON.stringify({version:4,model:opt,duo,cs},null,1)],{type:'application/json'}),'防火區劃_'+(inStudio()?chapters[opt.unit][1]:isBoat()?boats[ix()][0]:cases[ix()][0])+'.json'));
 tap('inJSON',()=>$('reader').click());tap('outPNG',()=>{$('modal').close();snapshot()});
 tap('outGLB',()=>{put('ioNote','正在整理立體檔…');setTimeout(()=>{
 try{let p=panes[0],name=inStudio()?chapters[opt.unit][1]:isBoat()?'船舶分艙':'教學樓剖面',bytes=buildGLB(p.m.sectionOnly?create({...p.o}):p.m,null,{...p.o,title:name,floors:isBoat()?['船體','艙室','上層建築']:['基座','各樓層','屋頂及設備'],refs:refsList.map(v=>v[1])});download(new Blob([bytes],{type:'model/gltf-binary'}),name+'.glb');put('ioNote','已產生立體模型。')}catch(e){put('ioNote','無法匯出，請切到單層視角後重試。')}},40)})
}
function validated(c){
 let s=c.model;let expect=(ok)=>{if(!ok)throw new Error('invalid')},int=(k,max)=>Number.isInteger(k)&&k>=0&&k<=max;
 // Retain older files without shifting the remaining door and duct masks.
 if(c.version===1){
  expect(int(s.lesson,17)&&int(s.topic,5));
  if(s.variant==='ship'&&s.topic===4||s.variant==='school'&&[11,12].includes(s.lesson))throw Error('retired');
  s={...s,topic:s.topic===5?4:s.topic,lesson:s.lesson>=13?s.lesson-2:s.lesson};
 }
 if(s.variant==='school'&&s.cam!=='studio'){
  // Old saves had two independent shaft doors. A single open landing
  // on either shaft maps to that landing of the shared service riser.
  const normalize=p=>{
   const out={...p},scope=p.scope||s.scope||'all';
   if(out.src==='lift')out.src='pipe';
   if(out.secondary?.src==='lift')out.secondary={...out.secondary,src:'pipe'};
   if(out.defects?.lift||out.gateRows?.lift!=null){
    const o={...out,scope,f:s.f,targetFloor:s.targetFloor,defects:{...out.defects}};
    for(const k of ['pipe','lift'])if(o.gateRows?.[k]!=null)expect(int(o.gateRows[k],65535));
    setFloorMask(o,'pipe',floorMask(o,'pipe')|floorMask(o,'lift'));
    delete o.defects.lift;if(o.gateRows)delete o.gateRows.lift;
    out.defects=o.defects;out.gateRows=o.gateRows
   }
   if(s.cam!=='demo'){
    for(const prop of ['defects','gateRows'])if(out[prop]){
     out[prop]={...out[prop]};delete out[prop].slab;delete out[prop].duct
    }
   }
   if(!out.steps||!Array.isArray(out.steps)||out.steps.length>4096)return out;
   const steps=[];let last=-1;
   for(const e of out.steps){
    expect(Array.isArray(e)&&e.length===3&&Array.isArray(e[1])&&Number.isFinite(e[0])&&e[0]>last&&e[0]>=0&&e[0]<=10000&&e[1].every(v=>int(v,65535)));
    last=e[0];
    const gates=e[1].slice();
    if(c.version===1&&gates.length===18)gates.splice(14,1);
    if(c.version<3&&gates.length===17){gates[11]|=gates[10];gates.splice(10,1)}
    if(c.version<3&&gates.length===16)gates.push(0);
    if(c.version<4&&gates.length===17)gates.push(0,0,0,0);
    expect(gates.length===gateKeys.length);
    if(s.cam!=='demo')for(const k of ['slab','duct'])gates[gateKeys.indexOf(k)]=0;
    if(steps.length&&codesEqual(steps.at(-1)[1],gates))continue;
    steps.push([e[0],gates,String(e[2]).replace(/電梯口|昇降機道|電梯井/g,'管道間維修門')])
   }
   return {...out,steps}
  };
  s=normalize(s);
  if(s.alt)s.alt=normalize(s.alt)
 }
 expect((c.version===1||c.version===2||c.version===3||c.version===4)&&['school','ship'].includes(s.variant)&&int(s.topic,boats.length-1)&&int(s.lesson,cases.length-1)&&int(s.bits,15)&&int(s.f,15)&&sources.includes(s.src));
 if(s.cam==='studio'){
 if(s.unit===1)throw Error('retired');
 expect(!s.real&&unitSeries.includes(sectionIndex(s))&&int(s.unit,14)&&int(s.point,2)&&int(s.mask,numPaths(s.unit))&&(!s.real||isTrial(s.unit))&&['a','b','c','d'].includes(s.proof));
 let fresh=newTheme(s.unit,!s.real);if(!s.real&&((s.unit===7&&s.section==='plastic')||(s.unit===6&&s.section==='air')))fresh.section=s.section;fresh.smokeDuct=fresh.section==='air'&&s.smokeDuct===true;fresh.mask=s.mask;fresh.labels=!!s.labels;fresh.line=!!fresh.section||!!s.line;fresh.heat=s.heat!==false;fresh.hrr=['std','low','fast','medium','ultra'].includes(s.hrr)?s.hrr:'std';fresh.smoke=s.smoke!==false;fresh.proof=s.proof;fresh.point=s.point;fresh.chair=!!s.chair;
 if(s.unit===14){
  fresh.proof='a';fresh.chair=false
 }
 for(let [k,l,h] of [['time',0,10000],['rate',.1,48],['vh',.1,2],['vv',.1,6]]){
 expect(Number.isFinite(s[k])&&s[k]>=l&&s[k]<=h);fresh[k]=s[k]}
 if(!fresh.real&&s.exact){let z=plan(fresh).zones[s.exact.z];expect(z&&Number.isInteger(s.exact.z)&&s.exact.p.length===3&&s.exact.p.every(Number.isFinite)&&s.exact.p[0]>=z.l&&s.exact.p[0]<=z.r&&Math.abs(s.exact.p[1]-(z.cy||0))<=z.d&&s.exact.p[2]===z.z);fresh.exact={z:z.id,p:[...s.exact.p]}}
 let a=c.cs||emptyCamera(),b=emptyCamera();if([a.scale,a.panX,a.panY].every(Number.isFinite)){b.scale=clamp(a.scale,.5,5.55);b.panX=clamp(a.panX,-50,50);b.panY=clamp(a.panY,-50,50)}
 if(Array.isArray(a.view)&&a.view.length===6&&a.view.every(Number.isFinite)&&a.view[5]>1){b.view=a.view.slice();b.moved=true}
 readVent(fresh,s,expect);checkDirect(fresh,s,expect);
 return {o:fresh,b,duo:s.unit===14||!!c.duo&&(fresh.real?[11,14].includes(fresh.unit):!!numPaths(s.unit))}
 }
 let ship=s.variant==='ship',o=ship?newBoat(s.topic):initial(s.lesson);
 expect(Object.keys(ship?bCam:camOpts).includes(s.cam));o.scope=['pair','fire','all'].includes(s.scope)?s.scope:'all';o.targetFloor=int(s.targetFloor,15)?s.targetFloor:15;o.cam=s.cam;o.f=s.f;o.bits=s.bits;o.dry=ship&&!!s.dry;o.src=s.src;
 o.defects=Object.fromEntries(fieldIds.filter(k=>s.defects?.[k]===true).map(k=>[k,true]));
 if(!ship&&s.gateRows){
  for(const key of gateKeys)if(Object.prototype.hasOwnProperty.call(s.gateRows,key)){
   expect(int(s.gateRows[key],65535));setFloorMask(o,key,s.gateRows[key])
  }
 }
 const num=(n,l,h)=>{expect(Number.isFinite(n)&&n>=l&&n<=h);return n};
 o.vh=num(s.vh,.1,2);o.vv=num(s.vv,.1,6);o.time=num(s.time,0,10000);o.rate=num(s.rate,.1,48);o.line=!!s.line&&['main','elev'].includes(s.cam);
 if(!ship){
  // Preserve the original heat-only behaviour for saved pre-slider lessons.
  expect(s.smokeLimit===undefined||int(s.smokeLimit,100));o.smokeLimit=s.smokeLimit??0;
  if(s.stairSeconds!==undefined){expect(stairDurations.includes(s.stairSeconds));o.stairSeconds=s.stairSeconds}
  if(s.stairLog!==undefined){
   expect(Array.isArray(s.stairLog)&&s.stairLog.length<=4096);
   let prev=-1;
   o.stairLog=s.stairLog.map(e=>{
    expect(Array.isArray(e)&&e.length===2&&stairDurations.includes(e[1]));
    const when=num(e[0],0,10000);expect(when>prev);prev=when;
    return [when,e[1]]
   })
  }
  if(s.limitLog!==undefined){
   expect(Array.isArray(s.limitLog)&&s.limitLog.length<=4096);
   let prev=-1;
   o.limitLog=s.limitLog.map(e=>{
    expect(Array.isArray(e)&&e.length===2&&int(e[1],100));
    const when=num(e[0],0,10000);expect(when>prev);prev=when;
    return [when,e[1]]
   })
  }
 }
 o.labels=!!s.labels;o.smoke=s.smoke!==false;
 if(s.secondary){let v=s.secondary;expect(sources.includes(v.src)&&int(v.f,15));o.secondary={f:v.f,src:v.src,time:num(v.time,0,10000)}}
 let a=c.cs||emptyCamera(),b=emptyCamera();b.scale=num(a.scale,.5,5.55);b.panX=num(a.panX,-100,100);b.panY=num(a.panY,-100,100);
 if(a.view){expect(Array.isArray(a.view)&&a.view.length===6&&a.view.every(Number.isFinite)&&a.view[5]>1);b.view=a.view.slice();b.moved=true}
 if(!ship&&o.line&&int(a.detail,15))b.detail=a.detail;
 readVent(o,s,expect);checkDirect(o,s,expect);
 if(!ship&&c.duo&&s.landingPair===true&&o.lesson===7&&o.alt){o.landingPair=true;if(s.closureLesson===true)o.closureLesson=true}
 return {o,b,duo:c.duo===true&&!o.dry&&o.cam!=='roof'}
}
on('reader',async e=>{let file=e.target.files[0];if(!file)return;try{if(file.size>2500000)throw new Error('size');let v=validated(JSON.parse(await file.text()));if(onlyPenetrations&&(!v.o||v.o.cam!=='studio'||![6,7].includes(v.o.unit)))throw Error('topic');play(false);picking=false;opt=v.o;preferredLine=opt.line;cs=v.b;duo=v.duo;$('modal').close();rebuild(true)}catch(e){put('ioNote',e.message==='retired'?'這個舊情境已移除，請選擇其他情境。':'請選擇模擬器支援的情境檔。')}finally{$('reader').value=''}});
tap('save',config);
fog.onload=()=>request();fog.src='media/fog.png';

// Camera-space visibility. Keep the nearest triangle at each screen pixel.
// Smoke never samples space beyond the first opaque mesh intersection.
function prepareSight(f,m,zbuf){
 const [R,U,D]=m.axes(f.v[0],f.v[1]),C=f.v.slice(2,5);
 const offset=m.dot(C,D),inv=1/f.sc;
 const O=C.map((v,k)=>v-D[k]*offset+(-f.w/2*R[k]+f.h/2*U[k])*inv);
 f.eye={D,O,offset,dx:R.map(c=>c*inv),dy:U.map(c=>-c*inv),Z:zbuf};
}
let spriteAtlas=null;
function spriteAlpha(tex){
 if(spriteAtlas)return spriteAtlas;
 if(!tex?.naturalWidth)return null;
 const c=document.createElement('canvas');c.width=256;c.height=192;
 const g=c.getContext('2d');g.drawImage(tex,0,0,256,192);
 const raw=g.getImageData(0,0,256,192).data;
 return spriteAtlas=Float32Array.from({length:256*192},(_,i)=>raw[i*4+3]/255)
}
function smokePass(f,g,t,tex,zones=[]){
 const {w,h,sc,project,eye}=f,{dx,dy,D,O,Z,offset}=eye;
 const surface=eye.surface??(eye.surface=document.createElement('canvas'));
 if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h}
 const ctx=surface.getContext('2d');
 const rgba=eye.rgba??(eye.rgba=ctx.createImageData(w,h));
 const px=eye.pix??(eye.pix=new Uint32Array(rgba.data.buffer));px.fill(0);
 const atlas=spriteAlpha(tex),phase=t*12;
 let xlo=w,xhi=0,ylo=h,yhi=0;
 function box(x,y,X,Y){xlo=Math.min(xlo,x);xhi=Math.max(xhi,X);ylo=Math.min(ylo,y);yhi=Math.max(yhi,Y)}
 // A ray intersects the local smoke volume over [entry,exit]. Depth grows
 // toward the observer. A wall shortens the interval, or rejects it entirely.
 function fill(a,lo,hi,top,dep,opacity,live=null){
   if(dep<.001||opacity<.003)return;
   const cap=live?top:Math.min(top,a.h<=3.6?Math.max(0,a.h-.215):top);
   const L=[Math.max(lo,a.l+.141),(a.cy||0)-a.d+.042,a.z+cap*(1-dep/top)];
   const H=[Math.min(hi,a.r-.141),(a.cy||0)+a.d-.117,a.z+cap];
   if(L[0]>=H[0])return;
   let u=w,v=h,r=0,b=0;
   for(let xx of [L[0],H[0]])for(let yy of [L[1],H[1]])for(let zz of [L[2],H[2]]){
     let [x,y]=project([xx,yy,zz]);u=Math.min(x,u);r=Math.max(x,r);v=Math.min(y,v);b=Math.max(y,b)
   }
   u=Math.max(0,Math.floor(u));v=Math.max(0,Math.floor(v));r=Math.min(w,Math.ceil(r));b=Math.min(h,Math.ceil(b));
   if(u>=r||v>=b)return;box(u,v,r,b);
   const inv=D.map(v=>1/(Math.abs(v)<1e-8?1e-8:v));
   const slope=dx.map((v,j)=>-v*inv[j]),row=dy.map((v,j)=>-v*inv[j]);
   const front=L.map((v,j)=>((inv[j]>0?H[j]:v)-O[j])*inv[j]+u*slope[j]);
   const thick=L.map((v,j)=>Math.abs((H[j]-v)*inv[j]));
   const tx=44/sc,ax=slope[0],ay=slope[1],az=slope[2],lx=thick[0],ly=thick[1],lz=thick[2];
   const ext=live?(.08+.38*opacity)*opacity:-Math.log(Math.max(.002,1-opacity))*.63;
   const seed=live?project([live.seed,a.cy||0,a.z+cap])[0]:0;
   for(let y=v;y<b;y++){
     let xF=front[0]+y*row[0],yF=front[1]+y*row[1],zF=front[2]+y*row[2];
     for(let x=u,k=y*w+u;x<r;x++,k++,xF+=ax,yF+=ay,zF+=az){
       const near=Math.min(xF,yF,zF),far=Math.max(xF-lx,yF-ly,zF-lz,Z[k]+.013);
       const len=near-far;if(len<=.001)continue;
       const X=live?(Math.abs(x-seed)/sc-.61*t)*44:(x+phase)*tx;
       const Y=live?(y/sc+(live.shaft?.89:.21)*t)*44:(y-phase*.41)*tx;
       const n=.57*turbulent(X*.031,Y*.029)+.28*turbulent(X*.098,Y*.103)+.15*turbulent(X*.259,Y*.26);
       const shade=live?(19+51*n+49*(1-opacity)+19/(.72+len))|0:(31+51*n+14/(.65+len))|0;
       const fog=(1-Math.exp(-len*ext*(.68+.65*n)))*(live?.93:.94);
       const a0=(px[k]>>>24);
       px[k]=(Math.round(a0+(255-a0)*fog)<<24)|((shade+11)<<16)|((shade+7)<<8)|shade
     }
   }
 }
 function puff(p,r,a,j,sy=1,angle=t*.25+j*5.6,tile=null){
   if(a<.001||r<.006)return;
   let [x,y,z]=project(p);z+=offset;
   const rad=r*sc,ry=rad*sy;
   let u=Math.max(0,Math.floor(x-rad)),v=Math.max(0,Math.floor(y-ry)),X=Math.min(w,Math.ceil(x+rad)),Y=Math.min(h,Math.ceil(y+ry));
   if(u>=X||v>=Y)return;box(u,v,X,Y);
   const ca=Math.cos(angle),sa=Math.sin(angle),side=tile??Math.abs(Math.round(j*5.795))%12;
   const base=64*(side%4)+Math.floor(side/4)*16384;
   const zone=zones.find(q=>(q.frontLimit==null||p[1]<q.frontLimit)&&p[0]>=q.l&&p[0]<q.r&&(q.y0==null||p[1]>=q.y0&&p[1]<q.y1)&&p[2]>=q.z&&p[2]<q.z+Math.min(q.h,4.16));
   const l=zone?zone.l+.105:-Infinity,hx=zone?zone.r-.105:Infinity,bt=zone?zone.z:Math.floor(p[2]/3.6)*3.6,top=zone?bt+Math.min(zone.h-.075,4.16):bt+3.6;
   const edge=zone?zone.d-.02:Infinity,front=zone?.y0??-edge,back=zone?.y1??edge;
   for(let yy=v;yy<Y;yy++){
     const y1=(yy-y)/ry,py=yy-y,xb=p[0]+dy[0]*py,yb=p[1]+dy[1]*py,zb=p[2]+dy[2]*py;
     for(let xx=u,k=yy*w+u;xx<X;xx++,k++){
       if(Z[k]>=z-.006)continue;
       const sx=xx-x,wx=xb+dx[0]*sx;
       const wy=yb+dx[1]*sx;
       if(wx<l||wx>hx||wy<front||wy>back||zb+dx[2]*sx<bt||zb+dx[2]*sx>top)continue;
       const x1=sx/rad,r2=x1*x1+y1*y1;
       if(r2>=.999)continue;
       const a1=atlas?atlas[base+((32+31.99*(ca*x1+sa*y1))|0)+256*((32+31.99*(-sa*x1+ca*y1))|0)]:(1-r2)**3;
       if(a1<.003)continue;
       const soft=zone?.feather?Math.min(1,(top-zb-dx[2]*sx)/zone.feather):1;
       const opacity=Math.min(1,a1*a)*soft,old=px[k]>>>24;
       const nxt=Math.round(old+(255-old)*opacity);
       const v=40+38*(1-a1);
       const shade=old?Math.round(((px[k]&255)*old*(1-opacity)+v*opacity*255)/Math.max(1,nxt)):Math.round(v);
       px[k]=(nxt<<24)|((shade+10)<<16)|((shade+6)<<8)|shade
     }
   }
 }
 function finish(){
   if(xhi<=xlo||yhi<=ylo)return;
   ctx.putImageData(rgba,0,0,xlo,ylo,xhi-xlo,yhi-ylo);
   g.drawImage(surface,xlo,ylo,xhi-xlo,yhi-ylo,xlo,ylo,xhi-xlo,yhi-ylo)
 }
 return {fill,puff,finish}
}
function visibleFire(g,f,p,extent,radius=Infinity){
 if(!f.eye)return;
 const [x,y,d]=f.project(p),{Z,offset,D}=f.eye,r=f.sc*extent;
 // Only test rows touched by this rotated flame, including its halo. The
 // halo ends at .956 h and the sprite's farthest corner is inside radius.
 const rx=Math.min(r,radius),ry=Math.min(2*r,radius);
 const x0=Math.max(0,Math.floor(x-rx)),x1=Math.min(f.w,Math.ceil(x+rx)),top=Math.max(0,Math.floor(y-ry)),bot=Math.min(f.h,Math.ceil(y+rx));
 g.beginPath();
 for(let yy=top;yy<bot;yy++){
  let first=-1;
  const depth=d+offset+clamp((y-yy)/f.sc,0,3.6)*D[2];
  for(let xx=x0,k=yy*f.w+x0;xx<x1;xx++,k++){
   if(Z[k]<depth-.01&&(!f.eye.lining||Z[k]>-90&&f.eye.O[2]+(yy+.5)*f.eye.dy[2]+Z[k]*D[2]<2.769)){if(first<0)first=xx}
   else if(first>=0){g.rect(first,yy,xx-first,1);first=-1}
  }
  if(first>=0)g.rect(first,yy,x1-first,1)
 }
 g.clip()
}

function showThermal(id,st,p,tower=false){
 const n=$(id),can=tower?st.flashEligible:p.G.flow?.canFlash,temp=st.upperC;
 const visible=!!(tower&&(st.latestSpread?.pile||st.latestSpread?.landing||st.latestSpread?.landingTransfer))||!!can&&(Number.isFinite(temp)||st.flashed);
 if(!visible){n.hidden=true;if(n.textContent)n.textContent='';return}
 n.hidden=false;
 const name=tower?(st.fireFloor||opt.f+1)+'F 上層煙氣':'上層煙氣';
 const flow=p.G.flow,threshold=flow?.thresholdC||600;
 const at=st.flashAt??p.G.flow?.flashAt;
 const spread=tower&&st.latestSpread;
 const reading=spread?(spread.f+1)+'F '+rnames[spread.s]+(spread.pile?'紙箱起火':spread.landing?'平台起火':'延燒'):st.flashed?(tower?(st.fireFloor||opt.f+1)+'F ':'')+'閃燃示意 · '+sl(at)+' 秒':st.smokeInvolved?st.fireFloor+'F 達標引燃 · '+Math.round(temp)+'°C':name+' '+(temp<threshold?Math.min(threshold-1,Math.round(temp)):Math.floor(temp))+'°C';
 const display=liningPair()&&st.flashed?'閃燃示意 · '+Math.round(temp)+'°C':reading;
 if(n.textContent!==display)n.textContent=display;
 n.className='thermo'+(spread||st.flashed||st.smokeInvolved?' flash':temp>=threshold-90?' hot':'');
 n.style.setProperty?.('--warm',spread||st.flashed||st.smokeInvolved?'100%':Math.round(clamp((temp-20)/(threshold-20),0,1)*100)+'%');
}
function heatNotes(){
 return '<h3>閃燃的示範條件</h3><p>起火居室累積熱量後，高溫煙層與受熱表面向室內輻射熱，使多處可燃物接近同時起火。單憑煙的多少，無法判斷是否閃燃。</p>'+
 '<p>全棟及一般主題剖面借用上層煙氣約 600°C 作為指標，連續 3 秒才標為閃燃示意。3 秒是本教材為濾掉短暫高溫所設的條件。時間軸上的秒數來自本次設定，不能據此判斷可用避難時間。僅有煙通過的梯間、井道與戶外平台不觸發。</p>'+
 '<h3>16 層全棟</h3><p>起火居室採快速增長的示範火源，75 秒達 1,055 kW，繼續成長至 5,000 kW。各空間按尺寸計算上層煙氣、顯熱及碳煙，煙通過開口時一併帶走熱量。樓梯按設定速度向上傳煙，最上層可蓄煙。假設供氧充足，未計門扇燒損。</p>'+
 '<h3>濃煙引燃門檻</h3><p>這是全棟教學開關。相對指數由碳煙存量換算，居室與頂層以該區體積為基準，其他梯間取平台處一公尺高的流動煙柱。指數與煙層高度分開計算，不能用來預測引燃或人員可承受的濃度。</p>'+
 '<p>有可燃物的居室達標即示範全面燃燒，火源在 15 秒內增至上限，既有火源不重複計算。平台堆放雜物時，門檻只取居室的 40%，達標立即引燃。調整只從當下生效。提高門檻或關閉此功能不會熄滅已點燃的火源。</p>'+
 '<h3>樓梯延燒假設</h3><p>逐層累計煙流通過平台的時間，煙散後暫停。預設無紙箱 30 秒、有紙箱 12 秒，設定可調整或關閉。若同時開啟濃煙門檻，紙箱也可能先達濃度門檻。兩者以先發生者為準。</p>'+
 '<p>此情境假設平台另有可燃物與引火條件。樓梯結構本身不參與燃燒。煙量與秒數無法預測真實引燃。每座平台分別產生火源，教學功率在 45 秒內由 60 增至 600 kW。關門會阻擋新煙，先前進入的煙仍會向上流動。</p>'+
 '<p>平台起火後，假設同層門邊有可燃物。通道持續敞開且相鄰居室有煙滿 5 秒，才加入室內火源。特別安全梯須兩道門同時開啟。關門會中斷這段延燒，已經起火的空間則繼續燃燒。</p>'+
 '<h3>跨房與跨層延燒</h3><p>下列居室延燒另採受熱量計算，假設開口旁有可燃物。閱覽區與實作教室可經連通門或牆頂空隙互相受熱。陽臺側鄰戶可經上下層開啟的外窗或外牆層間縫傳熱。關閉通道後，未起火的可燃物逐漸冷卻，已引燃的火源會自行發展。樓梯延燒另依上列教學假設。</p>'+
 '<p>教學假設採熱煙層的等效輻射熱通量，估算溫度最高取 600°C。連通門、牆頂空隙、上下層外窗及外牆縫的傳熱係數分別設為 0.58、0.44、0.47、0.43，取同一處最強的傳熱路徑。超過 10 kW/m² 的部分累積受熱量，按 55 秒時間常數衰減，達 125 kJ/m² 示範引燃。這些是情境設定，沒有對應特定材料的實測引燃條件，不能用來預測火災時間。</p>'+
 '<h3>戶外安全梯的自然散煙</h3><p>對外開口常時暢通，封板只用於模擬缺失。開口暢通時，該層以每秒 3 的指數衰減係數移除煙量，封堵後只停止該處的散煙。未依開口面積推算實際流量，也未計算風向或風壓。</p>'+
 '<h3>上方裝修與地毯如何參與燃燒</h3><p>兩間房的火源位置、功率與通風條件相同。共同火源上限 300 kW，各有一個寬 0.80 m、高 2.15 m 的等效開口。左圖假設共同火源超過 100 kW 後引燃上方可燃裝修。用 17 秒展開頂部火焰、28 秒沿牆往下示範。合計額外熱釋放率按時間平方增加，47 秒後上限 1,800 kW。右圖石膏板不提供額外燃料。室內若另有大量可燃物，仍可能閃燃。</p>'+
 '<p>熱釋放率（kW）是每秒放出的熱量。碳煙濃度取上層碳煙存量除以上層體積。假設共同火源與附加燃料的碳煙產率分別為 0.004 和 0.0377 kg/kg，等效燃燒熱均取 35.2 MJ/kg。天花板與木牆合併設定，未使用特定 PVC 或木板的試驗值。兩側同鋪地毯。以煙層厚度及碳煙濃度估計有效放射率，配合上層溫度四次方差估算地面淨輻射熱通量。左側牆面延燒至牆腳後，才計地毯受熱劑量。兩側均以超過 15 kW/m² 部分累積達 22 kJ/m² 作為引燃示例，之後 7 秒增加到 180 kW。以上設定只用於示範，無法預測個別材料實際引燃或熔滴時間。</p>'+
 '<p>本對照以上層煙氣估溫達 600°C 作為閃燃示意的切換點。觸發後保留上層估溫。溫度圖由相同的分層資料插值生成，不能作為測點溫度。以上為教學設定，未使用特定板材組合的實測數據。</p>'+
 '<p><a href="https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=912911#page=2" target="_blank" rel="noopener">NIST　閃燃指標</a>　<a href="https://www.nist.gov/glossary-term/24071" target="_blank" rel="noopener">NIST　閃燃定義</a></p>'
}
function layerNotes(){
 return heatNotes()+'<h3>自由推演的計算方式</h3><p>各主題剖面每 0.1 秒分別記錄上層煙氣質量、顯熱和碳煙量。先由熱釋放率估算羽流捲吸，再以氣體密度換算上層體積。房間淨高減去上層體積除以地板面積，即為平均煙層離地高度。單線圖的綠色標線為該區平均值。煙前緣尚未鋪滿時，局部厚度只作示意。</p>'+
 '<p>固定 100 或 300 kW 代表從觀察起點即有此功率。成長火源採 Q = 1055 × (t / tᵍ)² kW，超快速、快速與中速分別取 75、150 及 300 秒。除內裝對照外，主題剖面超快速火源上限 3,000 kW，快速及中速上限 1,055 kW。熱釋放率為指定輸入，未模擬燃料耗盡或缺氧。切換火源會從零重算。</p>'+
 '<h3>門楣與開口</h3><p>煙前緣抵達一般門洞，且上層煙氣低於門楣，才按溫差與開口高度估算流出。開門時保留兩側既有存量，關門時保留已過門的煙。一般門寬假設 1.28 m，圖示門高約 2.29 m。以煙層底作近似中性面，兩側溢流量相減。主題剖面假設室內安全梯、特別安全梯及上層管道間繼續向上連通。煙前緣從通過梯門或樓板孔起算，上升距離為設定的垂直速度乘以經過時間，顯示至 54 公尺（相當於 15 個 3.6 公尺樓高）。圖外不另模擬頂部、停滯或其他出口。關門後已進入的煙仍往上移動。封閉樓板下方、室內及排煙室仍計入蓄煙。特別安全梯前室進排風各 4 m³/s，假設上層厚度低於 0.6 m 時，排出的氣體混入部分下層空氣。</p>'+
 '<h3>選用參數與限制</h3><p>常溫 20 °C，火源等效直徑 0.55 m，對流熱分率 0.65，顯熱衰減時間常數 65 秒，另以地板面積及最高 0.40 的有效耦合係數近似輻射熱損失。內裝對照的碳煙產率見上方說明。其他剖面物性參考 NIST 垃圾桶試體，採有效燃燒熱 35.2 MJ/kg、碳煙產率 0.0377 kg/kg，搭配 8700 m²/kg 消光係數估算 1 m 光程的不透明度，再以紋理示意。此組合未重現該試驗的熱釋放率歷程，也不代表所有學校用品。</p>'+
 '<p>下層視為常溫，熱氣層滿室後按體積上限處理，超量計為逸散，結果只適合觀察初期趨勢。未解房間壓力、漏縫、外風、機械系統曲線與毒性。全棟與主題剖面都不能作為實際避難時間、排煙設計或合規判定。</p>'+
 '<p><a href="https://nvlpubs.nist.gov/nistpubs/TechnicalNotes/NIST.TN.1889v1.pdf" target="_blank" rel="noopener">NIST CFAST 技術參考手冊，第 3、4、6 章</a>　<a href="https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir6509.pdf#page=14" target="_blank" rel="noopener">NISTIR 6509 成長火源公式</a>　<a href="https://www.nist.gov/el/fcd/transient-combustion-calorimetry-tcc/test069trashcanfullr2" target="_blank" rel="noopener">NIST 垃圾桶試驗 069</a>　<a href="https://law.moj.gov.tw/LawClass/LawSingle.aspx?pcode=D0120029&amp;flno=189" target="_blank" rel="noopener">臺灣消防設備設置標準第 189 條</a></p>'
}
const regularPowerOptions=$('powerSet').innerHTML;
function layerPanel(){
 syncDeck();
 const G=panes[0].G,enabled=!!G?.flow?.layerModel;
 const lining=enabled&&opt.unit===14;
 const tower=!inStudio()&&!isBoat()&&!displayOnly();
 show('watchSmoke',enabled&&opt.unit===0);show('pairRead',lining);
 show('heatA',lining);show('heatB',lining);show('heatRoom',false);show('heatTower',false);
 show('heatInfo',lining||tower);show('buildingRead',enabled&&!lining);
 if(!enabled)return;
 html('powerSet',lining?opts({std:'固定 300 kW',low:'固定 100 kW',ultra:'超快速成長 · 上限 300 kW',fast:'快速成長 · 上限 300 kW',medium:'中速成長 · 上限 300 kW'}):regularPowerOptions);
 $('powerSet').value=opt.hrr||'std';
 const b=G.flow.bins[G.src.z];
 put('sourceArea',b.geo.label);
 put('boxSize',b.A.toFixed(1)+' m² × '+b.H.toFixed(2)+' m');
 put('caution',lining?'兩側火源上限均為 300 kW。左圖另計可燃裝修產生的熱與煙。兩側均設地毯。上層估溫達 600°C 時示範閃燃。數值僅供教學。':G.flow.bins.some(a=>a.riser)?'綠線為煙層離地高度。上升距離從煙進入垂直通道起算，假設向上連通，顯示至 54 m。':'起火居室上層煙氣估溫達 600°C 並持續 3 秒即示範閃燃。綠線為煙層高度，時間與高度僅供教學。')
}
function layerReading(st){
 const G=panes[0].G,m=G.flow;if(!m?.layerModel)return;
 const t=opt.time,a=st.ms[G.src.z].layer,b=m.bins[G.src.z];
 const refresh=(k,v)=>{if($(k).textContent!==v)put(k,v)};
 if(liningPair()){
   for(let i=0;i<2;i++){
    const p=panes[i],s=i?p.G.at(t):st,flow=p.G.flow,z=s.ms[p.G.src.z].layer;
    showThermal(i?'heatB':'heatA',s,p);
    const q=Math.round(atSample(flow.power,t));
    const sf=flow.surfaces,phase=surfaceStage(sf,t,i);
    const power=phase+'　'+q+' kW';
    const conc=z.vol>.00001?1000*z.soot/z.vol:0,flux=atSample(sf.flux,t);
    const metric=roomView==='smoke'?'煙層離地 '+z.h.toFixed(2)+' m':'地面熱通量 '+flux.toFixed(1)+' kW/m²';
    const smoke=metric+(roomView==='smoke'?'　室內碳煙 '+conc.toFixed(2)+' g/m³':'');
    refresh(i?'readingB':'readingA',power+'　'+smoke)
   }
   return
 }
 showThermal('heatRoom',st,panes[0]);
 refresh('sPower',Math.round(atSample(m.power,t))+' kW');
 refresh('sLevelName',b.riser?'煙前緣上升':'煙層離地');refresh('sVolumeName',b.riser?'通過剖面的煙':'熱煙層體積');
 refresh('sLevel',b.riser?(st.rise?riseDistance(st.rise):'尚未進入'):b.outside?'戶外':a.vol<.01?'尚未蓄煙':a.h<.01?'接近地面':a.h.toFixed(2)+' m');
 refresh('sVolume',b.riser?(st.rise?.feed??0).toFixed(2)+' m³/s':a.vol.toFixed(1)+' m³');show('heightChart',!b.riser);
 let bins=Math.min(88,Math.floor(t*smokeHz)),t0=Math.max(0,t-90),y;
 let x0=0,x1=0,d='M0 2';
 if(bins>0){
  for(let i=0;i<=bins;i++){
   let ti=t0+(t-t0)*i/bins;x1=(ti-t0)*1.5;y=2+cellLoad(b,ti)*34;
   d+=(i===0?' M':' L')+x1.toFixed(1)+' '+y.toFixed(1)
  }
  $('curveArea').setAttribute('d',d+' L'+x1.toFixed(1)+' 2 L0 2 Z')
 }else $('curveArea').setAttribute('d','M0 2');
 $('curveLine').setAttribute('d',d);$('curveTip').setAttribute('cx',String(x1));$('curveTip').setAttribute('cy',String(y||2))
}
on('powerSet',e=>{
 if(!['low','std','fast','medium','ultra'].includes(e.target.value))return;
 const run=running;stopDemo();opt.hrr=e.target.value;opt.heat=true;
 opt.time=0;delete opt.flashAt;clearActions(opt);delete opt.refFan;
 e.target.blur();rebuild(true);if(run)play(true)
});
tap('physics',()=>{play(false);dialog('煙層高度與火源設定',layerNotes())});
tap('watchSmoke',()=>startDemo('doors'));
tap('heatInfo',()=>{play(false);dialog('閃燃與火源設定',heatNotes())});

// View-only changes keep the current camera, timeline and both compartments intact.
let roomView=FireLens.valid(FireLens.current())?FireLens.current():'smoke',ductChoice='ac';
const doorSetKeys=floorDoors.map(d=>d.key);
function batchDoorState(){
 const sides=[opt];
 if(duo&&!fanPair())sides.push(pinRight(opt));
 return sides
}
function allDoorAction(open){
 if(!liveBuilding(opt)||inStudio()||isBoat()||picking)return;
 const masks=batchDoorState(),value=open?allFloors:0;
 if(masks.every(s=>doorSetKeys.every(k=>floorMask(s,k)===value)))return;
 const active=running;
 recordTap();
 for(const side of masks)for(const key of doorSetKeys)setFloorMask(side,key,value);
 if(masks[1])opt.alt=copyParts(masks[1]);
 gateCommit((duo?'兩圖':'')+'全棟門扇'+(open?'開啟':'關閉'));
 if(!active)play(false)
}
function lessonTools(){
 const burn=burnLesson.active,enabled=burn||!isBoat(),l=!burn&&liningPair(),d=!burn&&opt.cam==='studio'&&opt.section==='air',b=!burn&&liveBuilding(opt)&&!inStudio()&&!isBoat();
 const relative=burn||!!opt.section,heat=roomView==='heat';
 show('lessonOptions',enabled);show('heatViews',enabled);show('heatLegend',enabled&&heat);
 show('thermalInfo',l);show('flowKey',enabled&&roomView==='convection');
 const title=heat?'色帶說明':roomView==='smoke'?'延燒說明':'1.2 m 標線說明';
 put('thermalInfo',title);$('thermalInfo').title=title;syncLens(roomView);
 if(heat){
   put('scaleLabel',relative?'相對溫度示意':'估溫示意 °C');
   $('scaleTicks').className='scaleTemps'+(relative?' relative':'');
   html('scaleTicks',(relative?['低','','','','','','高']:['20','50','100','200','400','600','≥800']).map(n=>'<span>'+n+'</span>').join(''))
 }
 html('flowKey',relative&&!burn?'<b>虛線表示熱氣流向</b>':'<b>↑ 熱氣上升、沿頂擴散</b><b>↓ 熱層加厚</b>');
 show('ductViews',d);show('ductKey',d);show('allDoors',b);
 if(b){
   const sides=batchDoorState();
   for(let [id,v] of [['openEveryDoor',allFloors],['closeEveryDoor',0]]){
     const match=sides.every(s=>doorSetKeys.every(k=>floorMask(s,k)===v));
     down(id,match);$(id).disabled=picking||match;
   }
   put('doorCount',(duo?'甲、乙圖　':'')+'全棟 16 層')
 }
 if(d){
   down('ductAC',!opt.smokeDuct);down('ductFire',!!opt.smokeDuct);
   put('ductKey',opt.smokeDuct?'偵煙開口、啟動風機　｜　閘板示例 280°C':'感溫關閉　｜　閘板示例 '+hvacLimit+'°C')
 }
}
tap('openEveryDoor',()=>allDoorAction(true));
tap('closeEveryDoor',()=>allDoorAction(false));
const syncLens=FireLens.init($,tap,v=>{
 if(roomView===v&&!(v==='smoke'&&opt.smoke===false))return;
 if(v==='smoke'&&opt.smoke===false&&!burnLesson.active){opt.smoke=true;down('smoke',true)}
 roomView=v;
 if(burnLesson.active){lessonTools();burnLesson.redraw();burnLesson.address();return}
 syncDeck();request()
});
for(let [id,v] of [['ductAC','ac'],['ductFire','extract']])tap(id,()=>{
 if(opt.section!=='air'||!!opt.smokeDuct===(v==='extract'))return;
 ductChoice=v;switchTopic(60)
});
tap('thermalInfo',()=>{
 play(false);
 dialog('熱怎麼移動', (roomView==='heat'?'<h3>兩間房共用固定色帶</h3><p>藍色偏冷、黃色轉熱、紅色最熱。色階採不等距刻度，便於辨識早期升溫。顏色依熱層、火源與表面延燒估算。</p>':'')+'<h3>上升、展開、蓄熱</h3><p>熱煙氣受浮力向上，碰到天花板後向四周流動。切換到「對流」時，橘色虛線表示氣流。紫色虛線標出熱層從頂部向下累積的厚度，並非火焰必然向下竄。</p><h3>天花板、牆面、地毯</h3><p>左圖假設上方可燃裝修先受熱延燒，火勢沿牆下降後，地毯才受熱引燃。右圖石膏板不增加火勢。兩側都有相同的局部火源及地毯。若火源直接接觸地面、有燃燒滴落物，或材料特性不同，順序可能改變。</p><p>煙會吸收、放射熱。能否引燃還取決於溫度、熱通量、受熱時間、材料及通風。此處以熱層溫度和碳煙濃度估算向下的輻射趨勢。色帶為示意插值，並非火場量測或 CFD 計算。</p><h3>1.2 公尺標線</h3><p>依<a href="https://www.nlma.gov.tw/ch/legislation/regsearch/6175" target="_blank" rel="noopener noreferrer">建築設計施工編第 88 條附表說明三</a>，除（三）、（九）、（十）、（十一）外，牆面自樓地板面起 1.2 公尺以下等裝修材料得不受該項限制。這條線只供核對法規，無法用來判定安全高度或起火位置。</p><p><a href="https://www.mlit.go.jp/jutakukentiku/house/content/001876987.pdf#page=54" target="_blank" rel="noopener noreferrer">日本國土交通省內裝限制資料</a>　<a href="https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=912911#page=5" target="_blank" rel="noopener noreferrer">NIST 閃燃與地面熱通量</a></p>')
});

function surfaceStage(sf,t,inert){
 if(atSample(sf.rug,t)>0)return '地毯引燃';
 if(inert)return '石膏板未延燒';
 if(atSample(sf.wall,t)>=.998)return '牆腳受火';
 if(atSample(sf.wall,t)>0)return '牆面向下延燒';
 if(atSample(sf.top,t)>0)return '頂部延燒';
 return '局部火源'
}
function drawRug(g,f,room){
 const P=(x,y)=>f.project([x,y,.034]);
 function path(points){
  g.beginPath();points.forEach(([x,y],j)=>g[j?'lineTo':'moveTo'](...P(x,y)));g.closePath()
 }
 g.save();
 if(f.line){
  const [a,y]=P(-1.78,-1.42),[b]=P(1.78,-1.42);
  trace(g,a,y,b,y,Math.max(3,f.sc*.056),'#697583')
 }else{
  path([[-1.78,-1.39],[1.78,-1.39],[1.78,.30],[-1.78,.30]]);
  g.fillStyle='#7b8899';g.fill();g.strokeStyle='#465961';g.lineWidth=1.2;g.stroke();g.clip();
  for(let j=-35;j<37;j++){
    const [x,y]=P(j*.085,-1.4),[u,v]=P(j*.085+.7,.3);
    trace(g,x,y,u,v,Math.max(.5,f.sc*.009),'#97a4af')
  }
  path([[-1.69,-1.30],[1.69,-1.30],[1.69,.21],[-1.69,.21]]);
  g.strokeStyle='#d6ddd8';g.lineWidth=Math.max(1,f.sc*.015);g.stroke()
 }
 g.restore()
}
function burnSurfaces(g,f,o,G,t,st,room,dim=false){
 const sf=G.flow.surfaces;
 if(!sf)return;
 const top=atSample(sf.top,t),wall=atSample(sf.wall,t),rug=atSample(sf.rug,t);
 const xl=room.l+.16,xr=room.r-.16,H=room.h-.125,from=G.src.p[0],dist=Math.max(xr-from,from-xl);
 const size=dim?.76:1,depth=f.line?0:.14;
 g.save();
 for(let j=0;j<22;j++){
  const x=xl+(xr-xl)*(j+.5)/22,dx=Math.abs(x-from)/dist;
  const speed=.88+.1*Math.cos(j*8.413+t*2.32),a=clamp((top-dx+.04)*10,0,1)*speed;
  if(top>0&&a>.035){
   insetFire(g,f,[x,depth,H],t,a*(.106+.05*top+.069*wall)*size,1.13,-1.7-j*3);
   if(wall>0){
    const span=clamp(wall*(1+.118*Math.cos(7*j+.52*t)*(1-wall)+.08*(1-dx)),0,1),base=H-(H-.08)*span;
    const y=room.d-.27;
    if(span>.01){
     const pts=[[x-.117,y,H],[x+.117,y,H],[x+.117,y,base],[x-.117,y,base]];
     g.beginPath();pts.forEach((p,k)=>g[k?'lineTo':'moveTo'](...f.project(p)));g.closePath();g.fillStyle='rgba(121,43,13,.28)';g.fill();
     for(let k=0;k<Math.ceil(span*3);k++){
      let z=base+k*(.71+.22*Math.sin(j*93.4+k));
      if(z<H-.09)insetFire(g,f,[x,y,z],t,Math.min((H-z)/2.93,.31+.21*wall)*size*speed, .56,2.7*j+1.61*k);
     }
    }
   }
  }
 }
 if(wall>0){
   const side=o.proof==='a'?(from<0?xl:xr):xl;
   for(let j=0;j<9;j++){
    const z=(H-.04)*(1-wall)+.07+.048*Math.cos(j*4+t);
    insetFire(g,f,[side,.19+.16*j,z],t,Math.min(wall*.8,.29)*size,.7,15.3*j)
   }
 }
 if(rug>0)for(let j=0;j<15;j++){
   const x=-1.65+3.30*(j+.5)/15,a=clamp((rug-Math.abs(x-from)/dist+.08)*5,0,1);
   for(let k=0;k<2;k++)insetFire(g,f,[x,-.31-.74*k,.055],t,a*(.21+.20*rug)*size,.66,4.81*j+11*k)
 }
 g.restore()
}
// A diagnostic longitudinal slice through the source. Its room average,
// interface and fire powers come from the same 0.1 s trajectory as smoke.
// Colour inside the slice is interpolated, not a pointwise CFD solution.
const temperatureRamp=FireLens.ramp;
let heatTile;
function heatField(g,f,o,G,st,t,room,P,rainbow){
 const W=152,H=90;
 if(!heatTile){
   const surf=document.createElement('canvas');surf.width=W;surf.height=H;
   const ctx=surf.getContext('2d');
   heatTile={surf,ctx,pixels:ctx.createImageData(W,H)}
 }
 const {surf,ctx,pixels}=heatTile,b=pixels.data;
 const {l,r,h}=room,layer=st.ms[G.src.z].layer,src=G.src.p[0],avg=Math.max(0,st.upperC-20);
 const release=atSample(G.flow.power,t),extra=atSample(G.flow.extraPower,t),burner=Math.max(0,release-extra);
 const sf=G.flow.surfaces,top=atSample(sf.top,t),wall=atSample(sf.wall,t),rug=atSample(sf.rug,t);
 const radius=Math.max(r-src,src-l),local=Math.sqrt(burner/300),jetTime=Math.max(0,t-h/Math.max(.4,o.vv||2.6));
 const front=jetTime*Math.max(.45,o.vh||1.1),plumeHead=t*Math.max(.4,o.vv||2.6);
 const tops=new Float32Array(W),base=new Float32Array(W),down=new Float32Array(W);
 for(let i=0;i<W;i++){
   const x=l+(i+.5)*(r-l)/W,d=Math.abs(x-src);
   tops[i]=clamp((front-d)/.43,0,1);
   base[i]=Math.exp(-.68*d);
   down[i]=top>0?clamp((top-d/radius+.06)*8,0,1):0
 }
 for(let j=0,k=0;j<H;j++){
   const z=h*(1-(j+.5)/H),depth=h-z,width=.13+.118*z;
   const mix=clamp(.5+(z-layer.h)/.33,0,1),upper=avg*mix*(.79+.42*clamp((z-layer.h)/Math.max(.1,h-layer.h),0,1));
   const head=clamp((plumeHead-z)/.38,0,1);
   const jet=Math.exp(-depth/.27),flame=(660*local/(1+Math.pow(z/(.3+1.55*local),2)))*head;
   const lowerWarm=Math.min(avg*.20,atSample(sf.flux,t)*4.2);
   for(let i=0;i<W;i++,k+=4){
    const x=l+(i+.5)*(r-l)/W,d=Math.abs(x-src);
    const plume=flame*Math.exp(-.5*d*d/(width*width));
    const hot=upper*tops[i]+lowerWarm*(1-mix)+jet*tops[i]*(148*local*base[i]+down[i]*128*top);
    const wallJet=wall>0?Math.exp(-Math.min(x-l,r-x)/.19)*clamp((wall-depth/h+.08)*8,0,1)*360:0;
    const carpet=rug>0&&Math.abs(x)<1.8?Math.exp(-z/.42)*clamp(6*(rug-d/radius),0,1)*520:0;
    const v=20+Math.max(hot,plume+hot*.59,wallJet+hot*.57,carpet);
    if(rainbow){
      const color=temperatureRamp[Math.min(800,Math.floor(v))];
      b[k]=color[0];b[k+1]=color[1];b[k+2]=color[2];b[k+3]=246
    }else{
      b[k]=255;b[k+1]=Math.max(57,189-v*.24);b[k+2]=36;b[k+3]=Math.min(151,(v-20)*.72)
    }
   }
 }
 ctx.putImageData(pixels,0,0);
 const a=P(l,h),b1=P(r,h),b2=P(l,0);
 g.save();g.setTransform((b1[0]-a[0])/W,(b1[1]-a[1])/W,(b2[0]-a[0])/H,(b2[1]-a[1])/H,a[0],a[1]);
 g.imageSmoothingEnabled=true;g.drawImage(surf,0,0);g.restore()
}
function classroomHeat(g,f,o,G,st,t,room){
 const src=G.src.p,rainbow=roomView==='heat',{l,r,h}=room;
 const cut=f.line?0:clamp(src[1],-1.5,1.3),P=(x,z)=>f.project([x,cut,z]);
 const layer=st.ms[G.src.z].layer;
 const fs=clamp(f.sc*.173,11,Math.max(13,Math.min(f.w/28,f.h/16)));
 const thick=fs*.20,orange='#c6390b',violet='#783399';
 g.save();drawRug(g,f,room);
 heatField(g,f,o,G,st,t,room,P,rainbow);
 if(rainbow){if(f.line)draft(g,f,o,G,true);g.restore();return}
 {
   g.save();clipCell(g,f,room);
   burnSurfaces(g,f,o,G,t,st,room,true);
   insetFire(g,f,[src[0],cut,.20],t,st.fire*.87,.54);g.restore()
 }
 function path(pts,col,dash=true,rate=1,weight=1){
   g.save();g.lineCap='round';g.lineJoin='round';g.beginPath();
   pts.forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x,y));
   if(dash){g.setLineDash([fs*.51,fs*.39]);g.lineDashOffset=-t*1.8*fs*rate}
   g.strokeStyle='rgba(255,255,255,.96)';g.lineWidth=thick*weight*2.25;g.stroke();
   g.strokeStyle=col;g.lineWidth=thick*weight;g.stroke();g.restore()
 }
 function arrow(coords,color,rate=1){
   const pts=coords.map(a=>P(...a)),[x,y]=pts.at(-1),[px,py]=pts.at(-2);
   const dir=Math.atan2(y-py,x-px),len=.58*fs;
   path(pts,color,true,rate,1.06);
   path([dir-.54,dir,dir+.54].map((a,i)=>i===1?[x,y]:[x-len*Math.cos(a),y-len*Math.sin(a)]),color,false,0,.94)
 }
 const sx=src[0],zTop=h-.27,tip=Math.min(zTop,t*(o.vv||2.6));
 if(tip>.63){
   arrow([[sx,.46],[sx,tip]],orange);
   if(tip===zTop)for(const dir of [-1,1]){
    const end=dir<0?l+.23:r-.23,far=Math.min(Math.abs(end-sx),Math.max(0,(t-h/(o.vv||2.6))*(o.vh||1.1)));
    if(far<.52)continue;
    const x=sx+dir*far;
    arrow([[sx,zTop-.21],[sx+dir*.08,zTop-.09],[sx+dir*.25,zTop],[x,zTop]],orange);
    // These dimensions show the growing layer depth, not falling smoke particles.
    const z=Math.max(.15,layer.h+.04);
    if(z<zTop-.58&&far>1){
      const p=x-dir*.16;
      arrow([[p,zTop-.2],[p,z]],violet,.36)
    }
   }
 }
 if(f.line)draft(g,f,o,G,true);
 if(o.labels){
  const end=src[0]<0?r-.14:l+.14,where=src[0]<0?'right':'left';
  const label=(txt,z,dy,col)=>{
    const [a,b]=P(end+(end>0?-.46:.46),z);
    printOn(g,txt,a,b+dy*fs,fs,col,where,730,fs*10)
  };
  const layerZ=layer.h;
  if(layer.vol>.08&&layerZ<h-.16){
    path([P(l+.11,layerZ),P(r-.11,layerZ)],violet,false,0,.55);
    const edge=layerZ<.41||layerZ>1.2&&layerZ<1.65?-.77:.88;
    label('熱層 '+layerZ.toFixed(2)+' m',layerZ,edge,violet)
  }
  path([P(l+.08,1.2),P(r-.08,1.2)],'#005668',true,0,.56);
  label('1.2 m',1.2,layerZ>1.2&&layerZ<1.65?.89:-.75,'#005668')
 }
 g.restore()
}

// A vertical section of the existing gas inventory. No particle colours
// or opacity are used to calculate temperature. The scalar in each upper
// volume is conserved by the solver. Gradients within that volume and the
// narrow plume around the burner are illustrative spatial interpolation.
let sliceTile;
function gasSlice(g,f,cell,T,front,fire,vapor=null){
 const {l,r,z,h}=cell,y=cell.cy||0;
 if(!(r>l&&h>0))return;
 const plane=f.eye?y+(cell.d-.29)*(f.eye.D[1]<0?-1:1)*(cell.fuels?.62:.32):y;
 const P=(x,u)=>f.project([x,plane,z+u]),A=P(l,h),B=P(r,h),C=P(l,0);
 if(Math.max(A[0],B[0])<0||Math.min(A[0],B[0])>f.w||Math.max(C[1],C[1]+B[1]-A[1])<0||Math.min(A[1],B[1])>f.h)return;
 const W=80,H=42;
 if(!sliceTile){
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');sliceTile={cv,ctx,pix:ctx.createImageData(W,H)}
 }
 const {cv,ctx,pix}=sliceTile,buf=pix.data;
 const screenX=B[0]-A[0],screenY=B[1]-A[1],fall=C[1]-A[1];
 const dT=T.dT||0,depth=h*clamp(T.c||0,0,1),cold=h-depth;
 const q=fire?Math.sqrt(Math.max(0,fire.kw)/300):0,v=f.eye;
 const px=fire?clamp(fire.x,l+.1,r-.1):0;
 for(let j=0,k=0;j<H;j++){
  const v0=(j+.5)/H,up=h*(1-v0),d=up-cold,jet=Math.exp((up-h)*4);
  const htemp=dT*clamp(.5+d/.19,0,1)*(.81+.38*clamp(d/Math.max(.08,depth),0,1));
  const plume=fire&&up>=fire.z&&up<fire.head?660*q/(1+Math.pow((up-fire.z)/(.3+1.55*q),2)):0;
  const lineHeat=vapor?.(up);
  for(let i=0;i<W;i++,k+=4){
   const u=(i+.5)/W,x=l+(r-l)*u;
   if(v){
    const X=Math.floor(A[0]+screenX*u),Y=Math.floor(A[1]+screenY*u+fall*v0);
    const depth=A[2]+u*(B[2]-A[2])+v0*(C[2]-A[2])+v.offset;
    if(X<0||Y<0||X>=f.w||Y>=f.h||depth<v.Z[Y*f.w+X]-.055){buf[k+3]=0;continue}
   }
   const diff=Math.abs(x-px),center=(l+r)/2;
   let hot=vapor?lineHeat*Math.exp(-3.7*((x-center)/(r-l))**2):
    htemp*clamp(1+5*Math.min(x-front[0],front[1]-x),0,1);
   if(q>0){
    if(fire.head>=h)hot+=jet*120*q*Math.exp(-.84*diff);
    if(plume>0)hot=Math.max(hot,.59*hot+plume*Math.exp(-.5*(diff/(.152+up*.125))**2))
   }
   const col=FireLens.ramp[clamp(Math.round(20+hot),20,800)];
   buf[k]=col[0];buf[k+1]=col[1];buf[k+2]=col[2];
   buf[k+3]=Math.min(234,(v?90:144)+hot*2.6)
  }
 }
 ctx.putImageData(pix,0,0);
 g.save();g.setTransform(screenX/W,screenY/W,(C[0]-A[0])/H,fall/H,A[0],A[1]);g.drawImage(cv,0,0);g.restore()
}
function observeGas(g,f,o,G,t,m,st){
 const flow=G.flow,heat=roomView==='heat',studio=!!flow?.layerModel;
 if(!flow?.sample||roomView==='smoke')return;
 const size=clamp(f.sc*.21,Math.min(8,f.sc*.71),Math.max(12,Math.min(f.w/36,f.h/23)));
 const cam=o.cam,show=a=>studio||a.level>=m.opts.start&&a.level<=m.opts.end&&
     (cam!=='specialview'||(a.geo.l>=5.71&&a.geo.r<26.41));
 const arrow=(p,tint,spd=1)=>{
   const pts=p.map(v=>f.project(v));
   if(Math.hypot(pts[0][0]-pts.at(-1)[0],pts[0][1]-pts.at(-1)[1])<size*1.06)return;
   FireLens.arrow(g,pts,t*spd,size,tint)
 };
 for(const a of flow.bins){
  if(!a||a.jet||(a.outside&&a.k!=='outdoor')||!show(a))continue;
  const cell=a.geo,h=a.H,z=cell.z,{l,r}=cell,cy=cell.cy||0;
  const sa=studio?st.ms[a.id]:null,layer=sa?.layer||flow.sample(a,t);
  const src=studio?(G.src.z===a.id?G.src:null):a.fire;
  const start=studio?0:src?.t,lit=src&&t>=start&&!src.smokeOnly&&
    !(src.pile&&!floorGates(o,src.f)[stairFuels[src.s]]);
  const kw=lit?(studio?atSample(flow.power,t):towerFirePower(src,t)):0;
  const fire=kw>0?{x:src.p[0],z:Math.max(.02,src.p[2]-z),head:Math.min(h,src.p[2]-z+(t-start)*o.vv),kw}:null;
  const cx=clamp(fire?.x??a.entry?.[0]??(l+r)/2,l+.2,r-.2);
  const span=.35+Math.max(0,t-a.t)*o.vh;
  const front=studio?[sa.start,sa.end]:[Math.max(l,cx-span),Math.min(r,cx+span)];
  if(t<a.t||sa?.age<0)front[0]=front[1]=cx;
  const rise=a.riser?st.rise:null;
  const vapor=a.riser?(up=>rise&&rise.atHeight(z+up)>1e-7?layer.dT:0):null;
  if(heat){
    gasSlice(g,f,{...cell,h},layer,front,fire,vapor);
    continue
  }
  if(fire&&fire.head>fire.z+.31)arrow([[cx,cy,z+fire.z+.09],[cx,cy,z+fire.head-.12]]);
  if(rise){
   const x=(l+r)/2;
   let first=null,last=null;
   for(let k=0;k<=36;k++){
    const u=z+(h-.18)*k/36;
    if(rise.atHeight(u)>1e-7){first??=u;last=u}
   }
   if(last-first>.18)arrow([[x,cy,first],[x,cy,last]]);
   continue
  }
  if(layer.vol<.002||a.shaft||t<a.t||sa?.age<0)continue;
  const top=z+h-.21,base=z+layer.h;
  const feeding=!!fire||flow.links.some(e=>(e.right===a&&streamAt(e,t-e.delay)>.0001)||(e.left===a&&streamAt(e,t-e.backDelay,true)>.0001));
  for(const side of [-1,1]){
    const x=side<0?front[0]+.22:front[1]-.22;
    if((x-cx)*side<.6)continue;
    if(feeding)arrow([[cx,cy,top-.09],[cx+.17*side,cy,top],[x,cy,top]]);
    if(base+.48<top&&r-l>2.2)arrow([[x-.16*side,cy,top-.12],[x-.16*side,cy,base+.02]],'#793299',.34)
  }
 }
 // Draw only current through-flow. Upon closure, no new arrow crosses a
 // door. In-flight gas and stored energy remain in the original inventory.
 for(const e of flow.links){
  if(!e.q||t<e.t||!show(e.left)||!show(e.right))continue;
  const q=streamAt(e,t)-streamAt(e,t,true);
  if(Math.abs(q)<.00012)continue;
  const a=q>0?e.left:e.right,b=q>0?e.right:e.left;
  const vertical=studio?e.raw.kind==='v':a.level!==b.level;
  const A=a.geo,B=b.geo;
  if(heat){
   if(!vertical||studio||!a.shaft)continue;
   const temp=flow.sample(a,t).dT;
   if(temp<1)continue;
   const x=(A.l+A.r)/2,y=A.cy||0,p0=f.project([x,y,A.z+.35]),p1=f.project([x,y,B.z+.27]);
   g.save();g.strokeStyle=FireLens.color(20+temp);g.globalAlpha=.8;g.lineWidth=Math.max(2,f.sc*.52);g.beginPath();g.moveTo(...p0.slice(0,2));g.lineTo(...p1.slice(0,2));g.stroke();g.restore();continue
  }
  if(vertical){
   const x=(A.l+A.r)/2;
   arrow([[x,A.cy||0,A.z+.53],[x,A.cy||0,B.z+.27]]);
  }else{
   const side=B.l>A.l?1:-1,x=side>0?A.r:A.l,cz=studio?e.start[2]:A.z+1.98;
   const length=Math.min(1.19,(B.r-B.l)*.4,(A.r-A.l)*.4);
   arrow([[x-side*length,e.start[1],cz],[x+side*length,e.start[1],cz]])
  }
 }
}

// The NIST history supplies the heat release rate and experiment milestones,
// not a field of thermocouples. Colour visible surfaces in relative units.
function burnRelative(f,t,kw){
 const {D,O,dx,dy,Z}=f.eye,src=f.base,out=f.data.data;
 const power=Math.min(1,Math.pow(Math.max(0,kw)/9000,.32));
 const late=burnRamp(t,400,452)*(1-.8*burnRamp(t,530,1400))*(1-burnRamp(t,2100,2226));
 const reach=burnRamp(t,0,132),top=.15+.6*reach+1.54*burnRamp(t,150,450);
 for(let i=0;i<f.count;i++){
  const k=f.pixels[i],x=k%f.w,y=k/f.w|0,d=Z[k],j=k*4;
  const X=O[0]+dx[0]*x+dy[0]*y+D[0]*d,Y=O[1]+dx[1]*x+dy[1]*y+D[1]*d,Zp=O[2]+dy[2]*y+D[2]*d;
  const dist=(X-.74)**2+(Y-3.02)**2;
  const near=1/(1+dist*(6-1.85*Zp)+Math.max(0,.8-Zp)*10);
  const upper=clamp((Zp-2.28+top)/top,0,1)*reach;
  const a=clamp(power*(.18+.68*upper+.55*near)+near*.31*burnRamp(t,0,12)*(1-burnRamp(t,550,2000))+late*.53,0,1);
  const col=FireLens.ramp[20+Math.round(740*a*a)];
  for(let c=0;c<3;c++)out[j+c]=src[j+c]*.18+.82*col[c]
 }
}
function burnCurrents(f,g,t,clock,kw){
 if(t<.25||kw<.1)return;
 const size=clamp(f.sc*.11,8,24);
 const draw=(pts,color)=>FireLens.arrow(g,pts.map(f.project),clock,size,color);
 const spread=burnRamp(t,2,80),span=burnRamp(t,118,442)*(1-burnRamp(t,509,1900));
 draw([[.74,3,.91],[.74,3,Math.min(2.25,.9+t*1.5)]]);
 if(spread>.11){
  draw([[.74,3,2.24],[.56,3,2.29],[.69-2.43*spread,3,2.29]]);
  draw([[.74,3,2.23],[.8,2.68,2.27],[.82,2.59-2.49*spread,2.25]]);
  draw([[.77,3,2.24],[.79+.86*spread,3,2.25]]);
  if(span>.03)for(const x of [-1.56,1.66])draw([[x,2.65,2.16],[x,2.65,1.95-1.4*span]],'#783399')
 }
}
// Detail drawings model exposure, aperture, blade and seal travel, not
// measured temperatures throughout the duct. Preserve the thermal element's
// independent numerical reading. Never draw a through path past a shut blade.
function sectionObservation(g,p,st,t,cx,cy,plastic){
 if(roomView==='smoke')return;
 const inlet=st.extract?st.inlet:1,cut=plastic?255:cx;
 const supply=st.hot&&st.exposure>0,open=st.aperture>.01&&(!st.extract||st.fan);
 if(roomView==='convection'){
  if(supply)FireLens.arrow(g,[[152,380],[152,326],[174,plastic?302:264]],t,16);
  if(supply&&(!plastic||st.damage>.01)&&inlet>.04&&st.leftDrop<.8)
   FireLens.arrow(g,[[175,cy+20],[197,cy],[cut-16,cy]],t,15);
  if(open&&supply)FireLens.arrow(g,[[cut-10,cy-11],[cut+65,cy-11],[st.rightDrop>.6?465:588,cy-11]],t,16);
  if(st.leak>.01)FireLens.arrow(g,[[248,145],[428,145],[492,117]],t,13);
  return
 }
 const warm=st.warm,feed=warm*inlet;
 g.save();g.globalAlpha=.82;
 FireLens.spot(g,137,358,90,72,warm);
 if(st.exposure>0)FireLens.spot(g,158,305,66,75,warm*.75);
 const zone=(a,b,y,h,from,to)=>{
   const d=g.createLinearGradient(a,y,b,y);
   for(let i=0;i<=16;i++)d.addColorStop(i/16,FireLens.relative(from+(to-from)*i/16));
   g.fillStyle=d;g.fillRect(a,y,b-a,h)
 };
 const near=plastic?warm*st.damage:Math.max(feed*.75,clamp((st.sensor-20)/st.limit,0,.87));
 if(plastic||st.leftDrop<.3)zone(plastic?128+97*st.damage:174,cut-8,cy-28,56,warm*.87,near);
 const tail=st.rightDrop>.3?454:608;
 zone(cut+9,tail,cy-28,56,st.passHeat,st.exitHeat);
 if(st.gap&&!plastic)zone(257,454,139,12,warm*.8,st.gapHeat);
 g.restore()
}

// One shared selector for screen, projection and phone. Keys are stable in saved lessons.
const cutawayDeck=[
 [0,'unit','特別安全梯','M2 19h5v-4h5v-4h5V7h5M2 5h8v5M6 5v5M2 5v10'],
 [2,'stairs','室內安全梯','M2 21V3h20v18H2Zm2-4h4v-4h5V9h5V6'],
 [4,'area','面積區劃','M3 3h18v18H3zM12 3v7m0 11v-6M3 11h5m8 2h5'],
 [60,'damper','風管閘板','M9 3h6v5H9zM9 16h6v5H9zM2 8h20M2 16h20M12 8v8M7 12h-4m3-2 2 2-2 2'],
 [7,'pipeshaft','管道間','M3 7h4M3 17h4M17 7h4m-4 10h4M7 2v20m10-20v20m-5-3V5M9.5 8 12 5l2.5 3'],
 [70,'pipes','膨脹封堵','M9 2v8H2v4h7v8m6-20v8h7v4h-7v8M6 6v4m12-4v4M6 18v-4m12 4v-4M9 12h6'],
 [14,'lining','裝修與閃燃','M3 20V4h18v16M8 4v9m4-9v5M6 20h10m-4 0c-4-4 2-5 2-9 5 4 5 8 2 9']
];
const unitSeries=cutawayDeck.map(row=>row[0]);
const vesselDeck=boats.map((b,n)=>[n,'ship'+n,['分艙總覽','面積區劃','層間區劃','豎道區劃','乾艙拆層'][n],[
 'M2 12h20l-5 7H6zM6 12V7h12v5M10 7V4h4v3',
 'M2 9h20v9H2zM9 9v9m6-9v9','M3 5h18M3 12h18M3 19h18M6 5v14m12-14v14',
 'M3 5h6v14H3m18 0h-6V5h6M12 3v18','M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5'
][n]]);
let deckMode='',deckCurrent='',deckLocation='';
function syncDeck(){
 const mode=currentTab(),i=ix(),ship=mode==='ship',unit=mode==='unit',a=ship?vesselDeck:cutawayDeck;
 const item=mode==='school'?null:a.find(row=>row[0]===i),key=item?.[1]||'school';
 const guided=lessonContext();lessonTools();
 const tabTitle=mode==='school'?'16 層全棟 · '+(opt.f+1)+'F '+rnames[opt.src]:(ship?'船舶分艙 · ':'')+(item?.[2]||'主題剖面');
 const dock=$('topicDock');
 if(deckMode!==mode){
   $('work').setAttribute('data-mode',mode);
   for(const [id,name] of [['unitTab','unit'],['schoolTab','school'],['boatTab','ship']])down(id,mode===name);
   show('topicDock',!!item);
   html('topicDock',!item?'':a.map(([v,k,n,d])=>'<button data-scene="'+v+'" id="scene-'+k+'"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg><span>'+n+'</span></button>').join(''));
   deckMode=mode
 }
 if(deckCurrent!==key){
  if(item)for(const el of dock.querySelectorAll?.('button')||[])el.setAttribute('aria-pressed',String(+el.dataset.scene===i));
  $('workspace').scrollTop=0;
  if(!$('side').hidden)panel(false);
  $('notes').open=false;
  deckCurrent=key
 }
 $('mast').setAttribute('data-current',tabTitle);
 $('gateBar').setAttribute('data-guided',guided?'yes':'no');
 show('number',mode==='school');show('pickNotice',picking);
 show('readBar',!(opt.section||liningPair()));
 show('physics',unit&&!opt.section&&!liningPair());
 $('work').setAttribute('data-detail',opt.cam==='specialview'?'yes':'no');
 $('work').setAttribute('data-study',unit&&!opt.section&&!liningPair()?'yes':'no');
 show('arrivalLabels',mode==='school'&&!opt.line&&opt.cam==='main');
 down('arrivalLabels',!!opt.showArrivalTimes);
 if(mode==='school')show('doorSelection',opt.cam==='specialview'&&!duo);
 if(mode!=='school')show('doorSelection',false);
 $('shortStatus').disabled=mode!=='school';
 $('shortStatus').title=mode==='school'?'查看逐層到達時間':'';

 show('gateUndo',canTouchGate()&&!guided);
 if(ship)put('shortStatus',duo?'':!isFlooding(opt)?'乾艙':'進水 '+(panes[0].m.opts.affected||[]).length+' / 12 艙');
 else if(unit||displayOnly())put('shortStatus','');
 if(ship&&duo)show('readBar',false);
 // URL describes the scene only. A classroom demonstration does not create a history entry for every control.
 const outlet=mode==='school'&&opt.cam==='balcony'&&opt.src==='outdoor'&&opt.lesson===9;
 const landing=mode==='school'&&opt.cam==='stairs'&&opt.lesson===7&&opt.f===3&&opt.src==='read'&&!opt.steps?.length&&floorMask(opt,'safe')===8;
 const shaft=mode==='school'&&opt.lesson===6&&opt.src==='hall';
 const id=liningPair()?({smoke:'lining',convection:'convection',heat:'temperature'})[roomView]:opt.section==='air'&&opt.smokeDuct?'exhaust':guided?lessons.find(v=>v[3]===guided.stops)?.[0]||key:comparingLandings()?(opt.closureLesson?'closure':'compare'):outlet?(floorGates(opt,opt.f).stairBlock?'blocked':'outlet'):landing?(floorGates(opt,opt.f).fuelSafe?'clutter':'clear'):shaft?'shaft':key;
 const routeID=id+'|'+roomView;
 if(routeID!==deckLocation&&typeof window.history?.replaceState==='function'&&/^https?:$/.test(location.protocol)){
   const url=new URL(location.href);
   FireLens.route(url,roomView,liningPair()||ship);
   if(id==='school')url.searchParams.delete('demo');else url.searchParams.set('demo',id);
   if(url.href!==location.href)window.history.replaceState(window.history.state,'',url.href);
 }
 deckLocation=routeID
}
$('topicDock').onclick=e=>{
 const node=e.target.closest('button[data-scene]');if(!node)return;
 const n=Number(node.dataset.scene);if(ix()===n)return;
 if(isBoat())navigate(n);else switchTopic(n)
};
tap('shortStatus',()=>{if(!inStudio()&&!isBoat())timings()});
tap('arrivalLabels',()=>{
 if(inStudio()||isBoat()||!panes[0])return;
 opt.showArrivalTimes=!opt.showArrivalTimes;
 panes[0].o.showArrivalTimes=opt.showArrivalTimes;
 down('arrivalLabels',opt.showArrivalTimes);request()
});
function openEntry(key){
 if(key==='fire'){burnLesson.enter();return}
 if(burnLesson.active)burnLesson.leave();
 if(key==='outside')key='unit';
 if(['lining','convection','temperature'].includes(key)){roomView=key==='lining'?'smoke':key==='temperature'?'heat':'convection';key='lining'}
 if(key==='damper'||key==='exhaust'){ductChoice=key==='exhaust'?'extract':'ac';key='damper'}
 const room=cutawayDeck.find(r=>r[1]===key),boat=vesselDeck.find(r=>r[1]===key);
 if(room)switchTopic(room[0]);
 else if(boat)loadScenario(newBoat(boat[0]));
 else if(key==='clutter'||key==='clear'||key==='compare'||key==='closure'){
  const s={...initial(7),f:3,cam:'stairs',line:false,scope:'fire',rate:key==='closure'?1:2,time:key==='closure'?90:103};
  const first=1<<s.f;
  setFloorMask(s,'safe',first);setFloorMask(s,'fuelSafe',key==='clear'?0:first|(first<<1)|(first<<2));
  if(key==='compare'||key==='closure'){
   const other={...s};
   if(key==='closure'){
    // Same fuel on both sides. Only the right door closes while the smoke jet is crossing the doorway.
    setFloorMask(other,'safe',0);
    other.steps=[[0,portalCode(s),'初始分隔'],[90,portalCode(other),'4F 室內安全梯門　關閉']];
    s.closureLesson=true
   }else setFloorMask(other,'fuelSafe',0);
   s.alt=copyParts(other);s.landingPair=true
  }
  loadScenario(s)
 }
 else if(key==='shaft')loadScenario({...initial(6),f:3,cam:'main',line:false,scope:'pair',targetFloor:4,time:86,rate:2});
 else if(key==='outlet'||key==='blocked'){
  const demo={...initial(9),src:'outdoor',cam:'balcony',line:false,time:12,rate:1,scope:'fire',defects:{fuelOutdoor:true},gateRows:{fuelOutdoor:8}};
  if(key==='blocked')demo.defects.stairBlock=true;
  loadScenario(demo)
 }
 else if(lessons.some(x=>x[0]===key))startDemo(key);
 else {
  loadScenario(key==='upstairs'?{...startSchool(),src:'office',defects:{window:true},gateRows:undefined,scope:'pair',targetFloor:4}:startSchool());
  if(key==='spread'||key==='upstairs'){
   const list=panes[0].G.flow?.roomHeat?.spread||[];
   const a=key==='spread'?list[0]:list.find(s=>s.f>opt.f);
   if(a)atTime(a.t+(key==='spread'?16:30))
  }
 }
}

// NIST Fire Calorimetry Database – Flashover Room, Test 1. 1 Hz HRR in kW,
// t=0 through fire out. Negative instrument noise clipped to zero.
// https://www.nist.gov/fcd-s3?path=/HRR/ASSET_FILES/FlashoverRoom/data/1583848154_Test_1.csv
const fireHistoryKW=[2.03,0.62,0,0,0,0,2.54,0,0,0,1.42,0,0,0,0,0,0,6.4,2.15,0,0,0,0,0,2.27,2.5,0,0,0,0,3.29,0,0.13,0,0,2.84,7.47,9.62,6.92,6.47,6.32,11.12,10.49,13.36,10.73,22.63,16.59,22.51,26.85,22.71,24.49,32.42,29.7,35.28,39.15,39.79,35.13,44.46,38.2,39.68,34.88,35.99,36.72,44.18,37.55,33.09,33.41,39.58,30.9,27.23,35.43,31.59,43.04,41.92,43.39,39.71,52.33,49.59,56.94,48.68,40.5,33.62,42.64,49.08,64.62,62.29,67.62,75.08,62.65,60.77,65.16,67.31,68.27,72.61,69.29,72.24,84.06,84.66,89.15,86.88,94.7,96.61,94.88,95.13,97.98,106.67,98.05,103.71,115.34,119.09,132.96,143.89,148.16,150.6,145.22,150.01,148.2,148.03,162.47,177.08,188.76,188.58,196.49,217.92,210.36,215.48,210.03,218.82,211.46,215.5,212.21,214.02,220.61,233.75,236.09,239.99,240.61,243.66,242.01,236.02,241.41,237.05,243.74,245.55,254.25,265.5,269.46,274.39,280.93,295.76,308.55,311.15,314.47,304.82,304.59,304.11,313.19,321.31,325.41,318.55,314.87,301.83,307.56,304.37,302.77,297.8,296.99,287.44,280.84,284.17,281.51,281.93,282.1,277.95,277.47,277.41,276.18,277.5,269.23,275.99,267.55,269.82,269.19,278.13,278.25,276.88,272.62,270.35,261.89,265.66,266.68,279.7,277.58,287.81,289.69,293.93,300.2,304.7,302.63,284.12,296.78,298.87,303.81,305.15,303.32,310.82,315.44,326.57,334.28,344.84,334.71,334.63,334.72,332.81,343.13,337.98,341.32,357.58,376.13,387.08,381.82,374.2,367.36,355.28,346.16,341.14,346.82,343.89,353.96,350.74,350.73,351.88,329.91,338.0,339.18,353.97,360.9,357.44,356.04,350.23,362.1,343.12,343.26,335.3,332.92,338.16,343.44,358.34,363.46,373.63,372.47,371.47,355.65,348.26,354.63,349.17,347.87,341.14,335.7,335.3,334.33,323.48,331.3,334.94,340.86,343.2,350.36,352.06,353.74,355.64,352.18,348.05,343.14,345.69,345.05,349.88,345.32,354.14,353.6,359.51,370.21,374.3,378.15,386.3,390.81,403.04,405.95,413.3,427.45,432.68,440.07,462.88,471.28,475.7,478.69,475.78,473.2,467.51,468.95,469.88,491.63,516.59,544.58,562.62,573.94,577.33,576.03,580.28,590.8,590.62,580.2,573.22,556.77,542.18,550.36,554.59,570.0,566.83,562.6,559.61,554.1,546.76,554.53,580.96,602.78,618.96,630.34,640.98,645.61,658.77,677.58,703.28,736.93,749.5,762.41,757.85,749.85,745.68,746.03,753.49,766.73,778.76,794.13,804.8,810.34,812.48,800.24,799.26,782.15,783.21,759.64,735.21,743.33,742.76,748.05,764.17,760.41,764.21,761.94,767.25,773.43,784.02,776.89,778.97,787.12,783.11,800.77,812.22,815.68,822.08,817.87,834.54,869.24,893.93,920.25,945.26,972.63,1009.5,1058.0,1129.5,1196.3,1245.0,1286.0,1326.9,1377.4,1429.9,1457.9,1484.1,1469.8,1437.1,1424.1,1405.7,1405.7,1402.8,1403.2,1417.9,1466.7,1530.2,1609.3,1729.9,1860.6,2014.3,2161.7,2309.0,2452.6,2587.2,2692.6,2767.6,2859.1,2974.5,3094.1,3224.4,3377.2,3479.9,3605.6,3760.6,4076.9,4506.3,5028.4,5580.2,6092.4,6444.0,6661.1,6813.2,6899.1,6942.4,6924.2,6879.8,6790.4,6648.2,6508.0,6427.6,6415.6,6426.9,6465.1,6535.7,6648.4,6776.6,6856.2,6913.7,6952.5,6972.4,7024.8,7058.7,7111.2,7167.0,7296.8,7469.0,7716.4,7965.4,8243.8,8503.5,8670.7,8831.8,8989.3,9099.1,9168.6,9178.2,9135.0,8999.9,8795.7,8506.1,8227.1,7927.4,7706.1,7532.1,7328.0,7107.9,6987.5,6922.9,6836.0,6757.3,6690.1,6690.1,6683.4,6703.9,6749.6,6801.1,6801.8,6798.5,6750.7,6686.1,6583.9,6437.6,6291.6,6172.9,6103.2,6047.0,6031.2,6019.6,6039.1,6080.5,6117.2,6141.6,6180.1,6192.7,6154.6,6078.0,5983.9,5928.8,5884.3,5854.4,5834.1,5805.7,5763.1,5711.9,5672.6,5691.8,5720.4,5738.8,5767.7,5761.8,5726.2,5664.7,5581.2,5492.0,5390.6,5268.9,5132.8,5037.8,4996.9,5000.6,5033.2,5083.5,5105.2,5114.6,5128.7,5131.1,5134.8,5126.9,5085.8,5045.8,4997.9,4940.9,4914.6,4895.1,4890.6,4889.8,4902.6,4912.3,4920.7,4931.8,4937.8,4954.3,4975.5,4966.9,4901.6,4822.5,4722.9,4646.5,4565.6,4505.8,4497.8,4514.9,4540.4,4576.8,4624.3,4667.6,4697.3,4720.5,4725.6,4714.8,4698.4,4683.6,4679.7,4625.2,4572.6,4528.1,4489.6,4482.5,4470.8,4447.0,4412.4,4358.8,4337.4,4311.9,4291.1,4275.1,4267.3,4235.7,4211.7,4178.0,4157.6,4149.0,4117.0,4069.0,4013.0,3971.4,3963.6,4004.2,4062.9,4101.5,4146.5,4210.9,4245.4,4267.1,4246.4,4226.1,4223.1,4177.0,4128.4,4063.5,4025.6,3996.9,3974.7,3957.4,3931.7,3932.4,3923.2,3920.2,3889.1,3875.3,3887.4,3926.4,3968.7,4000.3,4015.7,4005.0,4031.8,4027.9,4017.6,3979.2,3939.5,3927.4,3938.6,4000.1,4035.7,4056.1,4060.7,4050.6,4036.4,4022.0,4017.7,4008.6,3986.3,3949.9,3926.0,3922.7,3906.3,3913.8,3907.9,3903.7,3881.1,3829.6,3762.0,3711.2,3655.4,3593.6,3548.1,3504.7,3484.4,3469.1,3449.2,3443.4,3442.1,3444.3,3440.0,3423.1,3411.8,3420.6,3427.3,3426.6,3410.0,3399.3,3380.5,3343.5,3301.6,3260.9,3207.7,3142.1,3068.0,3006.4,2981.8,2971.3,2991.3,2987.6,3015.2,3043.8,3035.7,3012.4,2971.6,2920.8,2867.1,2824.4,2791.1,2771.4,2745.0,2718.5,2692.7,2662.8,2633.8,2627.7,2635.3,2660.2,2673.7,2667.7,2641.8,2614.1,2589.0,2550.6,2519.0,2506.4,2502.6,2505.4,2501.2,2489.9,2470.0,2432.3,2399.4,2365.8,2341.7,2329.9,2310.2,2276.2,2246.8,2221.2,2182.2,2169.8,2169.6,2160.2,2150.3,2125.3,2099.3,2077.8,2074.6,2070.0,2066.8,2056.1,2046.9,2048.6,2038.2,2040.1,2049.9,2066.8,2059.9,2046.0,1996.9,1960.8,1933.1,1916.3,1901.1,1904.8,1907.6,1917.3,1927.2,1910.9,1893.0,1867.2,1841.3,1813.5,1776.3,1755.9,1761.7,1768.0,1776.3,1780.2,1759.5,1737.9,1722.6,1740.9,1756.2,1771.4,1769.1,1767.9,1764.3,1754.9,1743.9,1749.6,1747.9,1724.8,1715.3,1703.3,1687.6,1682.0,1667.0,1641.6,1612.5,1586.6,1571.2,1555.0,1545.9,1536.8,1542.5,1544.2,1558.2,1569.0,1578.3,1585.1,1568.6,1556.6,1552.4,1557.9,1562.9,1563.4,1552.5,1546.2,1524.5,1501.4,1482.8,1465.2,1445.7,1424.2,1398.7,1402.8,1416.9,1424.9,1434.2,1426.9,1409.0,1392.1,1379.1,1374.4,1375.2,1378.6,1379.8,1383.0,1382.5,1382.7,1363.7,1379.7,1379.0,1383.0,1358.7,1326.8,1314.4,1299.2,1303.2,1300.7,1301.4,1289.0,1306.0,1317.8,1337.8,1334.8,1330.0,1339.0,1362.4,1369.3,1363.8,1338.5,1318.2,1285.2,1272.3,1260.0,1255.7,1258.8,1249.7,1229.2,1199.9,1203.4,1201.2,1215.5,1216.5,1237.9,1244.8,1234.8,1228.8,1223.8,1209.4,1206.8,1216.0,1235.0,1238.0,1241.7,1246.0,1232.2,1219.4,1187.9,1176.8,1181.2,1194.4,1203.5,1198.3,1191.7,1186.6,1177.8,1170.6,1155.8,1151.7,1162.4,1181.1,1179.6,1182.2,1188.0,1171.1,1147.8,1122.0,1121.4,1125.5,1126.8,1137.2,1144.2,1146.8,1132.1,1127.0,1118.7,1120.4,1117.6,1118.8,1110.6,1101.3,1079.8,1059.7,1048.2,1069.4,1085.9,1094.4,1088.5,1089.6,1081.4,1066.3,1053.3,1053.7,1056.1,1065.8,1077.0,1079.0,1076.3,1076.8,1073.6,1070.7,1067.4,1077.5,1082.0,1087.9,1070.3,1056.9,1039.9,1037.9,1042.1,1040.3,1033.7,1010.9,996.47,999.14,991.13,993.07,990.13,994.5,999.74,1004.2,1003.7,1004.1,997.61,1005.8,1005.0,1005.0,975.54,955.94,941.3,939.87,958.24,966.17,968.15,964.43,966.32,948.84,937.27,922.43,932.75,924.03,917.61,916.21,900.01,891.98,888.19,894.74,892.91,915.57,928.11,933.58,919.22,917.57,912.81,903.26,911.17,908.98,907.59,906.78,908.6,896.53,891.48,872.36,857.26,840.64,844.77,846.25,860.36,863.94,864.87,863.02,864.28,861.21,857.84,862.17,869.82,882.51,879.05,871.9,859.2,843.69,824.84,829.56,843.88,841.55,831.92,838.86,851.68,865.77,859.9,852.94,844.47,838.36,832.99,814.13,811.14,823.2,823.51,838.36,843.88,847.16,834.54,837.37,846.27,834.4,821.26,809.48,818.52,813.25,820.61,816.04,832.12,835.6,837.46,826.75,818.91,805.99,804.28,804.01,801.29,792.24,779.01,778.98,777.57,793.56,811.77,822.91,827.28,827.3,818.83,811.53,794.26,789.23,779.17,774.3,783.0,797.59,799.29,795.08,782.97,781.96,776.07,774.6,769.87,777.9,780.88,796.18,797.73,809.45,807.15,807.63,801.23,788.82,774.78,770.77,757.65,755.53,762.29,770.78,782.51,791.82,783.94,772.66,781.99,787.89,786.34,779.35,769.71,762.96,756.4,746.76,740.09,731.49,729.63,736.41,739.62,741.98,752.42,764.69,767.87,783.75,783.45,781.28,781.52,769.06,767.63,767.06,760.65,749.62,737.05,737.44,728.84,730.47,734.49,741.32,752.08,758.47,760.7,771.18,772.05,767.25,759.36,768.5,776.51,778.98,779.9,780.02,757.39,757.68,749.99,750.27,751.44,750.14,746.24,739.74,735.9,733.21,734.87,742.26,745.94,734.61,721.24,716.86,710.09,699.84,710.36,711.81,722.22,734.51,736.55,736.02,727.76,713.12,711.58,701.59,700.77,702.25,700.25,715.51,711.36,706.04,692.67,690.2,687.37,670.66,678.9,674.11,687.73,691.74,696.26,703.29,706.53,703.04,701.67,695.33,691.0,686.32,684.01,681.94,683.74,686.75,680.77,685.51,682.04,685.8,697.89,706.23,710.43,693.43,684.13,661.0,657.14,657.14,662.73,671.69,673.98,669.83,677.17,670.54,674.97,686.52,705.29,697.68,684.39,674.87,673.02,682.84,681.14,670.69,658.13,658.39,656.12,648.53,641.58,630.5,640.96,659.69,662.01,665.89,659.53,659.78,643.54,634.2,636.34,641.13,647.39,651.89,657.71,666.51,671.54,681.63,671.49,657.37,649.81,638.1,649.17,641.46,653.2,661.52,661.28,647.68,646.49,652.03,653.42,639.47,629.9,626.03,633.52,647.34,663.72,664.28,653.55,633.7,622.97,633.58,649.69,669.21,684.92,683.05,681.96,656.16,634.68,631.41,624.21,619.21,617.17,617.07,615.74,613.62,610.93,615.26,634.94,639.37,651.16,643.66,651.95,653.93,645.71,633.32,627.46,619.08,618.88,617.28,621.19,625.12,630.26,639.46,643.46,639.28,625.2,616.94,614.15,613.53,617.54,618.52,624.78,629.09,617.08,614.93,615.92,619.39,625.83,629.33,628.59,637.28,630.63,628.73,624.14,618.41,623.0,625.11,636.48,635.82,630.37,627.98,609.83,610.78,618.0,627.24,617.32,602.68,604.2,604.31,608.42,608.49,594.46,596.57,613.66,601.44,608.99,619.06,615.74,620.01,617.84,616.16,619.54,611.37,602.08,597.14,594.52,589.08,591.15,599.22,600.85,608.09,607.83,590.24,589.68,578.04,574.49,572.82,587.9,589.99,588.95,594.26,601.37,608.7,591.43,592.76,591.4,586.89,585.34,577.98,577.35,578.52,583.38,586.86,589.09,587.35,585.0,590.06,584.15,585.57,577.05,553.9,549.6,549.9,559.21,562.82,570.0,570.93,563.47,573.8,577.38,577.92,575.1,566.26,537.43,527.35,520.16,524.08,524.23,531.83,536.85,537.66,545.23,546.1,536.18,545.93,535.37,533.02,537.19,544.27,544.73,545.16,542.84,531.31,525.52,517.96,502.38,502.93,510.24,516.86,522.76,535.39,521.58,525.74,531.41,534.67,544.52,550.21,541.6,542.07,532.53,526.51,515.54,512.61,507.17,511.68,516.61,503.86,498.43,497.54,499.93,505.49,508.19,514.16,513.26,509.38,501.73,501.83,500.57,502.37,500.47,511.88,506.16,513.09,514.28,515.48,511.59,501.71,498.25,506.24,496.13,506.76,507.3,507.4,511.22,508.23,510.54,514.05,521.05,521.08,505.51,492.18,486.69,482.23,483.46,491.32,494.61,492.58,502.16,496.21,491.99,473.75,481.15,492.88,496.4,492.31,488.44,491.85,485.29,491.21,481.84,482.94,482.86,478.39,476.4,473.55,476.33,469.73,484.87,495.27,489.6,483.8,467.24,465.01,468.59,463.03,462.94,453.64,443.36,447.77,456.2,474.12,491.37,479.99,482.15,466.88,467.28,466.62,467.09,465.7,453.87,448.61,453.04,443.8,447.8,457.08,457.42,450.54,454.08,444.05,432.91,433.92,436.7,441.96,449.9,451.82,465.59,470.04,466.38,467.45,464.23,459.38,466.5,460.52,452.98,443.51,429.48,421.33,418.62,418.15,418.47,420.21,424.31,420.46,417.7,424.9,428.34,433.01,441.63,439.63,441.24,433.17,434.04,438.4,435.56,444.06,435.8,431.47,437.4,425.13,421.35,407.85,414.9,425.8,424.57,420.87,410.34,410.56,410.16,423.75,432.02,428.11,429.39,420.88,411.39,409.5,410.7,405.85,410.48,416.14,421.88,415.74,411.9,403.36,398.29,399.67,410.4,415.88,423.44,426.63,425.24,429.7,423.85,420.48,418.71,399.95,401.72,391.73,380.86,382.62,383.23,386.13,402.07,407.43,403.78,394.29,393.96,395.95,404.6,411.79,402.54,407.45,414.0,407.7,404.21,388.89,386.93,385.57,382.86,378.61,379.94,385.15,383.69,375.55,368.1,363.61,377.08,359.83,374.2,360.47,349.86,348.0,343.76,356.28,366.29,386.49,406.11,415.43,409.66,396.92,383.16,374.48,369.41,371.73,364.87,364.68,373.89,364.3,369.54,373.52,373.83,375.98,354.49,349.55,352.44,348.01,360.28,367.23,374.11,375.84,372.75,356.07,351.34,343.54,342.36,348.99,353.66,358.77,359.03,360.34,365.91,357.85,354.96,351.85,344.04,334.16,329.05,332.59,329.96,331.7,337.47,336.03,341.77,342.13,335.08,330.02,336.29,339.41,343.32,353.14,358.74,351.22,348.16,350.91,341.09,345.17,343.37,343.4,351.0,352.71,350.08,352.99,344.21,350.52,341.54,333.47,322.59,313.7,317.06,314.31,325.14,339.12,343.89,338.92,341.35,345.54,354.37,355.29,355.41,354.5,344.2,339.32,338.66,332.52,333.74,329.52,323.6,323.96,323.04,307.58,306.12,296.2,310.03,308.53,327.71,325.02,333.53,319.08,312.28,312.75,309.93,315.92,314.39,317.25,311.84,305.54,312.23,312.44,309.11,302.4,307.49,312.07,315.52,316.61,332.71,327.15,320.63,324.95,328.4,322.64,319.93,301.51,301.62,298.75,306.49,308.47,317.69,311.04,309.83,309.78,312.9,311.28,302.6,303.52,307.17,310.74,316.89,317.91,319.11,328.48,327.03,326.0,332.59,327.65,330.53,319.93,313.4,310.89,297.74,308.09,299.2,291.49,297.32,306.61,303.03,300.69,298.93,305.17,301.33,290.35,289.44,290.79,288.03,290.68,295.5,296.78,297.48,301.49,300.99,299.88,302.17,304.32,304.59,303.85,305.24,301.2,308.04,307.38,302.81,303.71,308.35,302.9,301.25,295.89,289.44,290.55,287.23,286.85,282.76,283.68,288.61,295.97,286.01,283.89,288.38,289.94,296.27,305.21,305.58,298.72,301.79,280.31,275.92,271.17,280.3,276.44,266.73,278.61,280.71,286.15,290.43,296.38,289.58,283.45,275.97,283.08,285.0,290.69,294.3,283.79,277.29,273.66,267.82,267.97,279.15,279.9,288.59,287.3,281.82,285.75,281.37,286.27,289.71,288.18,274.89,276.88,267.45,264.2,264.76,278.38,276.66,283.86,281.02,287.17,289.13,272.8,269.77,269.04,264.62,263.26,267.56,269.15,270.86,280.65,279.17,282.2,292.11,288.02,274.88,270.9,254.35,250.24,244.6,248.32,253.62,250.47,248.13,252.67,257.14,265.59,272.37,271.1,264.13,258.09,259.32,260.8,265.49,270.27,267.29,263.36,266.58,267.4,264.76,269.27,267.78,260.09,266.61,260.64,259.03,258.96,256.73,266.36,273.6,270.18,271.77,267.17,267.91,269.25,267.58,257.52,254.51,260.69,252.56,253.72,257.75,267.09,267.22,271.23,272.07,270.03,267.5,265.78,263.98,263.64,250.42,251.19,241.41,244.98,246.48,257.47,263.66,261.93,259.1,266.94,264.42,265.91,259.67,262.5,260.31,254.63,251.83,252.08,255.33,250.87,239.81,245.58,248.0,249.65,258.92,263.96,266.03,261.53,260.04,252.24,248.86,266.54,260.26,254.38,249.06,242.61,240.76,250.41,248.95,246.12,252.92,258.9,260.96,257.16,259.99,249.67,254.18,254.64,261.33,257.73,257.85,252.27,247.94,243.81,242.8,238.87,238.14,231.03,239.46,237.18,245.61,247.06,242.07,248.28,243.08,243.51,248.27,247.31,244.94,246.94,254.16,255.84,247.01,252.84,250.12,246.33,251.39,243.18,243.61,235.16,231.55,236.28,229.9,229.49,243.16,244.18,246.18,242.37,245.01,250.3,255.99,260.87,256.37,238.69,221.4,225.36,236.4,232.63,231.34,239.09,245.68,250.38,251.08,252.42,253.07,245.0,244.56,246.15,244.4,243.16,245.83,237.32,220.45,228.55,231.51,226.14,232.4,232.38,225.57,228.27,221.13,224.11,224.07,231.11,227.76,232.47,234.46,239.37,236.1,244.85,234.11,237.38,244.03,239.86,236.54,232.45,222.07,228.08,225.79,221.63,231.2,229.83,227.31,221.98,227.54,224.26,223.98,215.62,216.51,207.09,219.8,224.12,227.99,230.0,228.36,230.7,235.13,226.26,225.81,225.56,226.02,232.47,230.09,213.42,226.26,222.5,223.97,233.33,235.54,234.52,239.47,250.88,261.1,265.44,265.92,254.73,255.71,252.66,252.03,248.32,240.62,234.18,218.22,210.8,197.05,186.31,183.44,167.45,162.9,163.59,156.93,171.92,172.27,176.85,188.84,187.48,198.92,192.81,180.21,181.22,174.17,169.91,170.99,161.03,167.39,164.44,158.44,158.44,155.54,154.56,150.06,140.9,135.49,132.04,122.42,118.5,112.76,102.2,94.6,92.3,91.18,78.75,82.62,77.52,73.05,76.41,78.06,83.79,89.85,85.24,86.26,79.08,76.87,72.32,76.48,75.94,81.2,81.49,82.01,77.42,76.74,73.91,73.85,84.8,84.28,82.54,83.74,79.64,80.64,71.68,74.01,68.84,59.97,63.62,59.47,54.32,53.86,49.55,49.97,52.76,56.1,61.43,51.87,54.63,55.3,51.95,41.31,51.59,51.52,42.94];

// Living-room layout in metres, referenced to NIST TN 2129, figs. 6–7.
// The finishes, ornaments and two post-fire shapes are illustrative.
function burnFurniture(t=0) {
 const v=[], PI=Math.PI, {cos,sin}=Math, damaged=t>=480, collapsed=t>=580;
 const tri=(a,b,c,k)=>v.push(...a,...b,...c,k);
 function quad(a,b,c,d,k){tri(a,b,c,k);tri(c,d,a,k)}
 const wood=0xb57b52, oak=0xd49b67, dark=0x694636, blue=0x263e54, brass=0xc69452;
 const ink=0x282729, char=0x3c3533, ash=0x645954;
 // Place a mesh in a local coordinate frame. Negative Y is the front.
 let frame=(x,y,z)=>[x,y,z];
 function local(x,y,z,yaw,fn,pitch=0,roll=0) {
   const old=frame, a=cos(yaw),b=sin(yaw), c=cos(pitch),d=sin(pitch),e=cos(roll),f=sin(roll);
   frame=(u,w,h)=>{
     const U=u*e+h*f,H=h*e-u*f,W=c*w-d*H;
     return old(x+U*a-W*b,y+U*b+W*a,z+d*w+c*H)
   };
   fn();frame=old;
 }
 function loft(rings,k){
   let r=rings[0], s=rings[rings.length-1],n=r.length;
   for(let j=1;j<n-1;j++) {tri(r[0],r[j+1],r[j],k);tri(s[0],s[j],s[j+1],k)}
   for(let i=1;i<rings.length;i++){
     r=rings[i-1];s=rings[i];
     for(let j=0;j<n;j++){let l=(j+1)%n;quad(r[j],r[l],s[l],s[j],k)}
   }
 }
 function box(x,y,z,w,l,h,k,r=0){
   const a=w/2,b=l/2,c=h/2;
   if(!r){
     loft([-c,c].map(d=>[frame(x-a,y-b,z+d),frame(x+a,y-b,z+d),frame(x+a,y+b,z+d),frame(x-a,y+b,z+d)]),k);
     return
   }
   r=Math.min(r,a*.97,b*.97,c*.97);
   const rings=[];
   for(const dir of [-1,1])for(const m of (dir<0?[1,.70,0]:[0,.7,1])){
     const row=[], R=r*Math.sqrt(1-.995*m*m),Z=z+dir*(c-r+m*r);
     for(let q=0;q<4;q++)for(let j=0;j<=2;j++){
       const angle=PI*(q/2+j/4);
       row.push(frame(x+(q===0||q===3?a-r:r-a)+R*cos(angle),y+(q<2?b-r:r-b)+R*sin(angle),Z))
     }
     rings.push(row)
   }
   loft(rings,k)
 }
 function lathe(x,y,z,profile,k,n=16){
   loft(profile.map(([h,r])=>Array.from({length:n},(_,i)=>frame(x+r*cos(i*2*PI/n),y+r*sin(i*2*PI/n),z+h))),k)
 }
 function angled(x,y,z,w,l,h,k,r,yaw,pitch=0,roll=0){
   local(x,y,z,yaw,()=>box(0,0,0,w,l,h,k,r),pitch,roll)
 }
 const signs=[-1,1];
 // Sectional with a continuous chaise, separate back pillows and two loose throws.
 if(!damaged){
   for(const x of [-1.68,-.66,.83])for(const y of [2.84,3.52])box(x,y,.057,.085,.085,.114,dark);
   for(const x of [-1.53,-.8])box(x,2.13,.057,.085,.085,.114,dark);
   box(-.415,3.19,.185,2.77,.90,.21,0x42586c,.045);
   box(-1.17,2.40,.185,.91,.74,.21,0x42586c,.038);
   box(-.415,3.56,.56,2.72,.175,.62,0x485d71,.05);
   for(const x of [-1.708,.878])box(x,3.155,.425,.196,.85,.355,0x526b82,.052);
   for(const [i,cx] of [-1.166,-.33,.406].entries()){
     const width=i===0?.884:.722;
     box(cx,i?3.115:2.765,.357,width,i?.792:1.49,.173,i===1?0x6d8598:0x71899d,.063);
     angled(cx,3.408,.68,width,.232,.533,i===1?0x617b92:0x637d96,.098,0,-.16);
   }
   for(const side of signs) {
     const x=side<0?-1.467:.735;
     local(x,3.093,.69,-side*.27,()=>{
       box(0,0,0,.446,.205,.458,0xe2a335,.10);
       // Slightly raised centre and pinched corners.
       box(0,-.027,0,.374,.204,.386,0xeab246,.101);
       for(const h of signs)for(const j of signs)
         angled(.175*j,0,.182*h,.108,.078,.10,0xe2a335,.032,0,0,j*h*.13);
     },-.24,side*.18)
   }
 } else {
   // Exposed rails, broken-down seat pads and irregular charred remnants.
   const s=collapsed?.62:1;
   box(-.415,3.18,.079,2.76,.87,.15,ink,.025);
   box(-1.17,2.397,.079,.9,.73,.15,ink,.023);
   for(const x of [-1.70,.865])box(x,3.18,.12,.18,.87,.235,char,.038);
   for(let i=0;i<12;i++){
     const x=-1.55+.202*i, y=i<4?2.75:3.12;
     box(x,y,.165,.105,i<4?1.39:.696,.035,ash);
     angled(x,3.442,.17+.082*s,.217,.19,(.188+.14*Math.abs(sin(i*1.4)))*s,char,.03,0,-.33+.2*sin(i),.07*cos(i));
     for(let j=0;j<(i<4?5:3);j++) {
       const h=s*(.048+.055*(1+sin(22*i-3*j))*.5);
       angled(x,3.285-.268*j,.16+h/2,.218,.276,h,[ink,char,0x514743][(i*3+j*7)%3],.024,.085*sin(i+j),.1*sin(i+2*j))
     }
   }
 }
 // Poster: painted strata, a setting sun and a succession of ridgelines.
 function picture(x,y,z,angle,scale){
   local(x,y,z,angle,()=>{
     const s=scale;
     box(0,0,0,1.32*s,.042,.584*s,0x523d32);
     box(0,-.024,0,1.275*s,.012,.54*s,0xf8efe0);
     box(0,-.032,0,1.18*s,.008,.444*s,0xd9e4df);
     const p=(a,h,d)=>frame(a*s,-.038-d*.002,h*s);
     for(let i=0;i<24;i++){
       let pt=j=>p(.255+.091*cos(j*PI/12),.091+.091*sin(j*PI/12),0);
       tri(p(.255,.091,0),pt(i),pt(i+1),0xde8c51)
     }
     const layers=[
       [0x92b4b5,[-.005,.085,.02,.119,.156,.065,.095,.037,.026,.038,-.013,.054,.095]],
       [0x57858d,[.083,.044,-.012,.022,-.009,-.047,.024,-.012,-.047,-.03,.03,.057,.076]],
       [0x345d70,[.019,-.035,-.089,-.107,-.13,-.099,-.117,-.076,-.109,-.077,-.02,.007,.038]],
       [0x233e54,[-.085,-.10,-.122,-.142,-.168,-.159,-.181,-.169,-.143,-.137,-.095,-.114,-.065]]
     ];
     layers.forEach(([k,H],i)=>{
       for(let j=0;j<12;j++){
         const a=-.59+j*1.18/12,b=a+1.18/12,d=i+1;
         quad(p(a,-.222,d),p(b,-.222,d),p(b,H[j+1],d),p(a,H[j],d),k)
       }
     })
   })
 }
 if(!damaged){
   picture(-.432,3.671,1.59,0,1.04);
   picture(1.818,2.55,1.59,-PI/2,.53);
 }else if(!collapsed)box(-.432,3.671,1.59,1.37,.035,.61,char);
 function debris(x,y,w,l,n){
   for(let i=1;i<=n;i++){
     const a=(i*.618)%1-.5,b=(i*.379)%1-.5;
     angled(x+w*a,y+l*b,.033+.007*(i%4),.052+.06*(i%3),.087,.04,[char,ink,ash,0x453830][i%4],0,5*i,.08,.083)
   }
 }
 // Coffee table and the side table.
 function table(x,y,w,l,h){
   local(x,y,0,0,()=>{
     if(collapsed){
       for(let i=0;i<4;i++)angled(0,l*(i-1.5)/4,.073+.012*i,w,.12,.04,i%2?char:ink,0,.065*sin(5*i),.14,.08*cos(i));
       debris(0,0,w-.08,l-.06,13);
       return
     }
     for(let i of signs)for(let j of signs)
       box(i*(w/2-.048),j*(l/2-.048),h/2-.022,.052,.052,h-.044,dark);
     box(0,0,h-.064,w-.054,l-.053,.062,wood);
     box(0,0,h-.024,w,l,.048,oak,.011)
   })
 }
 table(.10,2.1,.90,.56,.4);
 table(1.53,3.36,.54,.54,.53);
 if(!collapsed){
   for(let i=0;i<3;i++)local(.29,2.066,.4+.017*i,.08*(i-1),()=>{
     box(0,0,.008,.194,.246,.016,0xffedd1);
     box(0,0,.016,.201,.248,.004,[blue,wood,0xaa563a][i]);
     if(i===2){box(-.018,.09,.02,.142,.027,.003,0xffde9e);box(.025,-.028,.02,.107,.121,.003,0x365663)}
   });
   lathe(-.063,2.15,.4,[[0,.051],[.111,.075],[.123,.075]],0xe2d8bf);
   lathe(-.063,2.15,.523,[[0,.065],[.004,.065]],dark);
   for(let i=0;i<17;i++)local(-.063,2.15,.524,2.4*i,()=>{
     let h=.092+.064*sin(i*.8),d=.099+.036*cos(i*.8);
     const a=frame(0,0,0),b=frame(d*.65,-.032,h*.75),c=frame(d,0,h),e=frame(d*.65,.032,h*.75),m=frame(.64*d,0,.95*h);
     for(const [u,w] of [[a,b],[b,c],[c,e],[e,a]]){
       tri(u,w,m,[0x507359,0x718853,0x859a6a][i%3]);tri(w,u,m,0x496c55)
     }
   });
   lathe(1.53,3.36,.53,[[0,.092],[.022,.092],[.042,.043],[.079,.02],[.37,.012]],brass);
   lathe(1.53,3.36,.817,[[0,.157],[.216,.096]],0xeee1c4,20);
   lathe(1.53,3.36,.809,[[0,.16],[.01,.16]],wood,20);
   lathe(1.53,3.36,1.03,[[0,.098],[.007,.098]],wood,20)
 }else lathe(1.53,3.36,.112,[[0,.105],[.102,.07]],ash);
 // Bentwood lounge chair facing the coffee table.
 local(1.27,2.12,0,-1.14,()=>{
   if(collapsed) {
     angled(0,.035,.11,.535,.643,.194,char,.05,.16);
     angled(0,.04,.201,.51,.66,.087,ink,.028,.11,.124);
     for(let i of signs)angled(i*.283,0,.127,.04,.755,.053,ash,0,.12*i,-.21);
     debris(0,0,.72,.67,16);return
   }
   for(let i of signs){
     const x=i*.291;
     box(x,.02,.023,.048,.68,.046,oak,.012);
     angled(x,-.244,.285,.048,.054,.561,oak,.012,0,-.217);
     angled(x,.228,.222,.046,.048,.467,wood,.009,0,.41);
     box(x,-.034,.557,.061,.526,.043,oak,.014);
   }
   angled(0,-.052,.329,.586,.612,.043,wood,0,0,-.082);
   angled(0,-.058,.395,.549,.62,.12,0xe1d2b7,.055,0,-.082);
   angled(0,.266,.686,.548,.139,.713,0xd8c5a5,.062,0,-.31);
   angled(0,.26,.921,.526,.092,.214,0xf0e0c0,.044,0,-.31)
 });
 // Bookcase faces across the room. Mix upright volumes, pottery and stacks.
 local(1.67,1.14,0,-PI/2,()=>{
   if(collapsed){
     box(0,.113,.51,.88,.052,1.02,ink);
     for(let i of signs)box(.424*i,0,i>0?.33:.57,.04,.31,i>0?.66:1.14,char);
     for(let i=0;i<4;i++)angled(0,-.064,.104+i*.103,.797,.27,.039,i%2?char:ash,0,0,.069,.131*sin(i));
     debris(0,-.25,.82,.41,25);return
   }
   box(0,.141,.914,.883,.027,1.77,0x192e41);
   for(let i of signs)box(.428*i,0,.90,.034,.31,1.8,blue);
   for(let j=0;j<=5;j++)box(0,0,.065+j*.342,.84,.31,.035,blue);
   box(0,0,.026,.87,.288,.052,0x20354a);
   const covers=[0xd5b995,0x417678,0xbb674a,0xe9d9b1,0x849a97,0xdb9d40,0x49647c];
   for(let j of [0,1,3,4]){
     let pos=j%2?-.39:.054;
     for(let i=0;i<7;i++){
       const k=covers[(i*3+j)%7],h=.175+.03*((i*3+j*3)%5),w=.033+.007*((i*3+j)%4),z=.083+j*.342;
       box(pos+w/2,-.006,z+h/2,w,.213,h,k);
       box(pos+w/2,-.114,z+h*.73,w*.77,.005,.017,0xf2dfb8);
       pos+=w+.002
     }
   }
   for(let i=0;i<3;i++)box(.25,-.014,.455+i*.052,.236,.183,.049,covers[i]);
   for(let i=0;i<2;i++){
     const h=i?.16:.243;
     lathe(-.236+i*.191,-.01,.767,[[0,.052],[.042,.073],[h*.6,.067],[h*.78,.039],[h,.035]],i?0xcb7651:0x98c3bf,12)
   }
   for(let i=0;i<3;i++)lathe(.094+i*.117,0,1.451,[[0,.045],[.12+.058*(i%2),.046]],0xe6d9bf,10)
 });
 return v
}

// A furnished corner cutaway. The near wall and the roof are cut to see the interior.
// Geometry is in metres. The x axis faces right, y runs from the opening to the sofa.
function burnRamp(x,a,b){const r=clamp((x-a)/(b-a),0,1);return r*r*(3-2*r)}
function burnAxes(az,el){
 const x=az*Math.PI/180,y=el*Math.PI/180,c=Math.cos(x),s=Math.sin(x),C=Math.cos(y),S=Math.sin(y);
 return [[c,s,0],[-s*S,c*S,C],[s*C,-c*C,S]]
}
function burnShell(side){
 const v=[];
 function slab(x,y,z,X,Y,Z,col){
  const p=[[x,y,z],[X,y,z],[X,Y,z],[x,Y,z],[x,y,Z],[X,y,Z],[X,Y,Z],[x,Y,Z]];
  for(const [a,b,c,d] of [[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],[3,2,1,0]]){
   v.push(...p[a],...p[b],...p[c],col,...p[c],...p[d],...p[a],col)
  }
 }
 slab(-1.965,-.105,-.176,1.965,3.816,-.071,0x415968);
 slab(-1.965,-.105,-.068,1.965,3.816,-.02,0x8698a1);
 slab(-1.85,0,-.021,1.85,3.7,0,0xbab3a8);
 slab(-1.957,3.7,-.02,1.957,3.812,2.4,0x486070);
 slab(-1.85,3.694,0,1.85,3.708,2.399,0xf1ebe1);
 slab(-1.852,3.679,0,1.852,3.7,.078,0xc5beb2);
 for(let s of [-1,1]){
  let xl=s<0?-1.957:1.85,xr=s<0?-1.85:1.957,z=side===s?.076:2.4;
  slab(xl,-.101,-.02,xr,3.709,z,0x4e6877);
  if(z>1){
   slab(s*1.849-.005,.002,0,s*1.849+.005,3.7,2.399,0xe1e6e3);
   slab(s*1.835-.012,.002,0,s*1.835+.012,3.7,.078,0xc0c9c5)
  }
  slab(s<0?-1.95:1.2,-.1,-.024,s<0?-1.2:1.95,0,.076,0x4e6877);
  slab(s<0?-1.23:1.20,-.103,.02,s<0?-1.2:1.23,.003,.08,0x9eb3bb)
 }
 return v
}
const burnDot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function burnView(cv,cam,t){
 const {width:w,height:h}=cv,g=cv.getContext('2d'),{az,el,zoom}=cam;
 const [R,U,D]=burnAxes(az,el),cut=az<=0?-1:1,state=t>=580?2:t>=480?1:0;
 const id=[w,h,az,el,zoom,state].join('/');
 if(cam.frame?.id===id)return cam.frame;
 if(cam.mesh?.state!==state||cam.mesh?.cut!==cut){
  cam.mesh={groups:[{v:burnShell(cut)},{v:burnFurniture(t)}],opts:{},visible:()=>true,dot:burnDot,axes:burnAxes,state,cut}
 }
 let l=Infinity,r=-Infinity,b=Infinity,u=-Infinity;
 for(let x of [-1.96,1.96])for(let y of [-.1,3.82])for(let z of [-.176,2.4]){
  if(z>2&&x*cut>0&&y<0)continue;
  let a=burnDot([x,y,z],R),d=burnDot([x,y,z],U);
  l=Math.min(l,a);r=Math.max(r,a);b=Math.min(b,d);u=Math.max(u,d)
 }
 const sc=Math.min(w*.92/(r-l),h*.886/(u-b))*zoom;
 const c=R.map((a,j)=>a*(l+r)*.5+U[j]*((u+b)*.5+.01));
 const v=[az,el,...c,w/sc],project=p=>[w*.5+sc*(burnDot(p,R)-burnDot(c,R)),h*.5-sc*(burnDot(p,U)-burnDot(c,U)),burnDot(p,D)-burnDot(c,D)];
 const data=g.createImageData(w,h),Z=raster(cam.mesh,{},v,w,h,null,data.data);
 const f={id,v,w,h,project,sc,data};
 prepareSight(f,cam.mesh,Z);
 const {O,dx,dy}=f.eye;
 // Precompute ambient occlusion, material wear and lighting fields for this camera.
 const base=f.base=new Uint8ClampedArray(data.data),lit=f.lit=new Uint8Array(w*h),ash=f.ash=new Uint8Array(w*h);
 const inRoom=f.pixels=new Int32Array(w*h);let n=0;
 const shadow=(x,y,x0,y0,a,b)=>{const p=Math.max(0,Math.abs(x-x0)-a),q=Math.max(0,Math.abs(y-y0)-b);return 1/(1+57*(p*p+q*q))};
 for(let j=0,k=0;j<h;j++)for(let i=0;i<w;i++,k++){
  const a=k*4;
  let depth=Z[k],x=O[0]+dx[0]*i+dy[0]*j,y=O[1]+dx[1]*i+dy[1]*j,z=O[2]+dy[2]*j;
  if(depth<-90){
   let q=(-.20-z)/D[2],A=x+q*D[0],B=y+q*D[1];
   const s=shadow(A,B,.03,1.91,1.94,1.896),v=s*s;
   base[a]=255-44*v;base[a+1]=255-37*v;base[a+2]=255-32*v;continue
  }
  x+=D[0]*depth;y+=D[1]*depth;z+=D[2]*depth;
  if(z<-.002||y<0||y>3.708||Math.abs(x)>1.855||z>2.3994)continue;
  inRoom[n++]=k;
  let ao=1,noise=turbulent(32*x+14*y,47*y+35*z);
  if(z<.003){
   let s=Math.max(shadow(x,y,-.414,3.185,1.372,.403),shadow(x,y,-1.17,2.57,.41,.482),shadow(x,y,1.24,2.15,.358,.322),shadow(x,y,1.67,1.14,.155,.445),shadow(x,y,.104,2.12,.42,.233),shadow(x,y,1.53,3.36,.251,.23));
   ao-=.46*s+.18*noise;
  }else if(y>3.665||Math.abs(x)>1.826){
   ao-=.13*Math.exp(-Math.max(0,z-.88)*6)+.032*noise
  }else ao-=.045*noise;
  ao-=.146*Math.exp(-Math.max(0,Math.min(1.85-Math.abs(x),3.7-y))*8);
  for(let a of [1,-1,w,-w]){
   let diff=Z[k+a*Math.max(1,Math.round(.025*sc))]-depth;
   if(diff>.035&&diff<.38)ao-=.06
  }
  let ds=(x-.74)**2+(y-3.04)**2+(z-1.14)**2;
  lit[k]=255/(1+.89*ds);ash[k]=clamp((.38+.45*z/2.4+.23*noise+.21*turbulent(x*4+z*6,5*y+z*8))*218,0,255);
  for(let p=0;p<3;p++)base[a+p]*=ao
 }
 f.count=n;cam.frame=f;
 return f
}
function burnAmbient(f,t,kw,now){
 const {lit,ash,pixels,count,base}=f,a=f.data.data;
 a.set(base);
 const intensity=clamp(Math.sqrt(Math.max(1,kw)/1600),0,1.7),flick=.95+.049*Math.sin(now*11)+.032*Math.sin(now*23);
 const broad=burnRamp(t,356,468)*(1-.87*burnRamp(t,500,1010))*(1-burnRamp(t,1740,2226));
 const soot=burnRamp(t,132,405)*.28+.72*burnRamp(t,402,575),dark=1-.36*burnRamp(t,73,412)+.27*burnRamp(t,700,1720);
 const light=(.04+.99*intensity)*(1-burnRamp(t,1210,2226))*flick,wide=broad*intensity*flick*.62;
 for(let i=0;i<count;i++){
  const k=pixels[i],j=k*4,A=clamp(dark-soot*(ash[k]*.0028),.126,1),Q=lit[k]*.00392*light+wide*.76;
  a[j]=base[j]*A+132*Q;
  a[j+1]=base[j+1]*A*(1-.34*broad)+41*Q;
  a[j+2]=base[j+2]*A*(1-.58*broad)+8*Q
 }
}

// An advected flame field on overlapping planes, depth-tested against furniture.
// Locations follow TN 2129 Figs. 7, 15, 21 and 22. Flame size is illustrative.
function burningFuel(f,t,kw,clock){
 const {project,sc,w,h,eye:{Z,D,offset}}=f,a=f.data.data,flames=[],sprites=[];
 const ramp=(p,q)=>burnRamp(t,p,q);
 const total=1-ramp(2122,2226),aft=1-.66*ramp(490,875)-.29*ramp(875,2145);
 const collapse=t<480?0:t<580?.21:.38;
 function flame(x,y,z,height,width,j,lean=0){
  if(height*total<.032)return;
  z=Math.max(.025,z);let [u,v,d]=project([x,y,z]);
  const H=Math.min((2.4-z)/.85,height*total*(1+.094*Math.sin(9*clock+j*8.81)));
  flames.push({u,v,d:d+offset,H:H*sc,W:width*sc*Math.sqrt(total),j,lean,cap:(2.398-z)*sc})
 }
 const local=.32+.62*ramp(9,70)+.5*ramp(68,131)+.74*ramp(245,408);
 const power=clamp(Math.sqrt(kw/4750),.24,1);
 // Small, separated flames in the debris during decay.
 for(let j=0;j<13;j++){
  const q=ramp(575,790)*(1-ramp(1510+j*49,2060+j*24));
  const x=-1.415+(j%6)*.51,y=2.91-Math.floor(j/6)*.763;
  flame(x,y,.03,(.12+.38*power+.12*Math.sin(j*37.3))*q,.21+.11*q,j+41)
 }
 for(let j=0;j<10;j++){
  const spread=[1,ramp(23,90),ramp(70,158),ramp(105,239),ramp(186,317),ramp(258,364),ramp(305,386),ramp(325,398),ramp(361,405),ramp(380,413)][j];
  const h=local*spread*aft*(1-.16*(j%3));
  const base=(j===0?.819-.35*ramp(60,183):.45)-collapse;
  const width=(.207+.57*ramp(0,134)+.35*ramp(305,413))*Math.sqrt(spread*aft);
  flame(.74-j*.256,(j===0?2.942:3.024)+.09*Math.sin(j*8.63),base,h,width,j+2,-.10);
  if(j%2===0&&t>60)flame(.76-j*.25,2.83,base+.02,h*(.37+.37*ramp(335,423))*ramp(60,100),width*.63,j+1,.04)
 }
 for(let j=0;j<5;j++){
  let q=ramp(369+j*5,390+j*6);
  flame(-.29+j*.205,2.632,.025,q*(.51+1.32*ramp(394,427))*aft,(.33+.25*ramp(392,416))*aft**.35,j+4);
 }
 flame(-1.27,2.43,.45-collapse,1.84*ramp(396,419)*aft,.93,11);
 flame(1.51,3.24,t<580?.53:.028,1.65*ramp(400,420)*aft,.82*Math.sqrt(aft),7);
 // The chair and magazines ignite together. Keep each source distinct at flashover.
 for(let j=0;j<4;j++){
  let lift=ramp(414+j*1.5,427+j*3),q=t>=414&&j===0?.62:0;
  let b=t<580?.453:.093;
  flame(.29-j*.192,2.04+j*.043,b,(q+lift*1.98)*aft,(.43+lift*.53)*aft**.46,j+7,.12);
  flame(1.091+j*.11,2.036-j*.031,b,(q+lift*2.18)*aft,(.25+lift*.78)*aft**.53,j+9,.05);
  flame(1.45,1.51-j*.21,t<580?.28+.17*j:.07,1.82*power*ramp(424+j*3,452+j*2)*aft**.66,.87,j+18,-.12)
 }
 for(let j=0;j<13;j++){
  const burn=ramp(423+j*2,443+j*3)*(1-ramp(490+j*6,680+j*29));
  flame(-1.65+j*.267,1.63-.66*Math.sin(j*7.85)**2,.023,burn*(1.59+.51*Math.cos(j*5.2))*power,1.24*burn,j+23,.18*Math.cos(j*6.61))
 }
 for(let j=0;j<9;j++){
  const flash=ramp(412+j*.85,437+j*1.5)*(1-ramp(480+j*3,608+j*7));
  if(flash>.08){
   let curl=.82+.16*Math.sin(j*3.27+clock*3.4);
   flame(-1.38+j*.34,2.59-j*.211,2.362-flash*curl,1.92*flash*curl,1.43*flash,j+16,(j-4)*.08)
  }
 }
 flames.sort((a,b)=>a.d-b.d);
 for(const {u,v,d,H,W,j,lean,cap} of flames){
  if(H<1||W<1)continue;
  const no=j%4;
  if(!sprites[no])sprites[no]=plumeSprite(clock,no).getContext('2d').getImageData(0,0,83,112).data;
  const spr=sprites[no],hh=H*Math.sqrt(1-D[2]*D[2]),sy=111/hh,sx=82/W;
  const minY=Math.max(0,Math.ceil(v-Math.min(cap*hh/H,hh))),maxY=Math.min(h-1,Math.floor(v));
  const wave=.02*Math.sin(clock*8+j);
  for(let y=minY;y<=maxY;y++){
   const dz=(v-y)*H/hh,at=d+dz*D[2]/sc,mid=u+(lean+wave)*dz,col=((111-(v-y)*sy)|0)*83;
   const end=Math.min(w,Math.ceil(mid+W*.5));
   const head=Math.max(0,Math.ceil(mid-W*.5));
   for(let x=head,k=y*w+head;x<end;x++,k++){
    if(Z[k]>at+.035)continue;
    const idx=(col+((41+(x-mid)*sx)|0))*4,op=spr[idx+3]/255;if(!op)continue;
    const p=k*4;
    a[p]+=(255-a[p])*op;
    a[p+1]+=Math.max(0,spr[idx+1]-a[p+1]*.82)*op;
    a[p+2]+=(spr[idx+2]-a[p+2]*.75)*op
   }
  }
 }
}
function burnAtmosphere(f,g,t,kw,clock){
 const ramp=(p,q)=>burnRamp(t,p,q),d=.2*ramp(4,53)+.45*ramp(42,124)+.28*ramp(123,410);
 const clear=1-.52*ramp(520,920)-.33*ramp(900,2122),density=d*clear;
 if(t<1)return;
 const zone={l:-1.958,r:1.958,z:0,h:2.47,feather:.14,cy:1.87,d:1.91,y0:0,y1:3.7};
 const mist=smokePass(f,g,clock,fog,[zone]);
 const top=.16+.28*ramp(30,131)+.51*ramp(145,403)+.4*ramp(408,458);
 const spread=ramp(5,112);
 if(density>.01){
  mist.fill({...zone,cy:3.15-1.28*spread,d:.32+1.59*spread},.72-spread*2.8,1.06+spread,2.393,top*clear,density*.88);
 }
 const phase=(x)=>x-Math.floor(x);
 for(let j=0;j<16;j++){
  const p=phase(j*.68+clock*.53),z=.932+1.4*p;
  mist.puff([.74+.16*p*Math.cos(j*8+clock),3,z],(.11+.4*p)*(.3+.7*ramp(0,76)),(.22+.56*d)*Math.sin(Math.PI*p)*ramp(0,5)*(1-ramp(360,425)),j,1.25)
 }
 for(let j=0;j<38;j++){
  const p=phase(.716*j+clock*.14),x=.72+(3.35*phase(j*.38)-2.3)*spread;
  const y=3.19-2.92*p*spread+.14*Math.sin(2*j);
  const z=2.16-(.25+.62*phase(j*.62))*top*clear;
  mist.puff([x,y,z],.39+.46*phase(j*.777),density*Math.sin(p*Math.PI)*.66,j,.6+.22*phase(j*.367))
 }
 // The front opening vents the upper layer. Smoke outside is distinct from smoke under the roof.
 for(let j=0;j<14;j++){
  let p=phase(j*.697+clock*.242);
  mist.puff([Math.sin(j*7.6)*.89,-.04-p*.72,1.996+.48*p*p],.26+.28*p,.52*density*ramp(82,303)*Math.sin(Math.PI*p),j,.65+.17*p)
 }
 const {pix}=f.eye,u=f.project([.74-1.0*ramp(54,401),2.9,1.92]),p=Math.sqrt(kw/9178),L=1/Math.max(2,f.sc*(.54+p*1.51));
 const glow=(.145+.84*p)*(1-ramp(1800,2226)),flash=ramp(375,445)*(1-ramp(480,914));
 for(let y=0,k=0;y<f.h;y++){
  const py=(y-u[1])*L;
  for(let x=0;x<f.w;x++,k++){
   const b=pix[k];if(!b)continue;
   const px=(x-u[0])*L,v=1/(1+px*px+py*py),heat=glow*(.21*flash+v),ash=(b&255)*(.9-.42*density)+60*ramp(2122,2226);
   const op=b>>>24;
   pix[k]=(Math.floor(op*(1-.27*flash-.33*v))<<24)|(Math.min(255,ash+8+9*heat)<<16)|(Math.min(255,ash+5+42*heat)<<8)|Math.min(255,(ash+108*heat)|0)
  }
 }
 mist.finish()
}
function burnRender(cv,cam,t,clock,cssWidth=cv.width){
 const f=burnView(cv,cam,t),g=cv.getContext('2d'),kw=fireHistoryKW[Math.floor(t)];
 burnAmbient(f,t,kw,clock);
 if(roomView==='heat')burnRelative(f,t,kw);
 else burningFuel(f,t,kw,clock);
 g.putImageData(f.data,0,0);
 if(roomView==='smoke')burnAtmosphere(f,g,t,kw,clock);
 else if(roomView==='convection')burnCurrents(f,g,t,clock,kw);
 burnPointers(f,g,t,cssWidth);
 return f
}


// Leaders are projected from the objects. Show them only at the teaching moments.
function burnPointers(f,g,t,cssWidth){
 const k=f.w/cssWidth;
 const fs=clamp(cssWidth*.024,12,21)*k;
 const label=(p,text,side,up,opacity)=>{
  let [x,y,z]=f.project(p);
  if(x<2||x>=f.w-2||y<2||y>=f.h-2||opacity<=.01)return;
  if(f.eye.Z[(y|0)*f.w+(x|0)]>z+f.eye.offset+.20)return;
  g.save();
  g.globalAlpha=opacity;
  g.font='700 '+fs+'px "PingFang TC","Microsoft JhengHei",sans-serif';
  g.textBaseline='middle';g.textAlign='center';
  const w=g.measureText(text).width+1.15*fs,h=1.78*fs;
  const X=clamp(x+side*(.15*f.w+w*.25),w/2+1,f.w-w/2-1);
  const Y=clamp(y+up*.127*f.h,h/2+1,f.h-h/2-1);
  g.beginPath();g.moveTo(x,y);g.lineTo(X-side*w*.7,Y);g.lineTo(X,Y);
  g.strokeStyle='#ffffffee';g.lineWidth=3.5*k;g.stroke();
  g.strokeStyle='#8d2f0c';g.lineWidth=1.65*k;g.stroke();
  g.beginPath();g.arc(x,y,.205*fs,0,Math.PI*2);g.fillStyle='#c2400c';g.fill();g.lineWidth=1.7*k;g.strokeStyle='#fff';g.stroke();
  g.shadowColor='#351a1333';g.shadowBlur=8*k;g.shadowOffsetY=2*k;
  g.beginPath();g.roundRect(X-w/2,Y-h/2,w,h,fs*.28);g.fillStyle='#fffdf7';g.fill();
  g.shadowColor='transparent';g.fillStyle='#992e0e';g.fillText(text,X,Y+fs*.04);g.restore()
 };
 if(t<42)label([.742,2.927,.86],'起火點',-1,-1,1-burnRamp(t,32,42));
 if(t>=370&&t<401)label([-.29,2.605,.081],'沙發下方',-1,1,1-burnRamp(t,390,401));
 if(t>=414&&t<427){
  const alpha=1-burnRamp(t,422,427);
  label([.29,2.04,.456],'雜誌',-1,1,alpha);
  label([1.11,2,.489],'單椅',1,1,alpha)
 }
}


// Independent time base: no hidden solver, no rewriting of the live door / smoke history.
const burnLesson=(()=>{
 const times=[0,120,414,566],stages=['初期','成長期','全盛期','衰退期'],end=fireHistoryKW.length-1;
 const camera=()=>({az:-23,el:21,zoom:1});
 const lessons=[
  [0,'右側抱枕起火','抱枕引燃了沙發。這次實驗在起火後 6 分 54 秒發生閃燃，其他火場的時間會不同。','管制火源，選用防焰物品。'],
  [42,'偵煙警報器響起','警報響起時，火勢仍集中在沙發右側。及早發現，才能提早開始避難。','及早警報，縮短開始避難前的等待時間。'],
  [120,'煙層沿天花板擴散','沙發持續燃燒，熱煙向上聚集後向四周擴散。人員需要在環境惡化前離開。','初期滅火，選用耐燃內裝。'],
  [200,'閃燃前，環境已不利避難','本次實驗的熱通量已達研究採用的危害判準。從警報響起到此時，僅約 2 分 38 秒。','及早避難，關門阻煙以爭取時間。'],
  [235,'熱煙層持續升溫','這次實驗在約 3 分 55 秒測得天花板附近氣體達 200°C。熱煙和火焰持續加熱周圍物品。','限制內裝燃燒，減緩火勢成長。'],
  [369,'沙發下方也開始燃燒','燃燒的液滴流到沙發下方，地面出現火焰。更多可燃物受熱，熱釋放率快速上升。','耐燃內裝減少火勢擴大的機會。'],
  [414,'閃燃，火勢迅速擴及全室','茶几上的雜誌和右側單椅幾乎同時起火，火災從局部燃燒進入全盛期。','以防火牆、樓板及防火門限制延燒。'],
  [457,'熱釋放率達到峰值','本次實驗的峰值約為 9.18 MW。全室猛烈燃燒，火焰和高溫煙氣可能從開口向外延伸。','維持防火區劃完整，防止火勢跨區延燒。'],
  [480,'火勢仍威脅相鄰空間','熱釋放率雖已低於峰值，室內仍猛烈燃燒。未封堵的貫穿孔和敞開的門都可能成為延燒路徑。','關閉防火門，維持貫穿部防火填塞。'],
  [566,'火勢減弱，構造仍在受熱','家具逐漸燒損，熱釋放率持續下降。即使火焰縮小，受熱的梁柱和樓板仍可能受損。','以具防火時效的構造維持承載能力。'],
  [1100,'明火減少，餘熱仍在','可燃物逐漸消耗，局部仍有火焰。火勢變小，仍須留意復燃與結構受損。','維持主要構造穩定，防止倒塌。'],
  [2122,'實驗人員開始滅火','研究人員在約 35 分 22 秒開始用水滅火，這段下降也包含人工滅火的影響。','確認殘火與結構受損情形。'],
  [2226,'實驗結束，明火已熄滅','本次實驗從起火到滅火共 37 分 06 秒。閃燃時間會隨可燃物與通風條件改變。','火勢熄滅後，仍需評估結構安全。']
 ];
 const events=[['burnHeat',200],['burnFlash',414],['burnPeak',457]];
 const fmt=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(Math.floor(s%60)).padStart(2,'0');
 // Slower at teaching points, faster through the long tail. Chart remains linear in experiment time.
 const guide=[[42,9],[120,14],[200,15],[235,7],[369,21],[401,8],[414,3],[425,1.8],[457,7],[480,6],[566,17],[800,42],[1100,78],[2122,132],[2226,24]];
 const state={time:0,clock:0,cam:camera(),running:false,last:null,frame:null,ready:false,story:null,active:false};
 const cv=()=>$('burnCanvas'),chart=()=>$('burnChart');
 function story(){
  const t=Math.floor(state.time),n=times.filter(a=>t>=a).length-1,kw=fireHistoryKW[t];
  const current=lessons.findLast(a=>t>=a[0]);
  if(state.story!==current){
   const [start,headline,obs,measure]=current;
   put('burnStamp',fmt(start));put('burnPhase',stages[n]);put('burnHeadline',headline);put('burnObservation',obs);put('burnMeasure',measure);
   times.forEach((a,i)=>down('burnP'+i,n===i));
   for(let [key,s] of events)down(key,s===start);
   state.story=current;
  }
  put('burnClock',fmt(t));put('burnPower',(kw/1000).toFixed(kw<1000?3:2)+' MW');
  $('burnSeek').value=String(t);$('burnSeek').setAttribute('aria-valuetext',Math.floor(t/60)+' 分 '+(t%60)+' 秒');
  cv().setAttribute?.('aria-label',stages[n]+'，'+current[1]+'。拖曳旋轉，滾輪或雙指縮放，按兩下還原視角。')
 }
 function size(canvas,maxPx,maxRatio){
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
  if(!w||!h)return null;
  const dpr=Math.min(maxRatio,devicePixelRatio||1,Math.sqrt(maxPx/(w*h)));
  const X=Math.round(w*dpr),Y=Math.round(h*dpr);
  if(canvas.width!==X)canvas.width=X;if(canvas.height!==Y)canvas.height=Y;
  return {w,h,X,Y}
 }
 function plot(){
  const c=chart(),info=size(c,1900000,2.5);if(!info)return;
  const {w,h,X,Y}=info,g=c.getContext('2d'),small=h<108;
  const font=small?11:Math.round(clamp(w/33,12,17)),l=font*2.2,r=w-font*1.75,b=h-font*1.8,u=font*.8;
  const x=s=>l+(r-l)*s/end,y=k=>b-(b-u)*k/10000;
  state.chart={l,r};
  g.setTransform(X/w,0,0,Y/h,0,0);g.clearRect(0,0,w,h);
  g.textBaseline='middle';g.textAlign='right';g.font='500 '+font+'px "PingFang TC",system-ui,sans-serif';
  g.fillStyle='#526771';g.lineWidth=1;
  for(let n of (small?[0,10]:[0,5,10])){
   const yy=y(1000*n);g.fillText(n===10?'10':n,l-6,yy);
   g.strokeStyle=n===0?'#9aadb3':'#e1e8e8';g.beginPath();g.moveTo(l,yy);g.lineTo(r,yy);g.stroke()
  }
  g.textAlign='center';
  for(let m=0;m<=35;m+=w<380?10:5)g.fillText(m,x(m*60),h-font*.72);
  g.textAlign='right';g.fillText('分',w,h-font*.72);
  const grad=g.createLinearGradient(0,u,0,b);grad.addColorStop(0,'#ef78475e');grad.addColorStop(1,'#f4b89c22');
  g.beginPath();g.moveTo(x(0),b);
  for(let s=0;s<=end;s++)g.lineTo(x(s),y(fireHistoryKW[s]));
  g.fillStyle=grad;g.fill();
  g.lineWidth=1.75;g.lineJoin='round';g.strokeStyle='#ba4d21';g.stroke();
  g.strokeStyle='#c75526';g.lineWidth=1;g.setLineDash([3,3]);
  g.beginPath();g.moveTo(x(414),b);g.lineTo(x(414),u);g.stroke();g.setLineDash([]);
  g.fillStyle='#a33c13';g.textAlign='left';g.font='650 '+font+'px "PingFang TC",system-ui,sans-serif';
  const lx=x(457)+11,ly=u+font*.65,caption='06:54 閃燃';
  const t=Math.floor(state.time),xx=x(t),yy=y(fireHistoryKW[t]);
  g.beginPath();g.moveTo(xx,u);g.lineTo(xx,b);g.strokeStyle='#0a6560';g.lineWidth=1.65;g.stroke();
  g.beginPath();g.arc(xx,yy,4.8,0,Math.PI*2);g.fillStyle='#086661';g.fill();g.strokeStyle='#fff';g.lineWidth=1.5;g.stroke();
  g.fillStyle='#ffffffec';g.fillRect(lx-3,ly-font*.62,g.measureText(caption).width+6,font*1.28);
  g.fillStyle='#a33c13';g.fillText(caption,lx,ly);
  lessonMark(c,lessonLogo,{x:.72,y:.65,scale:.86});
 }
 function advance(dt){
  let t=state.time,rate=Number($('burnRate').value);
  if(rate>0)t+=rate*dt;
  else for(let [next,r] of guide){
   if(t>=next)continue;
   const take=(next-t)/r;
   if(dt<take){t+=r*dt;break}
   dt-=take;t=next
  }
  state.time=Math.min(t,end);
  if(state.time>=end)setRunning(false)
 }
 function paint(stamp){
  state.frame=null;if(!state.active)return;
  if(state.running){
   if(state.last!=null){
    const dt=Math.min(.25,Math.max(0,stamp-state.last)*.001);
    if(dt<.032){requestDraw();return}
    state.clock+=dt;advance(dt);
   }
   state.last=stamp
  }
  story();
  const quality=state.drag?255000:state.running?415000:1140000;
  const room=size(cv(),quality,2);
  if(room){
   burnRender(cv(),state.cam,state.time,state.clock,room.w);
   lessonMark(cv(),lessonLogo,{y:.745})
  }
  plot();
  if(state.running)requestDraw()
 }
 function requestDraw(){if(state.active&&state.frame==null)state.frame=requestAnimationFrame(paint)}
 function setRunning(on){
  if(on&&state.time>=end){state.time=0;state.clock=0}
  state.running=on;state.last=null;
  put('burnPlayText',on?'暫停':state.time>=end?'重播':'播放');
  $('burnPlay').setAttribute('data-running',on?'yes':'no');
  requestDraw()
 }
 function seek(t){
  state.time=clamp(t,0,end);state.clock=state.time*.117;
  setRunning(false);story()
 }
 function home(){state.cam=camera();requestDraw()}
 function key(e){
  if($('modal').open||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.target.tagName==='SELECT')return;
  if(e.key===' '&&e.target.tagName==='BUTTON'&&e.target.id!=='burnPlay'&&e.target.matches?.(':focus-visible'))return;
  let action={' ':()=>setRunning(!state.running),arrowleft:()=>seek(Math.floor(state.time)-1),arrowright:()=>seek(Math.floor(state.time)+1),home:()=>seek(0),end:()=>seek(end),r:home,p:project,escape:()=>{if(document.body.classList.contains('projector'))project()}}[e.key.toLowerCase()];
  if(action){e.preventDefault();if(e.key!==' '||!e.repeat)action()}
 }

 function info(){
  setRunning(false);
  dialog('客廳起火到閃燃',[
   '<h3>閃燃沒有固定時間</h3><p>美國國家標準暨技術研究院（NIST）以三張不同包覆材料的沙發進行實驗。三次試驗約在第 7、21、6 分鐘閃燃。這裡採用第 1 次的實驗紀錄，不能把 6 分 54 秒當成可供避難的時間。</p>',
   '<table><thead><tr><th>起火後</th><th>第 1 次實驗紀錄</th></tr></thead><tbody>',
   '<tr><td>00:00</td><td>移開點火器，沙發右側的抱枕已能持續燃燒。</td></tr>',
   '<tr><td>00:42</td><td>偵煙警報器響起。</td></tr>',
   '<tr><td>03:20</td><td>測點 PTC2 的熱通量約達 2.5 kW/m²。依研究採用的熱危害判準，環境已不利避難。</td></tr>',
   '<tr><td>06:54</td><td>研究以茶几上的雜誌及單椅幾乎同時起火判定閃燃。</td></tr>',
   '<tr><td>07:37</td><td>熱釋放率達峰值，約 9.18 MW。</td></tr>',
   '<tr><td>35:22</td><td>實驗人員開始用水滅火。</td></tr><tr><td>37:06</td><td>實驗記錄明火熄滅。</td></tr></tbody></table>',
   '<h3>讀圖與操作</h3><p>曲線為逐秒實測熱釋放率，也就是每秒釋出的熱能。橫軸為實驗經過分鐘，縱軸為百萬瓦（MW），1 MW = 1,000 kW。負的儀器雜訊以 0 顯示。圖上可以直接拖曳時間，導覽播放會在閃燃前後放慢。拖曳模型可旋轉，滾輪或雙指可縮放。</p>',
   '<p>房間約 3.7 × 3.7 × 2.4 公尺，正面開口寬 2.4、高 2.1 公尺。模型切開天花板與近側牆面，依實驗配置及觀察重建立體場景。火焰、煙層與家具燒損均為教學示意，不能用於個案預測。</p>',
   '<p>為方便講解，將 02:00 設為成長期起點，閃燃銜接全盛期，峰值後持續低於半峰值的 09:26 起示意衰退期。這些分期只用於本示範，各項防護會同時發揮作用。</p>',
   '<p><a target="_blank" rel="noopener noreferrer" href="https://www.nist.gov/el/fcd/room-flashover-experiments-demonstrate-effectiveness-barrier-fabrics/test1">NIST 實驗紀錄及逐秒數據</a>　<a target="_blank" rel="noopener noreferrer" href="https://nvlpubs.nist.gov/nistpubs/TechnicalNotes/NIST.TN.2129.pdf">技術報告 TN 2129，圖 6、7、15、21、22 及表 7、8</a></p>'
  ].join(''))
 }
 function init(){
  const c=cv(),graph=chart(),points=new Map();
  const distance=()=>{const [a,b]=[...points.values()];return Math.hypot(b[0]-a[0],b[1]-a[1])||1};
  const zoom=(k)=>{state.cam.zoom=clamp(k*state.cam.zoom,.74,1.68);requestDraw()};
  c.onpointerdown=e=>{
   if(e.button!==0)return;c.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);state.drag=true;
  };
  c.onpointermove=e=>{
   if(!points.has(e.pointerId))return;
   const [x,y]=points.get(e.pointerId),pinch=points.size===2,d=pinch?distance():1;
   points.set(e.pointerId,[e.clientX,e.clientY]);
   if(pinch)zoom(distance()/d);
   if(points.size===1){
    const cam=state.cam;cam.az=clamp(cam.az-(e.clientX-x)*.22,-63,56);cam.el=clamp(cam.el+(e.clientY-y)*.16,6,55);
    requestDraw()
   }
  };
  c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{points.delete(e.pointerId);state.drag=points.size>0;requestDraw()};
  c.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-.0017*clamp(e.deltaY,-152,152)))},{passive:false});
  c.ondblclick=home;
  const scrub=e=>{
   const a=graph.getBoundingClientRect(),{l,r}=state.chart;
   seek(Math.round((e.clientX-a.left-l)*end/(r-l)))
  };
  graph.onpointerdown=e=>{if(e.button!==0||!state.chart)return;graph.setPointerCapture(e.pointerId);state.scrub=e.pointerId;scrub(e)};
  graph.onpointermove=e=>{if(state.scrub===e.pointerId)scrub(e)};
  graph.onpointerup=graph.onpointercancel=graph.onlostpointercapture=()=>{state.scrub=null};
  tap('burnHome',home);tap('burnSource',info);tap('burnZero',()=>seek(0));
  tap('burnPlay',()=>setRunning(!state.running));
  $('burnRate').value='0';$('burnSeek').oninput=e=>seek(Number(e.target.value));
  times.forEach((t,i)=>tap('burnP'+i,()=>seek(t)));
  for(let [key,t] of events)tap(key,()=>seek(t));
  const watch=new ResizeObserver(requestDraw);
  watch.observe($('burnBox'));watch.observe($('burnPlot'));
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.active)setRunning(false)});
  state.ready=true
 }
 function address(){
  if(typeof window.history?.replaceState!=='function'||!/^https?:$/.test(location.protocol))return;
  const url=new URL(location.href);url.searchParams.set('demo','fire');FireLens.route(url,roomView);
  if(url.href!==location.href)window.history.replaceState(window.history.state,'',url.href)
 }
 function enter(){
  if(state.active)return;
  play(false);panel(false);
  state.active=true;
  show('work',false);show('openPanel',false);show('burnLab',true);
  for(let key of ['unitTab','schoolTab','boatTab']){down(key,false);$(key).className=''}
  down('burnTab',true);$('mast').setAttribute('data-current','火災歷程與防火目標');
  deckMode='';deckLocation='fire';
  $('burnLab').prepend?.($('lessonOptions'));lessonTools();address();
  if(!state.ready)init();
  story();requestDraw()
 }
 function leave(){
  state.active=false;$('visualHead').after?.($('lessonOptions'));setRunning(false);state.cam.frame=null;state.cam.mesh=null;
  down('burnTab',false);show('burnLab',false);show('work',true);show('openPanel',true);
  if(panes.length){syncDeck();request()}
 }
 tap('burnTab',enter);
 return {enter,leave,key,address,redraw:requestDraw,get active(){return state.active}}
})();


const entryKey=typeof location==="undefined"?"":new URLSearchParams(location.search).get("demo");openEntry(entryKey)
