/* js/app/00-intro.js — cutscene mở đầu (tách từ index.html). */
(async () => {
try {
const { CUTSCENE_DURATION_MS } = await import("/js/config.js");
(function(){
var cs=document.getElementById("cutscene"); if(!cs) return;
var done=false,ready=false,raf,t0=0;
var reduce=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
document.body.style.overflow="hidden";
var $c=function(id){return document.getElementById(id);};
var clamp=function(x,a,b){a=a===undefined?0:a;b=b===undefined?1:b;return Math.min(b,Math.max(a,x));};
var ss=function(a,b,x){x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
var eo4=function(x){return 1-Math.pow(1-x,4);};
var FONT="'Bricolage Grotesque',Inter,system-ui,sans-serif";
var TIPS=["Làm đề đều mỗi ngày hiệu quả hơn học dồn một đêm.","Sai một câu cũng là một lần nhớ lâu hơn.","Đọc kỹ đề trước khi chọn: nhiều câu chỉ khác nhau một chữ.","Câu khó cứ đánh dấu, quay lại sau thường dễ hơn.","Ôn lại câu sai hôm qua trước khi làm đề mới.","Tháng 12 có sự kiện Noel: vào menu ☰ để cứu tuần lộc nhé!"];
$c("csTip").textContent="Mẹo: "+TIPS[Math.floor(Math.random()*TIPS.length)];
var cv=$c("csCanvas"),ctx=cv.getContext("2d");
var W,H,dpr,fs,cx,cy,lh,lines=[],parts=[],flakes=[],textW=0;
function build(){
dpr=Math.min(window.devicePixelRatio||1,2);
W=cv.width=Math.round(innerWidth*dpr);H=cv.height=Math.round(innerHeight*dpr);
cx=W/2;cy=H*.45;
var m=document.createElement("canvas").getContext("2d");m.font="800 100px "+FONT;
var wide=Math.max(m.measureText("LUYỆN ĐỀ").width,m.measureText("MASTER").width);
fs=Math.min(W*.84,780*dpr)/wide*100;lh=fs*1.04;textW=wide*fs/100;
lines=[{t:"LUYỆN ĐỀ",y:cy-lh/2},{t:"MASTER",y:cy+lh/2}];
var o=document.createElement("canvas");o.width=W;o.height=H;
var oc=o.getContext("2d",{willReadFrequently:true});
oc.font="800 "+fs+"px "+FONT;oc.textAlign="center";oc.textBaseline="middle";oc.fillStyle="#fff";
lines.forEach(function(l){oc.fillText(l.t,cx,l.y);});
var img=oc.getImageData(0,0,W,H).data,maxN=innerWidth<600?3800:6500;
var step=Math.max(2,Math.round(fs/100)),pts;
for(;;){pts=[];for(var y=0;y<H;y+=step)for(var x=0;x<W;x+=step)if(img[(y*W+x)*4+3]>140)pts.push([x,y]);
if(pts.length<=maxN||step>40)break;step++;}
var R=Math.hypot(W,H)*.5;
parts=pts.map(function(q){
var x=q[0],y=q[1],a=Math.random()*6.2832,d=(.6+Math.random()*.6)*R,sx=cx+Math.cos(a)*d,sy=cy+Math.sin(a)*d;
var dx=x-sx,dy=y-sy,dist=Math.hypot(dx,dy)||1,h=x/W;
var hue=(h<.5?355+h*2*50:45+(h-.5)*2*100)%360;
return {tx:x,ty:y,sx:sx,sy:sy,px:-dy/dist,py:dx/dist,cv:(Math.random()-.5)*.7*dist,d:Math.random(),
s:(.75+Math.random()*1.2)*dpr,c:"hsl("+hue+",100%,"+(62+Math.random()*14)+"%)",
vx:(x-cx)*(.25+Math.random()*1.1)+(Math.random()-.5)*W*.2,vy:(y-cy)*(.25+Math.random()*1.1)+(Math.random()-.5)*H*.2,ph:Math.random()*6.28};
});
var nf=innerWidth<600?60:110;
flakes=[];for(var i=0;i<nf;i++)flakes.push({x:Math.random()*W,y:Math.random()*H,r:(.8+Math.random()*2)*dpr,v:(.25+Math.random()*.9)*dpr,ph:Math.random()*6.28});
var top=(cy+lh*1.12)/dpr+14;
$c("csHud").style.top=$c("csTag").style.top=top+"px";$c("csTip").style.top=(top+40)+"px";
ctx.fillStyle="#050818";ctx.fillRect(0,0,W,H);
}
function frame(now){
if(done) return;
var t=reduce?4.6:(now-t0)/1000;
ctx.globalCompositeOperation="source-over";ctx.globalAlpha=1;
ctx.fillStyle="rgba(5,8,24,.24)";ctx.fillRect(0,0,W,H);
ctx.globalCompositeOperation="lighter";
var fall=1-ss(5.2,5.9,t);
for(var k=0;k<flakes.length;k++){var f=flakes[k];
f.y+=f.v;f.x+=Math.sin(t*1.3+f.ph)*.5*dpr;
if(f.y>H+4){f.y=-4;f.x=Math.random()*W;}
ctx.globalAlpha=(.35+.3*Math.sin(t*2+f.ph))*ss(0,.6,t)*fall;ctx.fillStyle="#fff";
ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,6.2832);ctx.fill();}
var gl=.012+.045*ss(2.8,3.5,t)*(1-ss(5.2,6,t));
var g=ctx.createRadialGradient(cx,cy,0,cx,cy,textW*.7);
g.addColorStop(0,"rgba(255,140,90,"+gl+")");g.addColorStop(1,"rgba(255,140,90,0)");
ctx.globalAlpha=1;ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
var fadeIn=ss(0,.5,t),exp=clamp((t-5.2)/1.1);
for(var n=0;n<parts.length;n++){var p=parts[n];
var q=clamp((t-.5-p.d*.8)/1.9),e=eo4(q);
var x=p.sx+(p.tx-p.sx)*e+p.px*p.cv*Math.sin(Math.PI*e);
var y=p.sy+(p.ty-p.sy)*e+p.py*p.cv*Math.sin(Math.PI*e);
if(q>=1){x+=Math.sin(t*3+p.ph)*.7*dpr;y+=Math.cos(t*2.6+p.ph)*.7*dpr;}
var a=fadeIn*(q<1?.5+.5*q:.95);
if(exp>0){var ee=exp*exp*1.4;x+=p.vx*ee;y+=p.vy*ee;a*=1-exp;}
var sz=p.s*(q<1?1+(1-q)*.9:1);
ctx.globalAlpha=a;ctx.fillStyle=p.c;ctx.fillRect(x-sz/2,y-sz/2,sz,sz);}
var su=(t-3.1)/1.4;
if(su>0&&su<1)for(var kk=0;kk<2;kk++){
var u=clamp(su-kk*.12);if(u<=0)continue;
ctx.globalAlpha=.55*(1-u);ctx.strokeStyle=kk?"#7dffb0":"#ff6b6b";ctx.lineWidth=(1.5+7*(1-u))*dpr;
ctx.beginPath();ctx.arc(cx,cy,u*Math.hypot(W,H)*.5,0,6.2832);ctx.stroke();}
var ta=ss(3.1,3.8,t)*(1-ss(5.2,5.9,t));
if(ta>.01){
ctx.globalCompositeOperation="source-over";ctx.globalAlpha=ta;
ctx.font="800 "+fs+"px "+FONT;ctx.textAlign="center";ctx.textBaseline="middle";
var x0=cx-textW/2,x1=cx+textW/2,gr=ctx.createLinearGradient(x0,0,x1,0);
gr.addColorStop(0,"#ff9a9a");gr.addColorStop(.5,"#fff3c4");gr.addColorStop(1,"#9affb5");
ctx.fillStyle=gr;ctx.shadowColor="rgba(255,150,90,.85)";ctx.shadowBlur=34*dpr;
lines.forEach(function(l){ctx.fillText(l.t,cx,l.y);});ctx.shadowBlur=0;
var sp=(t-3.2)/1.3;
if(sp>0&&sp<1){
var c=x0+(x1-x0)*(-.15+1.3*sp),w=textW*.16,sg=ctx.createLinearGradient(c-w,0,c+w,0);
sg.addColorStop(0,"rgba(255,255,255,0)");sg.addColorStop(.5,"rgba(255,255,255,.95)");sg.addColorStop(1,"rgba(255,255,255,0)");
ctx.globalCompositeOperation="lighter";ctx.fillStyle=sg;lines.forEach(function(l){ctx.fillText(l.t,cx,l.y);});}}
var pv=ss(.5,3.1,t),pc=Math.round(pv*100);
$c("csPct").textContent=pc+"%";$c("csFill").style.width=pc+"%";
$c("csSt").textContent=pc<34?"Kiểm tra tài khoản…":pc<70?"Nạp kho đề…":pc<100?"Đồng bộ điểm và xếp hạng…":"Hoàn tất";
$c("csHud").style.opacity=ss(.2,.6,t)*(1-ss(3.1,3.5,t));
$c("csTag").style.opacity=ss(3.5,4,t)*(1-ss(5.2,5.8,t));
$c("csTip").style.opacity=ss(3.9,4.4,t)*(1-ss(5.2,5.7,t));
if(!reduce) raf=requestAnimationFrame(frame);
}
function onResize(){clearTimeout(onResize.t);onResize.t=setTimeout(function(){if(!done)build();},200);}
window.addEventListener("resize",onResize);
function dismiss(){
if(done) return;done=true;
cancelAnimationFrame(raf);window.removeEventListener("resize",onResize);
cs.classList.add("out");document.body.style.overflow="";
setTimeout(function(){if(cs.parentNode)cs.parentNode.removeChild(cs);},1000);
}
function start(){
if(done) return;
build();t0=performance.now();
if(reduce) frame(t0); else raf=requestAnimationFrame(frame);
}
Promise.race([document.fonts?document.fonts.load("800 100px "+FONT):Promise.resolve(),new Promise(function(r){setTimeout(r,1200);})]).catch(function(){}).then(start);
setTimeout(function(){ready=true;},1000);
cs.addEventListener("click",function(){if(ready)dismiss();});
$c("csSkip").addEventListener("click",function(e){e.stopPropagation();dismiss();});
document.addEventListener("keydown",function(e){if(e.key==="Escape")dismiss();});
setTimeout(dismiss, CUTSCENE_DURATION_MS);
})();
} catch(e) {
console.warn('[cutscene] Load fail, skip cutscene:', e.message);
var cs = document.getElementById('cutscene');
if (cs && cs.parentNode) cs.parentNode.removeChild(cs);
document.body.style.overflow = '';
}
})();
