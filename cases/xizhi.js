// A-block, east park. 26 storeys and reported sequence from ABRI.
// Both projections are purpose-built diagrams, not CAD or recorded fire spread.
(function(root){
'use strict';
root.xizhiScene=function (c,t,{stroke,mask,disc,text,lab,halo,flame,smoke,fade,S,cl,NAVY,TEAL,RUST,stacked}){
 const ink='#305462',edge='#426170',pale='#d9e7e9',blue='#6792a1',paper='#f8fbfb';
 const low=(.67+.33*S(t,0,1.5))*(1-S(t,2.7,4.6)),high=S(t,10.57,11.65);
 const paneTime=12.04,glass=S(t,paneTime,paneTime+.45);
 const yFloor=2+13*cl((t-1.8)/8.9),fireFront=16+10*cl((t-12.9)/5.95);
 const side=t>=10.8;
 function poly(p,fill,line=ink,w=.85){
  c.beginPath();p.forEach(([x,y],j)=>j?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
  if(fill){c.fillStyle=fill;c.fill()}if(line){c.lineWidth=w;c.strokeStyle=line;c.stroke()}
 }
 function grad(x,y,u,v,...colors){
  let a=c.createLinearGradient(x,y,u,v);colors.forEach((v,i)=>a.addColorStop(i/(colors.length-1),v));return a
 }
 function project(P){
   const face=(a,b,d,e,...s)=>poly([a,b,d,e].map(q=>P(...q)),...s);
   function box(x,y,z,w,d,h,up,front,right,ln=edge,lw=.86){
    const a=P(x,y,z),b=P(x+w,y,z),r=P(x+w,y+d,z),e=P(x,y,z+h),f=P(x+w,y,z+h),g=P(x+w,y+d,z+h);
    poly([a,b,f,e],front,ln,lw);poly([b,r,g,f],right,ln,lw);poly([e,f,g,P(x,y+d,z+h)],up,ln,lw)
   }
   return {box,face,segment:(a,b,k,w)=>stroke([P(...a),P(...b)],k,w)}
 }
 function tag(s,x,y,clr=TEAL,align='left'){
  text(s,x,y,23,clr,align,5)
 }
 function shadow(x,y,rx,ry){
  c.save();c.translate(x,y);c.scale(rx,ry);
  let a=c.createRadialGradient(0,0,0,0,0,1);a.addColorStop(0,'#16405832');a.addColorStop(1,'#36526100');
  c.fillStyle=a;c.fillRect(-1,-1,2,2);c.restore()
 }
 // The thin open chase is continuous. The office windows in between remain intact.
 function tower(){
  const H=17.45,L=232,D=145;
  const P=(x,y,z)=>[115+x+y*.575,535+x*.121-y*.256-z];
  const {face,box,segment}=project(P);
  shadow(269,543,238,52);
  box(-19,-23,-10,L+34,D+43,9,'#e0eaeb','#b8cccf','#98b3b9','#8ba9af',1);
  const front=grad(119,300,345,331,'#cee6ec','#ecf8fa','#a6cfda','#72aaba');
  const sideGlass=grad(346,0,435,0,'#4f8294','#7facb7','#416c80');
  box(0,0,0,L,D,H*26,'#e1eef0',front,sideGlass,ink,1.5);
  for(let k=0;k<26;k++){
   const b=k*H,h=b+H;
   face([0,0,b],[L,0,b],[L,0,b+4],[0,0,b+4],'#7c9cac','#446979',.7);
   face([L,0,b],[L,D,b],[L,D,b+4],[L,0,b+4],'#567784','#355565',.75);
   for(let j=0;j<11;j++){
    let a=j*(L/11),u=a+L/11;
    face([a,0,b+4],[u,0,b+4],[u,0,h],[a,0,h],
      (k*23+11*j)%5===0?'#3f829849':(k+3*j)%4===0?'#ecffff5e':null,'#477385',.55)
   }
  }
  for(let j=0;j<=11;j++){
   const x=L*j/11;
   segment([x,0,0],[x,0,H*26],j%3?'#497989':'#335e71',j%3?1.05:2.1)
  }
  for(let j=0;j<7;j++)segment([L,j*D/7,0],[L,j*D/7,H*26],'#244f60',1.4);
  for(let k of [0,1,2]){
   const x=120+k*23;
   face([x,0,76],[x+8,0,76],[x+57,0,188],[x+49,0,188],'#eeffff37',null)
  }
  box(-3,-3,H*26,L+6,D+6,6,'#d6e4e6','#688793','#4c6d7a');
  box(52,37,H*26+6,85,68,20,'#e3ebea','#b9cccf','#8aa5ae');
  box(47,33,H*26+26,95,77,4,'#eef5f4','#638595','#72959e');
  for(let x of [162,195])box(x,36,H*26+6,25,46,12,'#ecf4f5','#aac0c4','#658996');
  for(let k=2;k<5;k++){
   const z=k*H,lit=k===2?low:low*S(t,.6*(k-2),1.25*(k-2)+.45);
   if(k>2&&t<.6*(k-2))continue;
   for(let j=4;j<10-(k-2);j++){
    const x=j*L/11;face([x,0,z+3],[x+20,0,z+3],[x+20,0,z+H],[x,0,z+H],lit>.1?'#7d3824':'#636b6a',ink,.9);
    flame(...P(x+10,0,z+3),30,39,lit*(.68+.24*Math.sin(2.7*j)),j+5*k)
   }
  }
  // Helical lines on the pipes represent the installation, not fire paths.
  const rect=[P(42,0,0),P(84,0,0),P(84,0,H*26),P(42,0,H*26)];
  poly(rect,'#123645',ink,1.5);
  for(let x of [50,60,69,76]){
   segment([x,0,0],[x,0,H*26],'#85a2a9',x===69?6:3.8);
   segment([x-1,0,0],[x-1,0,H*26],'#ccddda',1.2)
  }
  for(let k=0;k<26;k++)segment([44,0,k*H+3],[81,0,k*H+3],'#5a7b87',2.25);
  mask(rect,()=>{
   const A=P(63,0,2*H),B=P(63,0,16*H);
   fade(S(t,.94,2.3),()=>{
    c.fillStyle=grad(...A,...B,'#b637227d','#fa8932bb','#dd6a2699');
    const top=P(63,0,yFloor*H)[1];c.fillRect(A[0]-23,top,46,A[1]-top);
    smoke([[...A,12,15,.8,1.3],[...B,20,22,.75,10.45]],50,19,.15);
    for(let i=0;i<5;i++){
     const k=yFloor-i*.54;
     if(k>=2)flame(...P(61+Math.sin(i*29)*8,0,k*H),25,30,(.86-i*.115)*(1-.35*high),i)
    }
   })
  });
  for(let x of [42,84])segment([x,0,0],[x,0,H*26],'#144253',2.2);
  if(t<5.9)fade(low,()=>smoke([[...P(126,0,H*3),10,14,.8,.4],[...P(135,0,H*5),25,24,.59,2],[...P(162,0,H*7),38,35,0,3.6]],28,3,.28));
  if(high){
   for(let k=16;k<=26;k++){
    const z=(k-1)*H,when=k===16?10.64:12.9+(k-16)*.595,front=k===16?high:S(t,when-.48,when+.38);
    if(!front)continue;
    fade(front,()=>{
     for(let j=(k===16?4:7);j<11;j++){
       const x=j*L/11;
       face([x,0,z+3],[x+20,0,z+3],[x+20,0,z+H],[x,0,z+H],'#6f4436','#263e47',1.1);
       const a=cl(.84-.048*Math.max(0,fireFront-k)+.30*Math.cos(j*4.52+t*3+2.1*k));
       flame(...P(x+9,0,z+2),34,47,a,13*k+j)
     }
     for(let j=0;j<4;j++){
       let d=j*D/7;face([L,d,z+2],[L,d+19,z+2],[L,d+19,z+H],[L,d,z+H],'#773b25','#294a57',1);
       flame(...P(L,d+12,z+2),28,45,.56+.3*Math.cos(3*k+4.22*j+3*t),j+7*k)
     }
    })
   }
   const h=fireFront*H;
   smoke([[...P(202,0,h-14),19,13,.82,11],[...P(221,0,h+23),39,30,.75,11.65],[...P(242,0,h+48),58,47,.49,12.36],[...P(315,0,h+98),72,55,0,13.6]],46,12,.26);
   for(let j=0;j<4;j++)flame(...P(175+j*17,0,h-13),34,47,.91,7*j)
  }
  const levels=[3,5,16,26];
  for(let v of levels){
   const y=P(0,0,(v-.5)*H)[1],on=v===3&&!side||v===5&&t>2.5&&t<5.5||v===16&&side||v===26&&fireFront>25;
   const color=on?RUST:NAVY;
   text(v+'F',63,y,21,color,'right',4);stroke([[71,y],[112,y]],color,1.5);disc(114,y,3.3,color)
  }
  const bottom=side?(Math.max(16,Math.floor(fireFront))-1)*H:(Math.floor(yFloor))*H;
  const focus=side?[[149,0,bottom],[L,0,bottom],[L,D*.6,bottom],[L,D*.6,bottom+H],[L,0,bottom+H],[149,0,bottom+H],[149,0,bottom]]:[[39,0,bottom],[88,0,bottom],[88,0,bottom+H*1.45],[39,0,bottom+H*1.45],[39,0,bottom]];
  const frame=focus.map(v=>P(...v));stroke(frame,'white',5);stroke(frame,'#c04819',2.8);
  tag('A 棟  ·  地上 26 層',258,597,NAVY,'center')
 }
 function detail(){
  // Three orthogonal axes, in model units. Near wall and roof removed.
  const P=(x,y,z)=>[550+x+.536*y,486+.133*x-.277*y-z],H=166,W=426,D=251;
  const {box,face,segment}=project(P),z0=H;
  const grey='#b8ccd3',moss='#587782',trim='#2c596d';
  function slab(z){
    const finish='#f2efe7';
    const slabpart=(x,y,w,d)=>box(x,y,z-12,w,d,12,finish,grey,moss,'#758c94',.93);
    if(z===0)slabpart(0,0,W,D);
    else{
     slabpart(0,111,123,D-111);slabpart(0,0,15,111);slabpart(110,0,13,111);
     slabpart(123,0,W-123,D);box(15,0,z-13,95,111,1,'#324c57','#496677','#3c555d')
    }
    for(let j=1;j<=6;j++)segment([123,j*35,z],[W,j*35,z],'#b9c3c5',.74);
    for(let x=140;x<W;x+=46)segment([x,0,z],[x,D,z],'#b9c3c5',.68);
    box(118,-1,z-12,W-117,2,4,moss,edge,ink,null)
  }
  function office(z,k){
   box(0,D-9,z,427,10,H-9,'#d5e4e7','#dfebed',grey);
   for(let x=14;x<W;x+=63)segment([x,D-10,z],[x,D-10,z+H-14],'#b7c9ce',1);
   box(125,D-15,z+78,244,6,44,'#577880','#a3c1ca','#7496a1');
   for(let x=131;x<363;x+=46)box(x,D-16,z+81,43,1,38,pale,k?'#d5ecef':'#c4dee5',moss,'#879fa7',.55);
   box(0,111,z,121,137,H-12,'#dceeef','#b7cdd3','#d3e1e2');
   for(let j=0;j<3;j++){
    const x=140+j*82;
    box(x,193,z,78,33,45,'#dae6e4','#c2d3d3','#869da5');
    for(let a=0;a<2;a++){
     box(x+2+a*38,191,z+2,35,2,40,'#dfe7e9','#edf3f1','#a2b8bf','#849da4',.56);
     segment([x+15+a*38,190,z+32],[x+24+a*38,190,z+32],moss,1.9)
    }
   }
  }
  function desk(x,y,z,j){
   const steel='#486475',shade='#8a9fa6';
   for(const q of [3,86])box(x+q,y+1,z,4,45,32,shade,steel,'#607b85',null);
   box(x+9,y+9,z,21,33,28,'#ced9d9','#afc5ca','#839ca4');
   for(let u=8;u<25;u+=8)segment([x+9,y+8,z+u],[x+29,y+8,z+u],moss,.9);
   box(x,y,z+31,94,48,4,'#dcae7b','#ac815b','#ba9069','#596d71');
   box(x+34,y+25,z+35,26,14,2,steel,trim,ink);
   box(x+45,y+30,z+37,5,4,13,steel,ink,ink);
   box(x+29,y+27,z+45,39,4,23,'#405d6b','#254653',ink);
   box(x+31,y+26,z+47,35,1,19,steel,j%2?'#83b8c7':'#9ac6cb',ink,null);
   box(x+34,y+6,z+35,29,10,1.5,shade,steel,moss);
   box(x+74,y+16,z+35,14,20,2,'#fffaf2','#b4c6c5','#b9c8ad',moss,.5);
   const a=x+51,b=y-23;
   box(a-3,b+9,z+1,5,5,19,moss,steel,ink);
   for(let d of [-12,12])segment([a,b+11,z+5],[a+d,b+10,z+2],steel,3);
   box(a-12,b,z+19,24,25,5,'#467887',trim,ink);box(a-12,b,z+23,24,5,22,'#578492','#406875',trim)
  }
  function shaft(z){
   box(0,0,z,12,112,H,'#d7e4e7','#89a4b1','#b4c5cc');
   box(12,104,z,100,7,H,'#d8eaed','#395562','#324751');
   box(110,0,z,13,111,24,pale,grey,moss);
   box(110,0,z+111,13,110,H-113,pale,grey,moss);
   box(110,0,z+24,13,14,87,pale,grey,moss);
   box(110,91,z+24,13,19,87,pale,grey,moss);
   for(let x of [26,43,63,78,88,97]){
     const q=P(x,29,z),v=P(x,29,z+H),r=x===63?12:x<63?6:4;
     stroke([q,v],ink,r+2);stroke([q,v],x<63?'#b67754':'#7799a6',r);
     stroke([[q[0]-1.5,q[1]],[v[0]-1.5,v[1]]],'#d3dbd8',1.25)
   }
   for(let a of [19,116])box(21,12,z+a,82,4,5,'#d1e1e2','#6d8e98',ink);
   segment([110,11,z+24],[110,11,z+110],'#963e1f',2)
  }

  function facade(z,broken){
   // Slab ends inboard of the curtain wall. The slot is open at the edge.
   const x=W+18;
   for(let j=0;j<5;j++){
    const b=j*50;
    if(!broken||j===4){
     face([x,b,z+14],[x,b+50,z+14],[x,b+50,z+H-6],[x,b,z+H-6],j%2?'#61a5bd62':'#9bd7e471','#497382',1.05);
     face([x,b+4,z+41],[x,b+11,z+41],[x,b+40,z+H-11],[x,b+34,z+H-11],'#ffffff71',null)
    }else{
     poly([[x,b,z+H-6],[x,b+50,z+H-6],[x,b+36,z+H-35],[x,b+30,z+H-19],[x,b+17,z+H-52],[x,b+10,z+H-17]].map(p=>P(...p)),'#bbdee6bd',blue,.9);
     face([x,b,z+14],[x,b+50,z+14],[x,b+40,z+29],[x,b+13,z+18],'#addbe2ba',edge,.8)
    }
    box(x,b,z,4,3.6,H,'#d9eeee','#4c7282','#325466');
    face([x,b,z],[x,b+50,z],[x,b+50,z+14],[x,b,z+14],'#6092a3',trim)
   }
   box(x,D,z,4,3,H,'#d9eeee','#4c7282','#325466');
   box(x,-1,z+H-6,7,D+2,5,grey,'#557987',moss)
  }
  function inRoom(z,power,age,k){
   if(!power)return;
   const heatX=k?299:239;
   fade(power,()=>{
    mask([P(120,0,z+2),P(W,0,z+2),P(W,D,z+2),P(W,D,z+H-12),P(119,D,z+H-12),P(119,12,z+H-12)],()=>{
     smoke([[...P(heatX,58,z+35),14,18,.79,age],[...P(heatX,60,z+115),30,34,.84,age+.52],[...P(heatX+22,60,z+135),43,27,.84,age+.83],[...P(W-8,95,z+137),69,34,.47,age+1.82]],48,7+z,.34);
     smoke([[...P(heatX,60,z+64),21,19,.79,age],[...P(heatX-24,64,z+120),33,36,.86,age+.56],[...P(109,50,z+112),42,32,.56,age+1.59]],32,44,.3);
     for(let j=0;j<8;j++){
      const x=heatX-48+16*j;
      flame(...P(x,48,z+30),58,85+(j%3)*17,power*(.58+.26*Math.cos(4*j+t*2)+.12),j*5)
     }
    })
   })
  }
  shadow(854,516,334,51);
  for(let k=0;k<2;k++){
   const z=k*H,light=side?(k?S(t,14.1,15.9):high):k?0:low;
   slab(z);office(z,k);
   for(let y of [133,39])for(let x of [152,281])desk(x,y,z,x+k);
   shaft(z);inRoom(z,light,side?(k?13.92:10.65):-.34,side);
   if(k===1){
    // A strip of exposed slab makes the space behind the mullion visible.
    box(W-4,0,z-14,4,D,15,'#e59558','#a24918','#b5622d',RUST,.8)
   }
   facade(z,side&&(k?t>=15:t>=12.4))
  }
  // Perimeter beams remain when the roof is cut away.
  box(0,D-13,2*H-9,W+7,14,10,'#e9f2f0','#829ca4','#6e858e');
  box(0,0,2*H-8,12,D,9,'#dce8e7','#829ca4','#647c87');
  box(110,0,2*H-10,14,110,10,'#e3eeed','#9cb6c0','#688593');
  // Hot products travel both within the shaft and through a hatch opening.
  if(t>1){
   const rise=cl((t-1.2)/3.2),chaseHeat=S(t,.92,2.1)*(1-.52*S(t,12.3,16));
   fade(chaseHeat,()=>{
    if(!side)fade(1-S(t,3.3,4.9),()=>smoke([[...P(199,48,93),21,23,.71,1.05],[...P(122,39,92),26,22,.72,1.67],[...P(65,27,96),17,19,.67,2.4]],21,40,.47));
    mask([P(14,0,3),P(111,0,3),P(111,16,2*H),P(14,16,2*H)],()=>{
     smoke([[...P(64,22,24),13,20,.72,1.33],[...P(58,20,123),24,31,.66,2.17],[...P(59,20,189),27,29,.86,2.8],[...P(56,16,311),35,44,.71,4.38],[...P(52,18,350),40,47,.2,4.8]],58,36,.26);
     for(let j=0;j<7;j++){
       const a=j*41+12;
       flame(...P(49+14*Math.sin(41*j),17,a),38,71,S(317*rise-a,-40,35)*(.68+.13*Math.sin(j+t*3)),j*12)
     }
    });
    if(side){
     smoke([[...P(75,29,65),18,17,.66,10.36],[...P(120,28,86),21,27,.83,10.9],[...P(185,32,119),55,36,.63,11.63],[...P(280,38,129),55,40,.22,12.06]],34,4,.43);
     for(let j=0;j<5;j++)flame(...P(106+23*j,20,39),49,97,S(t,10.35+j*.19,11.12+j*.19)*.72,21*j)
    }
   })
  }
  if(glass){
   // Smoke and plume turn out of the broken pane then upward. Hot products
   // can also pass through the gap between slab and perimeter glazing.
   smoke([[...P(403,40,75),24,20,.67,12.03],[...P(481,46,108),41,32,.82,12.46],[...P(509,54,196),58,61,.9,13.03],[...P(551,38,336),76,72,.6,13.83],[...P(640,42,485),90,93,0,15.11]],56,27,.36);
   smoke([[...P(421,12,113),10,13,.65,11.62],[...P(431,12,H),8,17,.82,12.2],[...P(429,13,H+34),14,19,.78,12.79],[...P(399,23,H+110),37,41,.65,13.4]],32,51,.36);
   for(let j=0;j<8;j++){
    const x=431+j*10;
    flame(...P(x,37,39+j*9),72,118+j*11,glass*(.80+.12*Math.sin(j+t*3)),27*j)
   }
   for(let j=0;j<4;j++)flame(...P(428-18*j,9,H+5),50,94,S(t,13.33+j*.21,13.99+j*.21)*.84,j+9)
  }
  // Labels stay fixed to the construction, independent of the moving smoke.
  const title=side?'帷幕牆與樓板交接處':'管道間剖面';
  tag(title,535,37,NAVY);
  const desc=side?(t<13?'約 13 小時後，16 樓再起火':'16 樓至 26 樓約 2.5 小時'):(t<3.6?'3 樓辦公室起火':'低樓層受控，管道間仍在燃燒');
  text(desc,1225,37,21,RUST,'right',4);
  stroke([[536,65],[1225,65]],'#c0d2d8',1.5);
  if(side){
    lab('管道間竄出火煙',518,565,[[637,546],[664,510],P(126,28,67)],RUST,21);
    lab('樓板邊緣留縫',814,592,[[932,573],[980,546],P(435,3,H-5)],RUST,21);
    lab(glass?'破窗噴焰':'玻璃帷幕',1104,571,[[1152,551],[1152,459],P(glass?485:451,42,95)],glass?RUST:NAVY,21)
  }else{
    lab('管道間',518,104,[[598,101],[617,117],P(55,16,303)],TEAL,22);
    lab('電纜與管線',519,562,[[575,542],[587,507],P(50,18,59)],NAVY,21);
    lab('檢修口未封閉',746,588,[[815,565],[773,510],P(122,21,73)],RUST,21);
    lab('樓板貫穿處未填塞',781,270,[[774,270],[736,270],P(87,7,H-5)],RUST,20)
  }
 }
 c.save();
 if(stacked)c.translate(123,-9);
 tower();c.restore();
 if(!stacked)stroke([[483,29],[483,593]],'#d9e5e7',1.3);
 c.save();if(stacked)c.translate(-490,581);detail();c.restore();
}
})(typeof module!=='undefined'?module.exports:window);
