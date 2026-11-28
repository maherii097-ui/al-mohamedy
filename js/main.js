(function(){
const S=window.SITE,$=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>t.classList.remove('on'),3200)};
const waNum=()=>(S.whatsapp||'').replace(/\D/g,'');
const openWA=text=>{if(!waNum()){toast('رقم الواتساب لسه ما اتضافش في data/config.js');return false}
  window.open('https://wa.me/'+waNum()+'?text='+encodeURIComponent(text),'_blank');return true};
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=p=>p==null?null:p+' '+S.currency;
/* site data */
$$('[data-site]').forEach(e=>e.textContent=S[e.dataset.site]||'(يتحدد لاحقًا)');
$('#yr').textContent=new Date().getFullYear();
const tel=$('[data-tel]');S.phone?tel.href='tel:'+S.phone.replace(/[^\d+]/g,''):tel.addEventListener('click',e=>{e.preventDefault();toast('رقم الهاتف لسه ما اتضافش')});
$('[data-wa]').addEventListener('click',e=>{e.preventDefault();openWA('أهلاً، عايز أطلب من المحمدي للمشويات')});
$$('[data-soc]').forEach(a=>{const u=S[a.dataset.soc];if(u){a.href=u;a.target='_blank';a.rel='noopener'}else a.addEventListener('click',e=>{e.preventDefault();toast('الرابط لسه ما اتضافش')})});
const map=$('#map');
if(S.mapEmbed)map.innerHTML='<iframe loading="lazy" src="'+esc(S.mapEmbed)+'" title="الموقع"></iframe>';
else if(S.mapLink)map.innerHTML='<a class="btn btn-ghost" target="_blank" rel="noopener" href="'+esc(S.mapLink)+'">افتح الموقع على الخريطة</a>';
else map.innerHTML='<div>الخريطة هتظهر هنا بعد إضافة العنوان'+(S.mapLink?'':'')+'</div>';
/* menu */
let cat=(window.CATEGORIES[0]||{}).id;const cart={};
const tabs=$('#tabs');
window.CATEGORIES.forEach(c=>{const b=document.createElement('button');b.className='tab';b.textContent=c.name;b.dataset.id=c.id;b.onclick=()=>{cat=c.id;renderMenu()};tabs.appendChild(b)});
function renderMenu(){
  $$('.tab').forEach(t=>t.classList.toggle('on',t.dataset.id===cat));
  const box=$('#items');box.innerHTML='';
  const list=window.ITEMS.filter(i=>i.cat===cat);
  if(!list.length)box.innerHTML='<p class="empty">الأصناف هتتضاف قريبًا</p>';
  list.forEach((i,n)=>{const d=document.createElement('article');d.className='dish reveal';d.style.transitionDelay=n*70+'ms';
    d.innerHTML=`<div class="ph">${i.image?`<img src="${esc(i.image)}" alt="${esc(i.name)}" loading="lazy">`:'<span>الصورة هتتضاف هنا</span>'}</div>
    <div class="bd"><h3>${esc(i.name)}</h3><p>${esc(i.desc)}</p><div class="ft"><span class="price ${i.price==null?'none':''}">${fmt(i.price)||'السعر يتحدد'}</span><button class="add"${i.available===false?' disabled':''}>${i.available===false?'غير متاح الآن':'أضف للطلب'}</button></div></div>`;
    $('.add',d).onclick=()=>add(i);box.appendChild(d);io.observe(d)});
}
/* cart */
function add(i){cart[i.id]=(cart[i.id]||0)+1;draw();toast('اتضاف: '+i.name)}
function draw(){const box=$('#cartItems');box.innerHTML='';let n=0;
  Object.keys(cart).forEach(id=>{const it=window.ITEMS.find(x=>x.id==id);n+=cart[id];
    const r=document.createElement('div');r.className='ci';r.innerHTML=`<span>${it.name}</span><div class="qty"><button>-</button><b>${cart[id]}</b><button>+</button></div>`;
    const [m,p]=$$('button',r);m.onclick=()=>{if(--cart[id]<=0)delete cart[id];draw()};p.onclick=()=>{cart[id]++;draw()};box.appendChild(r)});
  if(!n)box.innerHTML='<p class="empty">الطلب فاضي</p>';$('#cartCount').textContent=n}
const cartEl=$('#cart'),shade=$('#shade');
const openCart=v=>{cartEl.classList.toggle('on',v);shade.classList.toggle('on',v)};
$('#cartBtn').onclick=()=>openCart(true);$('#cartClose').onclick=shade.onclick=()=>{openCart(false);navEl.classList.remove('on');$('#burger').classList.remove('open')};
const post=async(url,data)=>{let r;try{r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'mg'},body:JSON.stringify(data)})}catch(e){return{ok:false,offline:true,error:'مفيش اتصال بالسيرفر. جرب تاني'}}
  let j={};try{j=await r.json()}catch(e){}return{ok:r.ok,...j}};
const errMsg=r=>{if(r.fields){const k=Object.keys(r.fields)[0];return r.error+(k?' ('+r.fields[k]+')':'')}return r.error||'حصل خطأ'};
$('#cartSend').onclick=async()=>{const ids=Object.keys(cart);if(!ids.length)return toast('اختار أصناف الأول');
  const b=$('#cartSend');b.disabled=true;b.textContent='جاري الإرسال...';
  const r=await post('/api/orders',{name:$('#cName').value,phone:$('#cPhone').value,address:$('#cAddr').value,note:$('#cartNote').value,items:ids.map(id=>({id,qty:cart[id]}))});
  b.disabled=false;b.textContent='إرسال الطلب';
  if(r.ok){Object.keys(cart).forEach(k=>delete cart[k]);draw();$('#cartNote').value='';openCart(false);toast('تم استلام طلبك رقم '+r.id+'. هنكلمك للتأكيد');return}
  toast(errMsg(r))};
$$('[data-order]').forEach(b=>b.onclick=()=>openCart(true));
/* offers */
const ol=$('#offerList');
window.OFFERS.forEach(o=>{const d=document.createElement('div');d.className='offer reveal';
  d.innerHTML=`<img src="${esc(o.image)}" alt="${esc(o.title)}" loading="lazy"><div class="bd"><h3>${esc(o.title)}</h3><p>${esc(o.desc)}</p>
  <div>${o.oldPrice!=null?`<span class="old">${fmt(o.oldPrice)}</span>`:''}<span class="price ${o.price==null?'none':''}">${fmt(o.price)||'السعر يتحدد'}</span></div><button class="btn">اطلب العرض الآن</button></div>`;
  $('.btn',d).onclick=()=>{const n=$('#cartNote');n.value='عرض: '+o.title;openCart(true);toast('اكتب بياناتك وابعت الطلب')};ol.appendChild(d)});
/* gallery */
const lb=$('#lightbox');
window.GALLERY.forEach(g=>{const b=document.createElement('button');b.innerHTML=`<img src="${esc(g.src)}" alt="${esc(g.alt)}" loading="lazy">`;
  b.onclick=()=>{$('img',lb).src=g.src;$('img',lb).alt=g.alt;lb.classList.add('on')};$('#galleryGrid').appendChild(b)});
lb.onclick=()=>lb.classList.remove('on');document.addEventListener('keydown',e=>{if(e.key==='Escape')lb.classList.remove('on')});
/* booking */
const bf=$('#bookForm');
$$('[data-book]').forEach(b=>b.onclick=()=>{$('#contact').scrollIntoView();setTimeout(()=>$('input',bf).focus({preventScroll:true}),700)});
bf.onsubmit=async e=>{e.preventDefault();const f=new FormData(bf),btn=$('button',bf);btn.disabled=true;
  const r=await post('/api/bookings',{name:f.get('name'),phone:f.get('phone'),date:f.get('date'),time:f.get('time'),guests:f.get('guests'),note:f.get('note')});
  btn.disabled=false;if(r.ok){bf.reset();toast('تم استلام حجزك رقم '+r.id+'. هنكلمك للتأكيد')}else toast(errMsg(r))};
bf.date.min=new Date().toISOString().slice(0,10);
$$('[data-go]').forEach(a=>a.addEventListener('click',()=>{cat=a.dataset.go;renderMenu()}));
/* nav */
const navEl=$('#links');$('#burger').onclick=function(){this.classList.toggle('open');navEl.classList.toggle('on');shade.classList.toggle('on',navEl.classList.contains('on'))};
$$('#links a').forEach(a=>a.onclick=()=>{navEl.classList.remove('on');$('#burger').classList.remove('open');shade.classList.remove('on')});
const nv=$('#nav');
const secs=$$('#links a').map(a=>$(a.getAttribute('href')));
/* parallax + nav state (one rAF) */
const par=$$('[data-parallax]');let tick=false;
addEventListener('scroll',()=>{if(tick)return;tick=true;requestAnimationFrame(()=>{const y=scrollY;nv.classList.toggle('solid',y>40);
  par.forEach(p=>{const r=p.parentElement.getBoundingClientRect();if(r.bottom>0&&r.top<innerHeight)p.style.transform=`translateY(${(-r.top*p.dataset.parallax).toFixed(1)}px)`});
  let cur=0;secs.forEach((s,i)=>{if(s.getBoundingClientRect().top<innerHeight*.4)cur=i});$$('#links a').forEach((a,i)=>a.classList.toggle('on',i===cur));tick=false})},{passive:true});
/* reveal */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{threshold:.12});
renderMenu();draw();$$('.reveal').forEach(e=>io.observe(e));
/* canvases: smoke over the plate, embers/fire glow in hero */
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
function fit(c){const r=c.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5);c.width=r.width*d;c.height=r.height*d;return d}
const sc=$('#smoke'),sx=sc.getContext('2d'),fc=$('#fire'),fx=fc.getContext('2d');let sd=fit(sc),fd=fit(fc);
addEventListener('resize',()=>{sd=fit(sc);fd=fit(fc)});
const puffs=[],embers=[];let vis=true;
new IntersectionObserver(e=>vis=e[0].isIntersecting).observe($('#home'));
const sprite=document.createElement('canvas');sprite.width=sprite.height=64;
(g=>{const gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64)})(sprite.getContext('2d'));
function frame(){requestAnimationFrame(frame);if(!vis||reduce)return;
  sx.clearRect(0,0,sc.width,sc.height);
  if(puffs.length<38&&Math.random()<.5)puffs.push({x:sc.width*(.25+Math.random()*.55),y:sc.height*(.55+Math.random()*.2),r:20+Math.random()*30,vx:(Math.random()-.5)*.25,vy:-(.25+Math.random()*.4),a:0,life:0,max:220+Math.random()*160});
  for(let i=puffs.length-1;i>=0;i--){const p=puffs[i];p.life++;p.x+=p.vx+Math.sin(p.life/40+i)*.2;p.y+=p.vy*sd;p.r+=.25;const k=p.life/p.max;
    if(k>=1){puffs.splice(i,1);continue}sx.globalAlpha=Math.sin(k*Math.PI)*.3;const s=p.r*2*sd;sx.drawImage(sprite,p.x-s/2,p.y-s/2,s,s)}
  fx.clearRect(0,0,fc.width,fc.height);
  const t=performance.now()/1000,gl=.5+.5*Math.sin(t*3)*Math.sin(t*1.3+1);
  const g=fx.createRadialGradient(fc.width*.3,fc.height*.95,0,fc.width*.3,fc.height*.95,fc.height*.7);g.addColorStop(0,`rgba(255,120,30,${.18+gl*.12})`);g.addColorStop(1,'rgba(255,120,30,0)');fx.fillStyle=g;fx.fillRect(0,0,fc.width,fc.height);
  if(embers.length<50&&Math.random()<.4)embers.push({x:Math.random()*fc.width,y:fc.height+5,vy:-(.6+Math.random()*1.4)*fd,vx:(Math.random()-.5)*.6,r:(.8+Math.random()*1.8)*fd,life:0,max:200+Math.random()*200});
  for(let i=embers.length-1;i>=0;i--){const e=embers[i];e.life++;e.x+=e.vx+Math.sin(e.life/20+i)*.4;e.y+=e.vy;const k=e.life/e.max;if(k>=1||e.y<0){embers.splice(i,1);continue}
    fx.globalAlpha=(1-k)*.9;fx.fillStyle=k<.5?'#ffb347':'#e0561d';fx.beginPath();fx.arc(e.x,e.y,e.r,0,6.3);fx.fill()}
  fx.globalAlpha=1}
frame();
const unload=()=>setTimeout(()=>document.body.classList.remove('loading'),400);document.readyState==='complete'?unload():addEventListener('load',unload);
setTimeout(()=>document.body.classList.remove('loading'),3500);
})();
