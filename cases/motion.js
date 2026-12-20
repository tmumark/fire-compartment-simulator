/* Spatial teaching scenes. All timing is normalized for narration. */
(function(root){
'use strict';
const NAVY='#11354a',TEAL='#006d65',RUST='#ae3612',W='#fff',INK='#34305a',SZ={xizhi:[1250,620],wei:[825,564],chi:[710,463],india:[700,430],glasgow:[1390,548],plant:[1200,600],bass:[690,490]};
const interp=(a,b,t)=>a+(b-a)*t,cl=(x)=>Math.max(0,Math.min(1,x)),S=(x,a=0,b=1)=>{let t=cl((x-a)/(b-a));return t*t*(3-2*t)},sin=Math.sin,cos=Math.cos;
const indiaIndex=t=>Math.min(60,Math.round(Math.max(0,t-1.15)*6.3))
function draw(c,I,key,t,opt={}){
 let [w,h]=SZ[key];const stacked=key==='xizhi'&&c.canvas.width<c.canvas.height;
 if(stacked){w=762;h=1190}
 t=Math.min(t,key==='xizhi'?20:key==='plant'?15:12);
 c.save();c.scale(c.canvas.width/w,c.canvas.height/h);c.fillStyle=W;c.fillRect(0,0,w,h);c.lineCap='round';c.lineJoin='round';c.textBaseline='middle';c.imageSmoothingEnabled=true;
 const mask=(pts,fn)=>{c.save();c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip();fn();c.restore()}
 function fade(a,fn){if(a<=0)return;c.save();c.globalAlpha*=cl(a);fn();c.restore()}
 function stroke(pts,color,width,dash=[],offset=0){
 c.save();c.beginPath();for(let [x,y] of pts)c.lineTo(x,y);c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.lineDashOffset=offset;c.stroke();c.restore()}
 function disc(x,y,r,color,outline=W,l=1.4){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();if(l>0){c.strokeStyle=outline;c.lineWidth=l;c.stroke()}}
 function text(msg,x,y,size,col=NAVY,align='left',sw=0){
 c.save();c.textAlign=align;c.font='700 '+size+'px "PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif';
 if(sw>0){c.lineWidth=sw;c.strokeStyle=W;c.strokeText(msg,x,y)}c.fillStyle=col;c.fillText(msg,x,y);c.restore()}
 function lab(msg,x,y,pts,col=NAVY,size=19){
  if(opt.labels===false)return;
  stroke(pts,W,4.15);stroke(pts,col,1.95);disc(...pts.at(-1),4.1,col);text(msg,x,y,size,col,'left',4.5)}
 function halo(x,y,r,opacity,s='255,113,10',vert=1){if(opacity<=0)return;
 c.save();c.translate(x,y);c.scale(1,vert);let v=c.createRadialGradient(0,0,0,0,0,r);v.addColorStop(0,'rgba('+s+','+cl(opacity)+')');v.addColorStop(.5,'rgba('+s+','+cl(.57*opacity)+')');v.addColorStop(1,'rgba('+s+',0)');c.fillStyle=v;c.fillRect(-r,-r,2*r,2*r);c.restore()}
 function flame(x,y,width,height,power,seed=0){
 if(power<=0.003)return;
 const H=height*(.35+.65*power)*(.95+.087*sin(6*t+seed)+.052*sin(13*t+.74*seed)),B=width*(.45+.55*power);
 fade(power*2,()=>{
 halo(x,y-H*.31,B*.83,key==='plant'?.075:.46,'255,102,5',Math.max(1,H/B*.82));
 let k=(t*15+seed*3.835)%24,n=k|0,m=k%1;
 for(let [j,a] of [[n,1-m],[(n+1)%24,m]])fade(Math.sqrt(a),()=>c.drawImage(I.fire,0,j*186,120,186,x-B*.5+sin(seed+t*7)*B*.027,y-H*.87,B,H));
 })
 }
 // Each row is a projected point on a routed volume, with radii, opacity and arrival time.
 function smoke(pts,count,salt=0,rate=.094){
 const a0=pts[0][5];if(t<=a0)return;
 let phase=(t-a0)*rate, head=pts.at(-1)[5];
 for(let k=0;k<count;k++){
  let u=(k/count+phase)%1;
  let now=interp(a0,head,u);if(now>t)continue;
  let i=1;while(i<pts.length-1&&pts[i][5]<now)i++;
  let p=pts[i-1],q=pts[i],f=cl((now-p[5])/(q[5]-p[5]||.001));
  let [x,y,rx,ry,a]=p.map((v,j)=>interp(v,q[j],f));
  let seed=k*87.78+salt,rad=.94+.18*sin(4.56*seed+t*1.28);
  let grow=S(t-now,0,.72);
  let alpha=a*grow*S(u,0,.073)*S(u,1,.90);
  if(alpha<.002)continue;
  let sc=(.50+.50*grow)*rad;
  let j=(k*7+salt)%12,sw=I.fog.width;
  c.save();c.translate(x+rx*.18*sin(t*2.56+seed),y+ry*.2*cos(t*1.64+seed*2.1));c.rotate(.45*sin(seed+1.39*t));c.globalAlpha*=cl(alpha);c.drawImage(I.fog,0,sw*j,sw,sw,-rx*sc,-ry*sc,2*rx*sc,2*ry*sc);c.restore();
 }
 }
 function wei(){
 c.drawImage(I.wei,0,0,825,564);c.save();c.translate(-30,-112);
 let f=.33+.67*S(t,.3,4.4);
 mask([[155,471],[280,416],[724,444],[765,532],[351,516],[170,516]],()=>{
 smoke([[194,478,27,28,.65,.15],[264,459,52,31,.55,1.6],[370,457,67,36,.49,3.7],[555,476,62,41,.43,6.3],[682,503,49,38,.14,9.7]],38,2,.084)
 halo(237,482,74,.27*f)
 });
 smoke([[194,501,25,19,.44,.09],[232,446,49,41,.7,1.6],[265,405,45,49,.71,2.77],[311,340,48,52,.77,3.81],[359,263,55,48,.8,5.2],[422,230,74,41,.65,6.7],[523,213,81,41,.48,8.3],[674,236,74,38,.27,10.6]],52,3,.10);
 smoke([[350,277,37,26,.60,5.06],[307,256,48,41,.42,6.9],[220,242,64,35,.34,8.58],[142,222,50,28,.09,10.6]],23,1);
 flame(202,520,89,105,f,8);flame(182,520,45,63,S(t,2,5),3);
 fade(S(t,.3,1.53),()=>{
 let pts=[[536,280],[488,290],[417,299]];
 stroke(pts,W,10);stroke(pts,TEAL,6.5,[12,10],-t*22);stroke([[428,290],[416,299],[430,306]],W,10);stroke([[428,290],[416,299],[430,306]],TEAL,6.2)
 });
 fade(S(t,4.8,5.3),()=>{for(let d of [11,5.8])for(let k of [1,-1])stroke([[382,304-k*10],[402,304+k*10]],d>8?W:'#bd2813',d)});
 fade(S(t,8.6,9.8),()=>{for(let [x,y,n] of [[246,221,34],[514,187,17],[722,236,6],[692,506,7]]){disc(x,y,26,INK,W,3);text(String(n),x,y+.7,27,W,'center')}});c.restore()
 }
 function chi(){
 c.drawImage(I.chi,0,0,710,463);let f=.26+.74*S(t,.2,3.65);
 mask([[564,361],[564,333],[612,345],[612,276],[619,251],[599,236],[607,204],[647,215],[656,341],[611,388]],()=>{
 smoke([[598,365,17,18,.54,.08],[625,315,22,28,.69,1.9],[626,256,21,29,.69,3.66],[611,193,21,23,.58,4.8]],28,6,.186);
 halo(599,368,47,f*.64);flame(599,377,44,63,f,1);flame(609,378,20,47,f*S(t,2,4),10)
 });
 smoke([[624,253,21,22,.51,3.81],[614,199,22,33,.69,4.68],[588,193,28,28,.73,5.18],[540,220,35,30,.72,5.75],[429,191,48,33,.67,6.85],[289,161,50,31,.6,8.04],[169,133,49,29,.59,9.5],[69,110,36,26,.43,11.1]],61,3,.084);
 if(t>2)halo(575,297,25,S(t,2.1,2.6)*(.27+.08*sin(t*4)),'19,207,183',1.4);
 lab('二樓走廊',16,50,[[98,49],[109,49],[171,142]]);
 lab('地下室起火',557,443,[[604,424],[600,363]],RUST);
 lab('一樓防火門',305,420,[[405,417],[444,417],[575,297]],TEAL);
 lab('二樓梯口無門',524,47,[[585,64],[585,84],[571,214]],RUST)
 }
 function india(){
 let n=indiaIndex(t),drop=Math.pow(cl((n-49)/11),2);
 if(I.india)c.drawImage(I.india,0,0,w,h);else I.people(c,n);
 let f=.36+.64*S(t,.25,3.12),r=S(t,4.1,6.7);
 halo(522,315,66,f*.51);halo(486,239,93,r*.51);
 smoke([[530,315,19,20,.34,.05],[519,234,26,34,.6,1.65],[496,169,31,44,.63,2.95],[481,103,43,55,.5,4.16],[440,26,60,54,.11,6.02]],32,7,.151);
 smoke([[508,215,28,29,.61,3.63],[466,118,49,41,.72,5.7],[449,84,51,46,.54,6.4],[416,24,66,41,.11,8.29]],23,9,.138);
 flame(531,342,46,76,f,6);flame(526,263,56,78,S(t,1.7,3.4),2);flame(550,254,42,63,S(t,2.4,4.1),12);
 for(let i=0;i<8;i++){
 let k=i/7,l=4.21+k*4.55,a=S(t,l-.67,l+.421);
 let x=496-k*114,y=168-28*k+drop*(81-46*k);
 halo(x,y-15,45,.36*a);
 flame(x,y,59,87+sin(i)*16,a,i+2);
 if(i<6)flame(517-113*k,123-25*k+drop*(83-49*k),64,67+(i%3)*6,a,i+12)
 }
 lab('學童下樓',15,142,[[100,142],[109,142],[212,243]],TEAL);
 lab('廚房起火',360,405,[[446,403],[466,403],[533,331]],RUST);
 lab(t<4.4?'一樓大門':'一樓大門回堵',30,387,[[99,369],[99,353],[119,280]],t<4.4?NAVY:RUST);
 lab(n<51?(t<5?'教室草頂':'火延燒到草頂'):'教室草頂坍塌',545,88,[[540,88],[518,88],[446,136+drop*55]],t<5?NAVY:RUST)
 }
 function bay(full,brew){
 const picture=I[(brew?'b':'g')+(full?'s':'g')];
 const base=()=>c.drawImage(picture,0,0,690,434);base();
 let color=full?TEAL:RUST,x=brew?119:138,heat=S(t,.2,4.45),f=.29+.71*heat;
 // Occlude the fire and the smoke layer at the actual partition silhouette.
 const front=[[39,101],[42,311],[285,353],[285,full?133:219],[full?354:393,full?88:150],[371,85],[98,46]];
 mask(front,()=>{
 halo(x,233,170,.46*f);halo(222,142,136,.55*heat);
 smoke([[x,266,37,45,.45,.16],[x+14,141,62,80,.61,1.45],[168,100,83,62,.69,2.19],[231,104,86,74,.72,3.32],[321,129,62,69,.75,4.52],[371,119,56,64,.61,5.3]],36,9,.136);
 smoke([[x,208,46,57,.41,1.55],[105,123,74,68,.59,2.82],[48,121,57,78,.58,4.37],[22,204,46,72,.3,8.8]],23,5,.114);
 smoke([[197,231,62,48,.21,5.4],[236,170,94,81,.42,7.5],[311,157,79,65,.6,9.2]],15,4,.086)
 flame(x,288,102,207,f,1);flame(x+24,282,71,136,f,5);
 for(let j=0;j<(brew?2:5);j++){
 let a=S(t,1.68+j*.59,4.3+j*.66);let k=x+(j%2?1:-1)*(Math.floor(j/2)+1)*29;
 flame(k,266+sin(j)*21,89,142+33*sin(j*4),a*.98,j+6)}
 for(let j=0;j<9;j++){
 let xx=82+25*j, yy=128+j*4.2+sin(j*3.74)*9, power=S(t,2.23+j*.31,4.3+j*.26);
 flame(xx,yy,91,115+24*cos(j*4),power,j+2);
 if(!brew&&j>1&&j<7)flame(xx,207+sin(j)*11,98,139,power*.95,j+9)
 }
 });
 if(!full){
 mask([[274,132],[549,171],[618,139],[623,319],[428,355],[307,339],[305,229],[391,161],[367,155],[281,216]],()=>{
  smoke([[277,163,57,43,.76,4.1],[352,159,50,47,.74,5.05],[417,167,69,62,.66,6.12],[510,179,83,65,.67,7.48],[607,180,96,67,.55,8.95],[678,225,75,73,.31,10.3]],37,8,.112)
  smoke([[330,170,40,40,.43,5.01],[416,179,68,65,.52,6.85],[521,211,105,97,.55,9.05],[611,237,86,94,.29,11.62]],28,10,.086)
  let burn=S(t,7.41,10.12);halo(429,203,166,.56*burn);
  for(let j=0;j<6;j++)flame(299+32*j,187+9*sin(j),93,103,S(t,6.61+j*.46,8.45+j*.41),j+15);
  for(let j=0;j<4;j++)flame(380+j*32,270+18*sin(j),99,177,S(t,8.05+j*.52,9.9+j*.45),j*2+7)
 })
 }
 // The cut face, lintel and joists stay in front of the moving layer.
 mask([[31,95],[555,166],[555,176],[31,104]],base)
 mask([[286,full?134:218],[301,full?137:219],[302,361],[285,359]],base)
 mask([[550,166],[560,166],[560,385],[550,385]],base)
 if(full){
  stroke([[294,354],[294,136],[359,93]],'#e7fff3',4)
  stroke([[294,354],[294,136],[359,93]],'#29cfad',2.25)
 }else{
  stroke([[293,139],[293,216]],W,4,[7,6]);stroke([[293,139],[293,216]],'#c64810',2.4,[7,6])
 }
 if(brew){
 lab(full?'防火區劃牆':'假設牆頂留縫',426,25,[[420,25],[388,25],[331,full?177:173]],color,20.5)
 text('主廠房',162,419,23,RUST,'center',4);text('裝瓶區',485,420,23,NAVY,'center',4)
 }else{
 lab(full?'牆頂密接':'牆頂缺口',433,25,[[426,25],[391,25],[312,full?125:169]],color,21)
 }
 }
 function pair(){
 let wall=opt.walls||[false,true]
 for(let i=0;i<2;i++){
 let full=wall[i],col=full?TEAL:RUST;
 c.save();c.translate(i*700,0);text(full?'區劃牆完整封至頂部':'區劃牆未到頂',344,22,31.5,col,'center')
 c.translate(0,48);bay(full,false);
 let msg=t<2.6?'左側倉間起火':t<4.8?'熱煙在頂部向兩側擴散':full?'牆頂封閉，火煙留在起火側':t<7.3?'煙從牆頂缺口進入鄰區':'火勢越過牆頂，延燒到鄰區';
 text(msg,344,461,26,t<4.8?NAVY:col,'center');c.restore()
 }
 stroke([[695,21],[695,523]],'#d3dfe2',1.8)
 }
function aerial(){
 // Local model coordinates. The bend follows the two long legs of the photographed enclosure.
 let intact=opt.wall!==false;
 const P=(x,y,z=1.30)=>[600+38.45047*x+11.0255*y,300+6.939*x-24.20*y-31.084*(z-.51)];
 let mainWall=[[140,237],[946,382],[1034,190]],B=[[88,406],[201,44],[1109,204],[984,552]];
 let fStart=1.53, t0=t-fStart;
 let travel=(x,y)=>Math.hypot((x+5.12)*.401,(y-2.31)*.94)+.16*sin(3.125*x-1.754*y);
 let haloWidth=Math.min(1,Math.max(0,(t-1)/4)),pre=intact?I.plant:(I.open||I.plant);
 c.drawImage(pre,0,0,1200,600);
 function spreadWave(start,extra=0){
 let points=[];for(let i=0;i<164;i++){
 let a=i*Math.PI/82,age=Math.max(0,start+.07*sin(i*43)+.111*sin(i*15.31)+.141*cos(i*.922)+extra);
 points.push(P(-5.12+age*2.49*cos(a),2.31+age*1.066*sin(a),1));
 }return points
 }
 if(t0>1.19)mask(spreadWave(t0-1.2),()=>c.drawImage(intact?I.ruin:(I.over||I.ruin),0,0,1200,600));
 let bad=t-7.1;
 if(!intact&&bad>1.1){
 let poly=[];for(let i=0;i<152;i++){let a=i*Math.PI/76,b=Math.max(0,bad-1.1+.044*sin(i*3.75)+.094*cos(i));poly.push(P(-2+b*3.57*cos(a),-2.01+b*1.88*sin(a)))}
 mask(poly,()=>c.drawImage(I.lost,0,0,1200,600));
 }
 // Plumes rise above the roof and drift away from the protected foreground.
 let fog=(x,y,d,salt,amp=1)=>{
 let [px,py]=P(x,y);let e=t-d;
 let u=S(e,0,1.2)*S(t,14.63,10.35)*S(e,12,7.5)*amp;
 if(u<.008)return;
 fade(u,()=>smoke([[px,py,42,26,.41,d],[px-14,py-40,66,51,.59,d+.7],[px-58,py-93,82,74,.59,d+1.6],[px-126,py-164,112,98,.45,d+2.93],[px-234,py-270,152,109,.12,d+4.2]],27,salt,.14))
 }
 fog(-5.12,2.31,.38,11,.94);
 for(let j=0;j<10;j++){let x=-10+j*2.05,y=3.7+1.53*sin(j*91.7);fog(x,y,travel(x,y)+1.43,1+j,.92)}
 for(let j=0;j<6;j++){let x=-9+j*3.4,y=.442+.52*sin(79*j);fog(x,y,travel(x,y)+1.78,j+3,.53)}
 if(!intact)for(let j=0;j<6;j++){let x=-10+j*4.07;fog(x,-3.69,7.4+Math.abs(x+2)*.28,5+j,.90)}
 let power=S(t,13.46,10.18);
 mask(intact?[[140,237],[169,82],[175,-30],[1046,-80],[1034,190],[946,382]]:[[84,349],[131,-71],[1160,-71],[1102,225],[980,509]],()=>{
 let start=P(-5.12,2.31);flame(...start,78,96,(.18+.82*S(t,.14,2.4))*S(t,9.24,5.66),4);
 function row(x,y,age,k){
 if(age<0||power<.01)return;
 let p=S(age,0,1)*S(age,9,5.33)*power;
 if(p<.006)return;let [a,b]=P(x,y);let q=1.08+.36*sin(743*k+t*1.61);
 let r=.73+.35*cos(k*3.64)+.15*sin(t*2.15+k);
 let big=1+.51*sin(k*132.79);let level=p*(.65+.33*Math.sin(k*23.19+t*1.373));
 flame(a+8*cos(k*27),b,112*q,102*q*big,level,k);
 flame(a-7*sin(k*132),b+6*sin(k*5.25),78*q,119*q*r,p*.73,k+5);
 if(age<2.68)halo(a,b-4,44,.25*S(age,0,.56)*S(age,2.69,1)*power,'255,93,1',.52)
 }
 for(let k=0;k<6;k++)for(let j=0;j<18;j++){
 let x=-10.83+j*1.14+.245*sin(j*4.1+k),y=5.63-k*1.393+.188*sin(j+k*45);
 row(x,y,t0-travel(x,y),k*19+j);
 }
 if(!intact)for(let k=0;k<4;k++)for(let j=0;j<20;j++){
 let x=-11+j*1.141+.244*cos(j+k*2.82),y=-2.06-k*1.208+.208*sin(j+k);
 row(x,y,bad-Math.hypot((x+2)*.28,(y+2.01)*.535),k*20+j)
 }
 if(!intact)for(let j=0;j<6;j++)row(10.47,-1.59+j*1.413,bad-3.53-j*.241,j+2);
 })
 for(let n=0;n<7;n++){
 let x=-9.48+n*3.11,y=1.536+1.32*sin(2.661*n),d=travel(x,y)+1.871;
 fog(x,y,d,10+n,.61);
 }
 let glow=S(t,3.5,7.0)*S(t,13.7,11.7);
 if(intact){
 stroke(mainWall,'rgba(248,255,250,.91)',10+glow*2);
 stroke(mainWall,'#00665c',7.1+glow);
 stroke(mainWall,'#55eac9',2.15+glow*2);
 }else{stroke(mainWall,'#fff',5,[10,10]);stroke(mainWall,'#a53910',2.9,[10,10])}
 if(opt.labels!==false){
 let bright= t<2.28?'主廠房':t<10.98?'火沿屋頂隔熱層蔓延':'主廠房大面積燒損';
 let tagx= t<2.28?643:540,tagy=t<2.28?165:184;
 text(bright,tagx,tagy,31.7,t<2.28?NAVY:W,'center',0.01);
 if(t>=2.28){
  c.save();c.textAlign='center';c.lineWidth=6;c.font='700 31.7px "PingFang TC","Microsoft JhengHei","Noto Sans TC",sans-serif';c.strokeStyle='rgba(23,39,47,.91)';c.strokeText(bright,tagx,tagy);c.fillStyle=W;c.fillText(bright,tagx,tagy);c.restore()
 }
 if(t<2.28)text(bright,tagx,tagy,31.7,NAVY,'center',6)
 text(!intact&&t>8.4?'裝瓶區也可能受損':t<9?'裝瓶區':'裝瓶區得以保留',520,361,31,intact?TEAL:RUST,'center',7);
 let col=intact?TEAL:RUST;
 lab(intact?'防火區劃牆':'假設沒有區劃牆',intact?882:825,73,[[954,100],[954,128],[1005,248]],col,31);
 }
}

 if(key==='xizhi')root.xizhiScene(c,t,{stroke,mask,disc,text,lab,halo,flame,smoke,fade,S,cl,NAVY,TEAL,RUST,stacked});else if(key==='plant')aerial();else if(key==='wei')wei();else if(key==='chi')chi();else if(key==='india')india();else if(key==='glasgow')pair();else{
 let full=opt.wall!==false;bay(full,true)
 let msg=full?(t<2.75?'主廠房起火':t<5.8?'火沿屋頂隔熱層擴散':'區劃牆擋住火勢，裝瓶區得以保留'):(t<4.1?'假設牆頂留縫':t<8?'熱煙越過牆頂':'火勢可能延燒至裝瓶區')
 text(msg,345,465,23.5,full&&t>5.8?TEAL:RUST,'center')
 }
 c.restore()
}
root.FireMotion={draw,SZ,indiaIndex}
})(typeof module!=='undefined'?module.exports:window)
