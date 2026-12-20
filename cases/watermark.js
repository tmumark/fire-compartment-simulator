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
