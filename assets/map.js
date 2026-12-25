/* Карта района Ступино. Координаты и маршрут остаются в браузере. */
(() => {
  'use strict';
  const unitX = 64.03, unitY = 111.29;
  const project = ([lat,lng]) => [(lng-38.08)*unitX,(54.88-lat)*unitY];
  const geographic = ([x,y]) => ({lat:54.88-y/unitY,lng:38.08+x/unitX});
  const xy = p => project([p.lat,p.lng]);
  const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
  const dist = (a,b) => Math.hypot(a[0]-b[0], a[1]-b[1]);
  const midpoint = (a,b) => [(a[0]+b[0])/2,(a[1]+b[1])/2];
  const ink='#08141e', lime='#bdf64f';
  function extent(points) {
    let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
    for (const [x,y] of points) {
      if(x<l)l=x; if(x>r)r=x; if(y<t)t=y; if(y>b)b=y;
    }
    return {l,r,t,b};
  }
  window.createMap = (onPick,loadRegion) => {
    const canvas=document.querySelector('#road-map');
    const ctx=canvas.getContext('2d',{alpha:false});
    const scaleBar=document.querySelector('.scale span');
    const {roads,places,bounds:cover}=window.LocalRoads;
    const [south,west,north,east]=cover||[54.77,37.825,55.185,38.305];
    const [minX,minY]=project([north,west]),[maxX,maxY]=project([south,east]);
    const covered=([x,y])=>x>=minX&&x<=maxX&&y>=minY&&y<=maxY;
    const ways=[];
    const labels=[];
    let nextRoad=0,nextPlace=0;
    function refresh(){
    for(;nextRoad<roads.length;nextRoad++){
      const [kind,path,name,highway]=roads[nextRoad];
      if(path.length<2)continue;
      const pts=path.map(project);
      const type=kind===3 && name==='Ока'?7:kind===0 && highway==='service'?8:kind;
      ways.push({type,pts,name,...extent(pts)});
    }
    const priority = {town:0,station:1,village:2,poi:3,street:4,address:5};
    for(;nextPlace<places.length;nextPlace++){
      const p=places[nextPlace];
      if(p.kind in priority && p.kind!=='street')labels.push({...p,point:xy(p)});
    }
    const rank=p=>['Ступино','Москва','Рязань'].includes(p.name)?-1:priority[p.kind];
    labels.sort((a,b)=>rank(a)-rank(b));
    }
    refresh();
    let dispatch=false;
    let w=0,h=0,zoom=60,center=project([54.8697,38.09]),pins=[],track=[],approx=false,raf=0,autoFit=true;
    const toScreen=([x,y]) => [(x-center[0])*zoom+w/2, (y-center[1])*zoom+h/2];
    const toWorld=([x,y]) => [(x-w/2)/zoom+center[0],(y-h/2)/zoom+center[1]];
    const requestDraw=()=>{if(!raf)raf=requestAnimationFrame(draw)};
    const bounds=()=>[Math.max(.35,Math.min(w,h)/530),2950];
    const fit=()=>{
      autoFit=true;
      const pts=pins.filter(p=>p&&covered(p)).concat(track);
      const {l,r,t,b}=extent(pts);
      const small=w<445;
      if(!pts.length) {
        center=project([54.870,38.089]);
        zoom=Math.min(w/10.25,h/10.8);
      } else {
        const left=small?40:64,right=small?85:92,top=small?122:128,bottom=small?61:70;
        zoom=clamp(Math.min((w-left-right)/(r-l||.001),(h-top-bottom)/(b-t||.001)), ...bounds());
        zoom=Math.min(zoom,pts.length===1?Math.max(w,h)/4.3:1100);
        center=[(l+r)/2+(right-left)/2/zoom,(t+b)/2+(bottom-top)/2/zoom];
      }
      requestDraw();
    };
    function resize() {
      const area=canvas.getBoundingClientRect();
      if(!area.width||!area.height)return;
      const dpr=Math.min(2.5,window.devicePixelRatio || 1);
      w=area.width; h=area.height;
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
      ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
      if(autoFit)fit();else requestDraw();
    }
    const pen = (color,width) => {ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()};
    function line(pts,coarse=false) {
      const [x0,y0]=toScreen(pts[0]);
      ctx.moveTo(x0,y0);
      let prevX=x0,prevY=y0;
      for(let i=1;i<pts.length;i++){
        const [x,y]=toScreen(pts[i]);
        if(coarse&&i<pts.length-1&&Math.abs(prevX-x)+Math.abs(prevY-y)<.7)continue;
        ctx.lineTo(x,y);prevX=x;prevY=y;
      }
    }
    function base() {
      ctx.fillStyle='#eef1ed';ctx.fillRect(0,0,w,h);
      const [left,top]=toWorld([-35,-35]), [right,bottom]=toWorld([w+35,h+35]);
      const layers=Array.from({length:9},()=>[]);
      for(const way of ways){
        if(way.r<left||way.l>right||way.t>bottom||way.b<top||!layers[way.type])continue;
        if(way.type===8&&zoom<100||way.type===0&&zoom<9||zoom<6&&way.highway?.endsWith('_link'))continue;
        if(zoom<3 && way.type===1 && way.highway==='tertiary')continue;
        layers[way.type].push(way);
      }
      ctx.lineJoin=ctx.lineCap='round';
      for(const [id,color] of [[4,'#c7e4c1'],[6,'#a2d4eb']]){
        ctx.fillStyle=color;
        for(const polygon of layers[id]){
          ctx.beginPath();line(polygon.pts,true);ctx.closePath();ctx.fill();
        }
      }
      function layer(id){ctx.beginPath();for(const way of layers[id])line(way.pts,true)}
      layer(3);pen('#afd9ed',clamp(zoom*.012,1.9,17));
      layer(7);pen('#91cce9',Math.max(5,zoom*.24));
      layer(5);pen('#b8bfbf',clamp(zoom*.018,1.45,5));
      if(zoom>68){
        ctx.setLineDash([6,6]);pen('white',clamp(zoom*.009,.8,2));ctx.setLineDash([]);
      }
      const main=zoom<9?clamp(zoom*.27,.8,2.4):clamp(zoom*.019+2.6,2.4,18),
       minor=clamp(zoom*.015+1,1.1,14),trunk=zoom<9?clamp(zoom*.6,1.55,4):clamp(zoom*.02+4.8,3,22);
      for(const [id,width,edge,color] of [[8,minor*.54,'#dedfda','#fff'],[0,minor,'#dcdeda','#fff'],[1,main,'#d4d7cf','#fff'],[2,trunk,'#edc174','#ffe4a3']]){
        if(!layers[id].length)continue;
        layer(id);pen(edge,width+(zoom<9?.5:1.6));pen(color,width);
      }
      return layers;
    }
    function text(t,x,y,size,weight,color,angle=0,halo='#ffffffed'){
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);
      ctx.font=Math.round(weight/100)*100+' '+size+'px Onest, Arial, sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.lineWidth=size>=18?4:3;ctx.strokeStyle=halo;ctx.fillStyle=color;
      ctx.strokeText(t,0,0);ctx.fillText(t,0,0);ctx.restore();
    }
    function annotations(layers){
      const busy=[],plotted=new Set();
      function free(x,y,width,height,edge=3) {
        const l=x-width/2,r=x+width/2,t=y-height/2,b=y+height/2;
        if(l<edge||t<edge||r>w-edge||b>h-edge)return false;
        if(busy.some(q=>l<q.r&&r>q.l&&t<q.b&&b>q.t))return false;
        busy.push({l,r,t,b}); return true;
      }
      busy.push({l:0,t:0,r:Math.min(w,240),b:72},{l:w-68,t:h/2-82,r:w,b:h/2+82},
                {l:0,t:h-31,r:104,b:h},{l:w-206,t:h-31,r:w,b:h});
      for(const p of pins)if(p){
        const [x,y]=toScreen(p);
        busy.push({l:x-23,r:x+23,t:y-55,b:y+5});
      }
      // Protect the route from labels, even on a long straight stretch.
      for (let i=1;i<track.length;i++){
        const a=toScreen(track[i-1]),b=toScreen(track[i]);
        if(Math.max(a[0],b[0])<0||Math.min(a[0],b[0])>w||
           Math.max(a[1],b[1])<0||Math.min(a[1],b[1])>h) continue;
        const steps=clamp(Math.ceil(dist(a,b)/12),1,180);
        for(let j=1;j<=steps;j++){
          const x=a[0]+(b[0]-a[0])*j/steps,y=a[1]+(b[1]-a[1])*j/steps;
          busy.push({l:x-6,r:x+6,t:y-6,b:y+6});
        }
      }
      if(zoom>5)for(const [lat,lon] of [[54.88690,38.01925],[54.85771,38.03595],[54.91761,38.00237],[54.81065,38.06642]]){
        const [x,y]=toScreen(project([lat,lon]));
        if(!free(x,y,44,28))continue;
        ctx.save();ctx.translate(x,y);ctx.fillStyle='#268461';ctx.beginPath();
        if(ctx.roundRect)ctx.roundRect(-17,-9.5,34,19,4);else ctx.rect(-17,-9.5,34,19);
        ctx.fill();pen('white',1.8);
        ctx.font='700 11px Onest, Arial, sans-serif';ctx.fillStyle='#fff';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText('М-4',0,.5);ctx.restore();
        break;
      }
      for(const p of labels){
        const {kind,name,point}=p;
        if(dispatch&&name==='Акри')continue;
        if(zoom<({town:0,village:18,station:35,poi:145,address:670}[kind]||0))continue;
        let [x,y]=toScreen(point);
        if(x<0||x>w||y<0||y>h)continue;
        const city=kind==='town',station=kind==='station',addr=kind==='address';
        const s=city?(zoom<8?(['Москва','Ступино','Рязань'].includes(name)?15:12):w>425?20:16):station?12:addr?11:zoom<60?11:13;
        const label=station?'ст. '+name.replace(/^станция /i,''):addr?name.match(/(?:^|[ ,])([\d]+[а-яa-z]?([/к-]\d+)?[а-яa-z]?)$/i)?.[1]:name;
        if(!label||label.length>29||(!addr&&plotted.has(label)))continue;
        const box=s*label.length*.60+(city?12:14);
        if(!free(x,y,box,s+9)){
          if(!city)continue;
          const dx=box/2+24,dy=s+6;
          const slot=[[-dx,0],[dx,0],[0,dy],[0,-dy],[-dx,-dy],[dx,-dy],[-dx,dy],[dx,dy],[0,-72]]
           .find(([ox,oy])=>free(x+ox,y+oy,box,s+9));
          if(!slot)continue;
          x+=slot[0];y+=slot[1];
        }
        text(label,x,y,s,city?745:station?625:520,city?'#213541':station?'#53698a':addr?'#788788':'#506163');
        if(!addr)plotted.add(label);
      }
      if(zoom>6)for(const [lat,lon,angle] of [[54.83747,38.06349,.50],[54.85969,38.16373,-.60],[54.86745,38.17777,-.32]]){
        const [x,y]=toScreen(project([lat,lon]));
        if(free(x,y,44,21)){text('Ока',x,y,13,630,'#287ca5',angle,'#daf1fd');break}
      }
      if(zoom<46)return;
      const streets=[];
      for(const id of [1,2,0])for(const way of layers[id]){
        if(!way.name||(id===0&&zoom<117)||way.name.includes('Дон'))continue;
        let x,y,angle,length=0;
        for(let i=1;i<way.pts.length;i++){
          const a=toScreen(way.pts[i-1]),b=toScreen(way.pts[i]),m=midpoint(a,b);
          if(m[0]<0||m[0]>w||m[1]<0||m[1]>h)continue;
          const d=dist(a,b); if(d<=length)continue;
          length=d;[x,y]=m;angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
          if(Math.abs(angle)>Math.PI/2)angle+=Math.PI;
        }
        if(length>13)streets.push({name:way.name,x,y,angle,length});
      }
      streets.sort((a,b)=>b.length-a.length);
      for(const {name,x,y,angle} of streets){
        if(plotted.has(name))continue;
        const label=name.replace(/улица/gi,'ул.').replace(/проспект/gi,'пр-т').replace(/переулок/gi,'пер.').replace(/шоссе/gi,'ш.');
        if(label.length>27)continue;
        const size=zoom<130?11:12;
        const len=size*label.length*.59;
        if(free(x,y,Math.abs(Math.cos(angle))*len+24,Math.abs(Math.sin(angle))*len+22)){
          text(label,x,y,size,520,'#64757b',angle);plotted.add(name);
        }
      }
    }
    function routeLine(){
      if(track.length<2)return;
      ctx.beginPath();line(track);ctx.save();
      if(dispatch){
        pen('#ffffffdd',8);ctx.setLineDash([8,6]);pen('#166994',4);ctx.restore();
        const [x,y]=toScreen(track[0]);
        ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.fillStyle='#166994';ctx.fill();pen('white',2.5);
        if(x>30&&x<w-38&&y>95&&y<h-28&&dist([x,y],toScreen(track[track.length-1]))>60)
          text('Эвакуатор',clamp(x,42,w-42),y+19,13,720,'#125577');
        return;
      }
      if(approx)ctx.setLineDash([7,6]);
      pen('white',11);pen('#142e3c',8.2);pen(lime,3.8);
      ctx.restore();
    }
    function markers(){
      const loc=pins.map(p=>p&&toScreen(p));
      const near=loc[0]&&loc[1]&&dist(loc[0],loc[1])<42;
      loc.forEach((p,i)=>{
        if(!p)return;
        const [x,y]=p, col=i?ink:lime;
        if(x<-45||x>w+45||y<-12||y>h+60)return;
        const shift=near?((x<=loc[1-i][0]&&x!==loc[1-i][0]||x===loc[1-i][0]&&!i)?-22:22):0;
        ctx.save();ctx.translate(x+shift,y-30);
        ctx.shadowColor='#172b3944';ctx.shadowBlur=9;ctx.shadowOffsetY=3;
        ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-shift,30);
        ctx.lineTo(-14,12);ctx.arc(0,0,18.5,2.42,Math.PI*2+.72);ctx.closePath();ctx.fill();
        ctx.shadowColor='transparent';pen('white',2.5);
        ctx.fillStyle=i?'white':ink;ctx.font='800 18px Onest, Arial, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(i?'Б':'А',0,.4);ctx.restore();
      });
    }
    function draw(){
      raf=0;if(!w||!h)return;
      if(!window.LocalRoads.expanded&&(zoom<14||!window.LocalRoads.local(geographic(center))))loadRegion?.();
      const layers=base();
      annotations(layers);routeLine();markers();
      const outside=pins.map((p,i)=>p&&!covered(p)?(i?'Б':'А'):'').filter(Boolean);
      if(outside.length)text('Вне карты · '+outside.join(' и '),w/2,h-48,14,640,'#4d5a62');
      if(canvas.matches(':focus-visible')){
        ctx.beginPath();ctx.moveTo(w/2-9,h/2);ctx.lineTo(w/2+9,h/2);
        ctx.moveTo(w/2,h/2-9);ctx.lineTo(w/2,h/2+9);pen('#fff',5);pen(ink,2);
      }
      const metres=52000/zoom,step=10**Math.floor(Math.log10(metres));
      const size=[1,1.5,2,3,4,5,7,10].find(n=>n*step>=metres)*step;
      if(scaleBar){scaleBar.style.width=Math.round(size*zoom/1000)+'px';scaleBar.textContent=size>=1000?String(size/1000).replace('.',',')+' км':size+' м'}
    }
    function change(target,anchor=[w/2,h/2],position=anchor){
      const [x,y]=toWorld(anchor);
      autoFit=false;
      zoom=clamp(target,...bounds());
      center=[clamp(x-(position[0]-w/2)/zoom,minX,maxX),clamp(y-(position[1]-h/2)/zoom,minY,maxY)];
      requestDraw();
    }
    function position(e){
      const r=canvas.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];
    }
    // Одним пальцем можно прокручивать страницу, двумя — перемещать и масштабировать карту.
    canvas.style.touchAction='pan-y'; canvas.style.cursor='crosshair';
    let drag=null,touches=null;
    canvas.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||touches)return;
      const pos=position(e);
      drag={id:e.pointerId,start:pos,prev:pos,moved:false};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==e.pointerId||touches)return;
      const pos=position(e);
      if(!drag.moved&&dist(drag.start,pos)<6)return;
      drag.moved=true;canvas.style.cursor='grabbing';
      change(zoom,drag.prev,pos);drag.prev=pos;
    });
    const cancel=()=>{drag=null;canvas.style.cursor='crosshair'};
    canvas.addEventListener('pointerup',e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const p=position(e),pick=!drag.moved&&!touches&&dist(drag.start,p)<7;
      cancel();if(pick)onPick(geographic(toWorld(p)));
    });
    canvas.addEventListener('pointercancel',cancel);
    canvas.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)cancel()});
    const pair=e=>[position(e.touches[0]),position(e.touches[1])];
    canvas.addEventListener('touchstart',e=>{
      if(e.touches.length!==2)return;
      e.preventDefault();cancel();touches=pair(e);
    },{passive:false});
    canvas.addEventListener('touchmove',e=>{
      if(!touches||e.touches.length!==2)return;
      e.preventDefault();const pts=pair(e);
      change(zoom*dist(...pts)/Math.max(1,dist(...touches)),midpoint(...touches),midpoint(...pts));
      touches=pts;
    },{passive:false});
    for(const name of ['touchend','touchcancel'])canvas.addEventListener(name,()=>{touches=null},{passive:true});
    canvas.addEventListener('wheel',e=>{
      if(!e.ctrlKey&&!e.metaKey)return;
      e.preventDefault();change(zoom*Math.exp(-clamp(e.deltaY,-150,150)/245),position(e));
    },{passive:false});
    for(const event of ['focus','blur'])canvas.addEventListener(event,requestDraw);
    canvas.addEventListener('keydown',e=>{
      const dir={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if(dir)change(zoom,[dir[0]*37,dir[1]*37],[0,0]);
      else if(e.key==='+'||e.key==='=')change(zoom*1.6);
      else if(e.key==='-')change(zoom/1.6);
      else if(e.key==='Enter'||e.key===' ')onPick(geographic(center));
      else if(e.key==='Home')fit();
      else return;
      e.preventDefault();
    });
    new ResizeObserver(resize).observe(canvas);resize();document.fonts.ready.then(requestDraw);
    return {
      fit,refresh(){refresh();requestDraw()},zoom:direction=>change(zoom*Math.pow(1.7,direction)),
      render(points,route,refit=false){
        pins=points.map(p=>p?xy(p):null);
        track=(route?.points||[]).map(project);
        dispatch=!!route?.dispatch;
        approx=!!(route?.approx||route?.estimated);
        if(refit)fit();else requestDraw();
      }
    };
  };
})();
