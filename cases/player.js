'use strict';
const $=id=>document.getElementById(id);
const data={
xizhi:{
 tag:'臺灣汐止　東方科學園區 A 棟　｜　2001.05.12',
 title:'低樓層火勢受控，管道間的火卻燒到 16 樓',
 labels:['3F 起火','管道間延燒','16F 竄出','延燒至 26F'],at:[0,.32,.593,1],
 caption:['A 棟 3 樓辦公室起火，火勢擴大，延燒至 5 樓時受到控制。','管道間內的管材與電纜仍在燃燒，火沿著垂直空間向上蔓延。','約 13 小時後，火從 16 樓管道間竄出，室內火勢擴大，玻璃帷幕破裂。','從 16 樓燒到 26 樓只約 2.5 小時。樓板邊緣的縫隙和窗外噴焰都是延燒路徑。'],
 story:['民國 90 年 5 月 12 日凌晨，汐止東方科學園區 A 棟 3 樓辦公室起火。低樓層火勢約 2 小時受控，管道間內的火仍緩慢燃燒。建研所記載約 13 小時後，16 樓再度出現火勢。從 16 樓延燒至 26 樓約 2 小時 30 分鐘。','建研所指出管道間缺乏防火檢修門及貫穿部防火填塞，帷幕牆與樓板交接處也缺少防火構造。此例還涉及消防供水等因素。','圖中只呈現 A 棟地上 26 層。兩層剖面放大管道間、樓板邊緣與外窗。樓層事件依研究紀錄，設備位置、開口、火焰和分佈皆為示意。播放時間經壓縮，各段速度不等於真實延燒速度。'],
 links:[['內政部建研所《帷幕牆防火性能基準與評估驗證之研究》第 28–29 頁','https://ws.moi.gov.tw/Download.ashx?n=Y29tcGxldGUucGRm&u=LzAwMS9VcGxvYWQvT2xkRmlsZV9BYnJpX0dvdi9yZXNlYXJjaC85MTMvMTQ0NzkyOTg5MjEucGRm#page=22'],['建研所研究摘要　16 樓至 26 樓','https://www.abri.gov.tw/News_Content_Table.aspx?n=807&s=38283'],['建研所《帷幕牆層間縫隙構造防火性能及設計構法之研究》','https://www.abri.gov.tw/News_Content_Table.aspx?n=807&s=39474']]},

plant:{
 tag:'英國朗科恩　Bass Charrington 啤酒廠',
 title:'火沿大片屋頂蔓延，區劃牆保住了裝瓶區',
 labels:['全廠配置','屋頂延燒','大面積燃燒','火災後'],at:[0,.263,.556,1],
 caption:['沿綠色的線看，區劃牆把主廠房和裝瓶區分開。','主廠房的火勢沿著屋頂隔熱層擴散。','火勢抵達區劃牆，牆另一側的裝瓶區仍受保護。','主廠房大面積燒損，裝瓶區的屋頂仍然完整。'],
 compare:['虛線標出原來的區劃位置。','假設兩側上方連通，熱煙可能越過原來的分界。','火勢越過分界，裝瓶區也受到威脅。','假設火勢繼續蔓延，兩側都可能受損。'],
 detail:['主廠房與裝瓶區之間有一道完整的區劃牆。','火沿屋頂向隔壁延燒。','區劃牆和上方構造密接，擋住了蔓延路徑。','從牆身到牆頂，分隔都要保持完整。'],
 story:['廠商紀錄指出，英國朗科恩啤酒廠發生火災，火沿屋頂隔熱層快速延燒，區劃牆阻止火勢進入裝瓶區，部分生產得以維持。','鳥瞰圖參考講習原有的空拍照片，車輛和屋頂排列用來表現廠區規模。實際尺寸、起火位置及逐步受損範圍未經實測。局部剖面為區劃原理示意。','點選綠色牆線可切換教學假設。移除區劃牆和牆頂有缺口都是假設情境，並非本案調查結果。'],
 links:[['Durasteel 公布的啤酒廠案例','https://www.durasteel.net/case-studies/fire-barrier-stops-major-fire/']]},
glasgow:{
 tag:'格拉斯哥　Cheapside Street 威士忌倉庫　1960.03.28',
 title:'同樣的火源，牆頂的缺口讓火煙繞到另一側',
 labels:['倉間起火','熱煙聚集','煙越過缺口','鄰區受火'],at:[0,.328,.534,1],
 caption:['兩個倉間的火源相同，差別在牆頂。','兩側的火煙都在上升。','熱煙能從牆頂的缺口進入相鄰倉間。','完整的區劃牆能延緩火勢跨區蔓延。'],
 story:['當晚 7 時 15 分，消防單位接報倉庫上層有煙。約 7 時 50 分，爆炸使面向 Cheapside Street 與 Warroch Street 的兩側外牆倒塌。最初進入搜查的人員未能確認起火位置。','本圖借用威士忌倉庫情境，比較室內區劃牆頂是否連續封閉。史料記載的外牆倒塌與本圖的室內區劃屬於不同問題。此案不能證明牆頂曾有缺口，也不能用來推論防爆能力。','點選任一倉間可以更換牆體，再按「還原對照」回到一高一低。'],
 links:[['蘇格蘭消防史博物館','https://museumofscottishfireheritage.org/cheapside-street-fire-28-march-1960/'],['蘇格蘭消防救援局','https://www.firescotland.gov.uk/news/66-years-after-the-tragedy-on-cheapside-street/']]},
wei:{
 tag:'臺中　衛爾康西餐廳　1995.02.15',
 title:'木作裝修加速延燒，火煙封住二樓唯一的下樓路線',
 labels:['吧檯起火','木作延燒','樓梯受阻','消防到場','罹難分布'],at:[0,.23,.42,.73,1],
 caption:['一樓吧檯附近瓦斯外洩遇火源，旁邊就是通往二樓的主樓梯。','天花板、牆面和地板都用了木材，桌椅、沙發也成為燃料。','火煙沿主樓梯往上竄，臨街面又以固定玻璃封閉，二樓人員避難受阻。','消防隊到場時火勢已相當猛烈，後方鐵捲門也阻礙救援。','64 人罹難，其中 57 人在二樓。圖中數字為消防隊現場圖的分區人數。'],
 story:['一樓吧檯附近的火引燃室內裝修，同時向一樓其他區域及二樓蔓延。建研所記載天花板、牆面和地板均有木作，桌椅及沙發也會助燃。','報案後約 2 分鐘消防隊到場。參與救援的消防人員回憶，現場火勢猛烈，且後方鐵捲門需破壞才能進入。報案時間與起火時間不同，無法據此推算閃燃時刻。','動畫以大面積燃燒呈現火勢。場景按教學節奏壓縮，材料細部、門位、家具和各處著火順序為示意。分區人數依建研所報告第 33 頁收錄的消防隊現場圖。'],
 links:[['建研所 MOIS 881006，案情與裝修材料（第 10–11 頁）','https://ws.moi.gov.tw/Download.ashx?n=Y29tcGxldGUucGRm&u=LzAwMS9VcGxvYWQvT2xkRmlsZV9BYnJpX0dvdi9yZXNlYXJjaC8xMDgvMTQ0NzkyOTc2ODEucGRm#page=20'],['內政部《火災災害防救業務計畫》搶救概述','https://cdprc.ey.gov.tw/File/6EEC632A5B48834A#page=60'],['消防署《衛爾康大火 多年後仍心有餘悸》專訪','https://www.nfa.gov.tw/upload/pro/attachment/5dea002af6d6169a16e102eddf92e438.pdf#page=19'],['臺中市警察局消防隊現場圖（建研所第 33 頁）','https://ws.moi.gov.tw/Download.ashx?n=Y29tcGxldGUucGRm&u=LzAwMS9VcGxvYWQvT2xkRmlsZV9BYnJpX0dvdi9yZXNlYXJjaC8xMDgvMTQ0NzkyOTc2ODEucGRm#page=43']]},
chi:{
 tag:'美國芝加哥　天使聖母學校　1958.12.01',
 title:'一樓有防火門，二樓的煙卻直接進了走廊',
 labels:['地下室起火','一樓阻隔','二樓進煙','走廊受阻'],at:[0,.316,.584,1],
 caption:['北翼後樓梯底部起火，附近堆有廢紙等可燃物。','一樓防火門擋住火煙，樓梯裡的熱煙繼續上升。','二樓後樓梯口沒有防火門，熱煙進入走廊。','多間教室共用同一條走廊，疏散路線受到影響。'],
 story:['這是北翼的局部剖面。畫面省略前側部分教室，以便比較同一座後樓梯在一樓和二樓的分隔差異。','火災造成 92 名學童與 3 名修女罹難。起火位置附近有可燃物，實際引火原因未能確定。'],
 links:[['美國 NFPA 1959 年調查報告重刊','https://olafire.com/NFPAReport.asp'],['北翼校舍平面圖','https://olafire.com/schoolFloorPlans.asp']]},
india:{
 tag:'印度昆巴科納姆　Kumbakonam 學校　2004.07.16',
 title:'一樓出口回堵，二樓草頂在疏散完成前坍塌',
 labels:['廚房起火','學童下樓','出口回堵','草頂坍塌'],at:[0,.28,.61,1],
 caption:['午餐廚房和教室緊鄰，兩處都使用草頂。','樓上的學童必須經樓梯走到一樓。','出口附近聚集人潮，後面的學童仍在等候。','疏散需要更多時間，教室能維持安全的時間卻縮短了。'],
 story:['火勢從廚房一帶延燒至教室，疏散時出口出現擁擠，草頂在學童撤離前坍塌。','畫面以簡化的竹架、草頂和樓梯說明受火後的支撐與避難問題。模型中的人數、位置及屋頂下陷方式均為示意。'],
 links:[['印度內政部國會說明','https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=2599'],['印度最高法院判決','https://api.sci.gov.in/jonew/bosir/orderpdfold/847970.pdf#page=1']]}}
const model=$('model'),ctx=model.getContext('2d',{alpha:false}),range=$('range'),A=window.FireMotion,params=new URLSearchParams(location.search),cache={},loaded={};
let key='plant',detail=false,wall=true,walls=[false,true],fraction=0,speed=1,running=true,ready=false,order=0,last=0,paintAt=0,hold=0,loopID=0,prevMsg='',hiddenPause=false;
const scene=()=>key==='plant'&&detail?'bass':key, duration=()=>scene()==='wei'?16:scene()==='xizhi'?20:scene()==='plant'?15:12;
function asset(id){return cache[id]??=new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>{loaded[id]=i;resolve(i)};i.onerror=()=>{delete cache[id];reject(new Error(id))};i.src=window.plates?.[id]||id+'.webp'})}
const walkers=document.createElement('canvas'),wc=walkers.getContext('2d',{alpha:false});walkers.width=1152;walkers.height=704;let lastWalk=-1;
function walk(n){if(n!==lastWalk){wc.drawImage(loaded.india,0,0);if(n){let [off,...f]=walkTiles[n];for(let i=0;i<f.length;i++){let v=off+i,a=f[i];wc.drawImage(loaded.walk,(v%96)*32,(v/96|0)*32,32,32,(a%36)*32,(a/36|0)*32,32,32)}}lastWalk=n}return walkers}
function player(){
 $('play').innerHTML=running?'<svg viewBox="0 0 24 24" fill="currentColor" style="fill:currentColor" aria-hidden="true"><path d="M6 4h3v16H6zm9 0h3v16h-3z"/></svg>暫停':'<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:currentColor"><path d="M6 4v16l13-8z"/></svg>'+(fraction>=1?'重播':'播放')
}
function refresh(){
 const d=data[key],k=scene(),local=k==='bass',brewer=key==='plant',pair=k==='glasgow';
 $('kicker').textContent=d.tag+(!pair?'':'　｜　區劃假設');
 $('title').textContent=brewer?(!wall?(local?'牆頂有缺口，火煙可能越過區劃牆':'假設沒有區劃牆，火勢可能進入裝瓶區'):local?'區劃牆一路封到頂，才能隔開兩側':d.title):pair&&walls[0]===walls[1]?(walls[0]?'兩道牆都完整，火煙留在各自的起火側':'兩道牆都有缺口，煙都能進入鄰區'):d.title;
 model.setAttribute('aria-label',$('title').textContent);
 for(let id of ['zoom','wall'])$(id).hidden=!brewer;
 $('extras').hidden=!brewer&&!pair;
 $('pairReset').hidden=!pair;
 $('wall').textContent=wall?'移除區劃牆':'恢復區劃牆';if(local)$('wall').textContent=wall?'牆頂留縫':'封閉牆頂';
 $('wall').setAttribute('aria-pressed',String(wall));$('wall').title=wall?'切換至假設情境':'回到完整分隔';
 $('aerial').setAttribute('aria-pressed',String(!local));$('detail').setAttribute('aria-pressed',String(local));
 $('mode').textContent=pair?'假設對照':brewer?(!wall?'假設情境':local?'局部示意':'全廠示意'):(k==='xizhi'||k==='wei')?'時間壓縮':'歷程示意';
 $('ticks').replaceChildren();
 let captions=brewer?(local?['廠房分隔','屋頂延燒',wall?'擋住火勢':'煙穿過牆頂',wall?'裝瓶區保留':'鄰區受火']:wall?d.labels:['假設無牆','屋頂延燒','火勢跨區','火災後']):pair&&walls[0]&&walls[1]?['倉間起火','煙層形成','牆頂阻隔','火勢受限']:d.labels;
 captions.forEach((m,i)=>{let b=document.createElement('button');b.textContent=m;b.onclick=()=>seek(d.at[i]);$('ticks').append(b)})
 for(const b of document.querySelectorAll('[data-key]'))b.setAttribute('aria-current',String(b.dataset.key===key));
 model.style.cursor=pair||brewer?'pointer':'default';model.title=brewer?'點選區劃線切換牆體':pair?'點選左側或右側倉間來切換牆體':'點一下播放或暫停';prevMsg='';player()
}
function fit(){
 let [w,h]=A.SZ[scene()],b=$('stage').getBoundingClientRect();
 if(scene()==='wei'&&b.width<1.16*b.height){w=825;h=1128}
 if(scene()==='xizhi'&&b.width<1.24*b.height){w=762;h=1190}
 let s=Math.max(.001,Math.min(b.width/w,b.height/h)),r=Math.min(Math.max(1,window.devicePixelRatio||1),2.1,2260/(w*s));
 model.style.width=(s*w)+'px';model.style.height=(s*h)+'px';let ww=Math.max(2,Math.round(s*w*r)),hh=Math.max(2,Math.round(s*h*r));
 if(ww!==model.width||hh!==model.height){model.width=ww;model.height=hh}
 draw()
}
function draw(){
 if(!ready)return;let k=scene(),t=fraction*duration(),d=data[key],I=loaded;
 if(k==='india')I={...loaded,india:walk(A.indiaIndex(t))};
 A.draw(ctx,I,k,t,{wall,walls,view:caseView});
 const brand=$('brandImage');
 if(k==='xizhi'||k==='wei'||k==='glasgow'){
   // Each side can also be used as a separate crop during a presentation.
   const narrow=model.width<model.height;
   const regions=narrow?(k==='wei'?[[.5,.393,1,.55],[.5,.887,.76,.45]]:[[.5,.367,.75,.5],[.5,.861,.94,.5]]):
     k==='xizhi'?[[.203,.735,.397,1],[.702,.744,.603,1]]:
     k==='wei'?[[.321,.781,.641,1],[.829,.624,.35,1]]:[[.25,.743,.5,1],[.75,.743,.5,1]];
   for(let [x,y,w,h] of regions)lessonMark(model,brand,{x,y,w,h})
 }else lessonMark(model,brand);
 range.value=fraction;range.style.setProperty('--fill',fraction*100+'%');
 let major=({xizhi:.54,plant:.458,bass:.474,glasgow:.405,wei:.445,chi:.441,india:.418})[k];
 let phase=fraction>=(k==='xizhi'?.932:k==='india'?.88:.91)?3:fraction>=major?2:fraction>=.18?1:0;
 if(k==='wei')phase=fraction>=.9?4:fraction>=.57?3:fraction>=.34?2:fraction>=.15?1:0;
 let msg=(key==='plant'&&!wall?d.compare:k==='bass'?d.detail:d.caption)[phase]
 if(k==='bass'&&!wall)msg=['牆頂和上方構造間留有空隙。','上升的熱煙接近牆頂。','熱煙可能越過牆頂。','火勢也可能進入裝瓶區。'][phase]
 if(k==='glasgow'&&walls[0]===walls[1])msg=walls[0]?'兩道牆都已封至頂部。點選任一側可改變牆頂。':'兩道牆頂都有缺口。點選任一側可封閉牆頂。'
 if(msg!==prevMsg){$('message').textContent=msg;range.setAttribute('aria-valuetext',msg);[...$('ticks').children].forEach((v,i)=>v.classList.toggle('active',i===phase));prevMsg=msg}
}
function frame(ts){
 loopID=0;
 let dt=last?Math.min(.12,(ts-last)/1000):0;last=ts;
 if(!running||!ready||document.hidden)return;
 if(fraction>=1){hold+=dt;if(hold>=3.5){hold=0;fraction=0}}
 else fraction=Math.min(1,fraction+dt*speed/duration());
 if(ts-paintAt>43||fraction>=1&&hold===0){if(hold===0)draw();paintAt=ts}
 loopID=requestAnimationFrame(frame)
}
function kick(){if(loopID)cancelAnimationFrame(loopID);last=0;loopID=running&&ready?requestAnimationFrame(frame):0;player()}
function seek(x){fraction=Math.max(0,Math.min(1,x));running=false;hold=0;draw();kick()}
function toggle(){running=!running;if(running&&fraction>=1){fraction=0;hold=0}kick()}
function reset(){fraction=0;hold=0;running=true;draw();kick()}
async function loadScene(id,keep=false,push=false){
 key=Object.hasOwn(data,id)?id:'wei';if(!keep){fraction=0;detail=false;wall=true;walls=[false,true];running=true;hold=0}
 const epoch=++order,ks=scene();ready=false;model.style.visibility='hidden';$('status').hidden=false;$('status').textContent='載入模型中…';$('message').textContent='';refresh();fit();
 if(push&&location.protocol!=='file:'){const u=new URL(location.href);u.searchParams.set('case',key);history.replaceState(null,'',u)}
 document.title=data[key].tag+'｜正安 TW119';
 const ids={xizhi:[],plant:['plant','ruin','open','over','lost'],bass:['bs','bg'],glasgow:['gs','gg'],chi:['chi'],wei:['wei'],india:['india','walk']}[ks]
 try{await Promise.all([...ids,'fire','fog'].map(asset))}catch(e){if(epoch===order){$('status').textContent='模型未載入，請點此重試';$('status').onclick=()=>loadScene(key,true)}return}
 if(epoch!==order)return;ready=true;$('status').hidden=true;model.style.visibility='';fit();kick()
}
for(let b of document.querySelectorAll('[data-key]'))b.onclick=()=>loadScene(b.dataset.key,false,true)
$('aerial').onclick=()=>{if(detail){detail=false;loadScene('plant',true)}}
$('detail').onclick=()=>{if(!detail){detail=true;loadScene('plant',true)}}
$('wall').onclick=()=>{wall=!wall;refresh();fit()}
$('pairReset').onclick=()=>{walls=[false,true];refresh();fit()}
model.onclick=e=>{
 let b=model.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height
 if(key==='glasgow'){let i=+(x>.5);walls[i]=!walls[i];refresh();fit()}
 else if(key==='plant'&&(detail?Math.abs(x-.47)<.116:Math.abs(y-(.346+.36*x))<.084||y>.27&&y<.66&&Math.abs(x-(.925-.218*y))<.069))$('wall').click();else toggle()
}
range.oninput=()=>seek(+range.value);$('play').onclick=toggle;$('again').onclick=reset;
$('rate').onclick=()=>{speed=speed===1?.5:speed===.5?2:1;$('rate').textContent=speed+'×'};
function bigScreen(v){document.body.classList.toggle('big',v);$('focus').title=v?'結束投影':'放大投影';$('focus').setAttribute('aria-label',$('focus').title);requestAnimationFrame(fit)}
$('focus').onclick=async()=>{let v=!document.body.classList.contains('big');bigScreen(v);try{if(v)await document.documentElement.requestFullscreen?.();else if(document.fullscreenElement)await document.exitFullscreen()}catch{}}
document.addEventListener('fullscreenchange',()=>bigScreen(!!document.fullscreenElement));
let resume=false;
$('sources').onclick=()=>{
 resume=running;running=false;kick();let d=data[key];$('refTitle').textContent=d.tag;$('context').replaceChildren();
 const add=(type,line)=>{let v=document.createElement(type);v.textContent=line;$('context').append(v);return v}
 for(let t of d.story)add('p',t);for(let [a,b]of d.links){let el=add('a',a+' ↗');el.href=b;el.rel='noopener noreferrer';el.target='_blank';add('br','')}
 add('small','模型用於解說空間關係。播放時間為教學設定，不能換算為真實延燒速度、火場時間或避難安全時間。');$('facts').showModal()
}
$('close').onclick=()=>$('facts').close();$('facts').onclose=()=>{running=resume;kick()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)kick()})
document.addEventListener('keydown',e=>{
 if($('facts').open||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.key==='Escape')bigScreen(false);
 else if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();seek(fraction+(e.key==='ArrowRight'?.04:-.04))}
 else if(e.code==='Space'&&!['BUTTON','A'].includes(e.target.tagName)){e.preventDefault();toggle()}
 else if(e.key.toLowerCase()==='r')reset()
})
let caseView=FireLens.valid(params.get('view'))?params.get('view'):'smoke';
const syncCaseView=FireLens.init($,(id,fn)=>{$(id).onclick=fn},v=>{
 if(caseView===v)return;
 caseView=v;updateCaseLens();fit();
 if(location.protocol!=='file:'){
  const u=new URL(location.href);FireLens.route(u,v);history.replaceState(null,'',u)
 }
});
function updateCaseLens(){
 syncCaseView(caseView);$('caseScale').hidden=caseView!=='heat';
 $('model').title=caseView==='heat'?'顏色僅表示相對熱度，未採用逐點量測資料。':'';
}
updateCaseLens();
$('brandImage').addEventListener?.('load',draw);
new ResizeObserver(fit).observe($('stage'));window.addEventListener('resize',fit);
loadScene(params.get('case')||'wei')

