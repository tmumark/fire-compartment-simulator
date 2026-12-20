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
