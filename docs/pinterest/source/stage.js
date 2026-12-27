// Line icons: Feather (MIT).
const ICON={check:'<path d="M20 6L9 17l-5-5"/>',arrows:'<path d="M9 6l-6 6 6 6M15 6l6 6-6 6"/>',eye:'<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
undo:'<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',camera:'<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'};
const ico=n=>`<svg class="i" viewBox="0 0 24 24">${ICON[n]}</svg>`;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), pr=(t,a,b)=>clamp((t-a)/(b-a)), mix=(a,b,x)=>a+(b-a)*x;
const out=x=>1-Math.pow(1-x,3), io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2, back=x=>1+2.4*Math.pow(x-1,3)+1.4*Math.pow(x-1,2);
const $=q=>document.querySelector(q), STILL=location.search.includes('still');
/** Shows el between a and b (b optional), rising in and fading out. */
const show=(el,t,a,b=99,rise=34)=>{const i=out(pr(t,a,a+.35)),o=pr(t,b-.22,b);el.style.opacity=i*(1-o);el.style.transform=`translateY(${(1-i)*rise-o*18}px)`};
/** Pops el in at a: scale from .4 with a small overshoot. */
const pop=(el,t,a,extra='')=>{const q=pr(t,a,a+.32);el.style.opacity=clamp(q*3);el.style.transform=`${extra} scale(${mix(.4,1,back(q))})`};
document.querySelectorAll('[data-i]').forEach(e=>e.innerHTML=ico(e.dataset.i)+e.innerHTML);
document.querySelectorAll('.brand').forEach(e=>e.innerHTML='<img src="icon.png"><b>Crick Shots</b><i></i><span>Free on Google Play</span>');
document.querySelectorAll('.ground').forEach(g=>{const lamp=x=>`<div class="beam" style="left:${x-235}px;transform:skewX(${x<500?-14:14}deg)"></div><div class="pole" style="left:${x+69}px;top:40px;height:600px"></div><div class="glow" style="left:${x-375}px;top:-430px"></div><div class="lamp" style="left:${x}px;top:-6px">${'<i></i>'.repeat(8)}</div>`;
 g.innerHTML=`${lamp(-40)}${lamp(890)}<div class="net"></div><div class="turfw"><div class="turf"></div></div><div class="haze"></div><div class="shade"></div>`});
// Opened by hand, a page plays in a loop; the renderer sets ?frame and calls draw(t) itself.
addEventListener('load',()=>{if(!location.search.includes('frame')){const s=performance.now();(function k(){draw(((performance.now()-s)/1000)%DUR);requestAnimationFrame(k)})()}else draw(0)});
