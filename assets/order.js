// Расчёт выполняется в браузере. До явного перехода к звонку или SMS адреса не передаются.
(()=>{
 const roads=window.LocalRoads;
 const staging={name:'Ступино',lat:54.886598,lng:38.077259};
 const inputs=[one('#pickup'),one('#destination')], lists=all('.matches');
 const pts=[null,null];
 let current=0, manual=false, sample=false, route=null, billed=null, eta=[15,25], wait=0, copyTimer,vehicleInfo="";
 const clock=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
 const distanceM=(p,q)=>Math.hypot((p.lat-q.lat)*111200,(p.lng-q.lng)*111200*Math.cos(p.lat*Math.PI/180));
 const coordinates=p=>p.lat.toFixed(5)+', '+p.lng.toFixed(5);
 const nameOf=p=>p.city && !p.name.includes(p.city)?p.city+', '+p.name:p.name;
 const coordsFrom=value=>{
   const match=value.trim().match(/^([-+]?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*([-+]?\d{1,3}(?:\.\d+)?)$/);
   if(!match||Math.abs(+match[1])>90||Math.abs(+match[2])>180)return null;
   const p={lat:+match[1],lng:+match[2]};return {...p,name:coordinates(p)};
 };
 function nearest(p){
   let best=90,found;
   for(const place of roads.places){
     if(!['address','poi','station'].includes(place.kind))continue;
     const m=distanceM(p,place);
     if(m<best){best=m;found=place}
   }
   return {lat:p.lat,lng:p.lng,name:found?'Рядом · '+nameOf(found):coordinates(p)};
 }
 const searchKey=s=>s.toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').replace(/(^| )(улица|ул|г|проспект|просп|переулок|пер|дом|д|город|шоссе|ш)(?= |$)/g,' ').trim().replace(/\s+/g,' ');
 const locs=roads.places.map(p=>({p,key:searchKey(nameOf(p)),short:searchKey(p.name)}));
 const common=['Ступино','Станция Ступино','Кашира','Михнево','Малино'].map(n=>roads.places.find(p=>p.name===n&&!p.city)||roads.places.find(p=>p.name===n)).filter(Boolean);
 function matches(value){
   const literal=coordsFrom(value);if(literal)return [literal];
   const query=searchKey(value);if(!query)return common;
   const words=query.split(' ');
   return locs.filter(r=>words.every(w=>r.key.includes(w))).map(r=>{
     const rank=(r.short===query||r.key===query?0:r.short.startsWith(query)?5:r.key.includes(query)?10:20)
      +(['town','station'].includes(r.p.kind)?0:1)+r.key.length*.04+(r.p.kind==='address'&&!/\d/.test(query)?4:0);
     return {rank,p:r.p}
   }).sort((a,b)=>a.rank-b.rank).slice(0,8).map(r=>r.p)
 }
 function say(msg,warn=false){
   one('#route-msg').textContent=msg;
   one('#route-msg').classList.toggle('warn',warn)
 }
 function setPoint(i){
   current=i;
   all('[data-point]').forEach((el,n)=>el.setAttribute('aria-pressed',String(n===i)))
 }
 function time(){
   const str=eta?eta.join('–')+' мин':'Уточним';
   all('[data-eta]').forEach(el=>el.textContent=str);
   if(one('.eta span'))one('.eta span').textContent=eta?'до подачи':'по телефону';
   one('#arrival-time').textContent=eta?'≈ '+eta.map(m=>clock.format(Date.now()+m*60000)).join('–')+' мск':'по телефону';
 }
 let from=null;
 function updateTime(){
   if(from===pts[0]&&from)return;
   from=pts[0];
   one('#eta-note').textContent='';
   if(!from){eta=inputs[0].value.trim()?null:[15,25]}
   else{
     const approach=distanceM(staging,from)<250?{km:0}:roads.route(staging,from);
     if(!approach)eta=null;
     else{
       const min=Math.max(15,Math.round((10+approach.km*1.6)/5)*5);
       eta=[min,min+10];
     }
   }
   time()
 }
 const map=window.createMap(p=>{setManual(false);choose(current,nearest(p),false)});
 all('[data-jump]').forEach((b,i)=>b.onclick=()=>{
   dismiss();setPoint(i);one('.map-area').scrollIntoView({block:'center'});
 });
 one('#back-to-fare').onclick=()=>one('.order-form').scrollIntoView({block:'center'});
 function resetSample(){
   sample=false;one('#sample').textContent='Пример маршрута'
 }
 function setManual(on){
   manual=on;
   one('#manual').setAttribute('aria-expanded',String(on));
   one('#manual').textContent=on?'Вернуться к расчёту по карте':'Ввести километраж вручную';
   one('#manual-wrap').hidden=!on;
   if(!on)km.value='';
 }
 function calculate(fit=false,update=true){
   updateTime();
   const pair=pts.every(Boolean),same=pair&&distanceM(...pts)<8;
   if(update)route=pair&&!same?roads.route(pts[0],pts[1]):null;
   const valid=route&&Number.isFinite(route.km)&&route.km>0;
   map.render(pts,!manual&&valid?route:null,fit);
   inputs.forEach((v,i)=>one('[data-clear="'+i+'"]').hidden=!v.value);
   const entered=km.value.trim();
   const manualKm=/^\d{1,5}([.,]\d{1,2})?$/.test(entered)?Number(entered.replace(',','.')):0;
   const viaRoad=valid?Math.max(.1,Math.round(route.km*10)/10):null;
   const dist=manual?manualKm:viaRoad;
   billed=dist>0&&!same?{km:dist,fare:Math.round((prices.base+prices.perKm*dist)*100)/100}:null;
   one('#total').textContent=price(billed?.fare??prices.base);
   one('#back-to-fare').textContent=billed?fmt(dist)+' км · '+price(billed.fare)+' · К заказу':'Вернуться к расчёту';
   one('#fare-caption').textContent=billed?'Предварительно':'Стоимость подачи';
   one('#mileage').textContent=billed?fmt(dist)+' км × '+price(prices.perKm):'+ '+price(prices.perKm)+'/км';
   one('#fare-line').textContent=billed?'Подача '+price(prices.base):'за перевозку';
   if(same)say('Точки совпадают. Укажите другое место назначения.',true);
   else if(manual)say(!billed&&entered?'Введите расстояние больше нуля, например 12,5.':'Расчёт по введённому расстоянию.',!billed&&!!entered);
   else if(pair&&!valid)say('Нет пути в локальной карте. Укажите километраж вручную или уточните его у Алексея.',true);
   else if(sample)say('Пример маршрута. Замените точки своими перед заказом.');
   else if(valid)say('По дорогам · ориентировочно '+fmt(dist)+' км');
   else if(pts[0]&&!eta)say('Точка за пределами карты. Время подачи уточнит Алексей.',true);
   else if(pts[0])say('Укажите пункт назначения в поле или на карте.');
   else if(pts[1])say('Укажите, где забрать автомобиль.');
   else say('');
 }
 function dismiss(){
   lists.forEach((list,i)=>{list.hidden=true;inputs[i].setAttribute('aria-expanded','false');inputs[i].removeAttribute('aria-activedescendant')})
 }
 function choose(i,p,fit=true){
   wait++;
   resetSample();dismiss();
   pts[i]=p;inputs[i].value=p?nameOf(p):'';
   if(p&&pts.every(Boolean)&&manual&&!km.value)setManual(false);
   setPoint(!p?i:1-i);calculate(fit);
 }
 function present(i,editing=false){
   dismiss();const list=lists[i],field=inputs[i],res=matches(pts[i]&&!editing?'':field.value);
   list.replaceChildren();
   if(!res.length){
     const note=document.createElement('p');note.textContent='Выберите точку на карте или оставьте свой адрес и введите километраж вручную.';list.append(note)
   }
   for(const item of res){
     const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.id=list.id+'-'+list.childElementCount;
     b.tabIndex=-1;b.textContent=nameOf(item);
     b.addEventListener('mousedown',e=>e.preventDefault());
     b.addEventListener('click',()=>choose(i,item));list.append(b)
   }
   list.hidden=false;field.setAttribute('aria-expanded','true')
 }
 inputs.forEach((el,i)=>{
  el.addEventListener('focus',()=>{setPoint(i);present(i)});
  el.addEventListener('click',()=>{if(lists[i].hidden){setPoint(i);present(i)}});
  el.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==el&&!lists[i].hidden) dismiss()},160));
  el.addEventListener('input',()=>{
    wait++;resetSample();pts[i]=null;setPoint(i);
    const val=el.value.trim(),results=matches(val),key=searchKey(val);
    const exact=results.filter(p=>[p.name,nameOf(p)].some(t=>searchKey(t)===key));
    if(val)pts[i]=coordsFrom(val)||(exact.length===1?exact[0]:null);
    calculate(!!pts[i]);present(i,true);
  });
  el.addEventListener('keydown',e=>{
    if(e.key==='Escape'){dismiss();return}
    const opts=[...lists[i].querySelectorAll('button')];
    if(lists[i].hidden||!opts.length)return;
    const pos=opts.findIndex(b=>b.classList.contains('active'));
    if(e.key==='Enter'){e.preventDefault();opts[Math.max(pos,0)].click();el.blur()}
    if(['ArrowDown','ArrowUp'].includes(e.key)){
     e.preventDefault();const n=pos<0?(e.key==='ArrowDown'?0:opts.length-1):(pos+(e.key==='ArrowDown'?1:-1)+opts.length)%opts.length;
     opts.forEach((b,j)=>{b.classList.toggle('active',n===j);b.setAttribute('aria-selected',String(n===j))});
     opts[n].scrollIntoView({block:'nearest'});el.setAttribute('aria-activedescendant',opts[n].id);
    }
  })
 });
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.point-field'))dismiss()});
 all('[data-clear]').forEach((b,i)=>b.onclick=()=>{choose(i,null,false);inputs[i].focus();present(i)});
 all('[data-zoom]').forEach(b=>b.onclick=()=>map.zoom(+b.dataset.zoom));
 one('[data-fit]').onclick=()=>map.fit();
 all('[data-point]').forEach((b,i)=>b.onclick=()=>{setPoint(i);say('Отметьте на карте '+(i?'место выгрузки.':'место погрузки.'))});
 one('.reverse').onclick=()=>{
    wait++;resetSample();pts.reverse();[inputs[0].value,inputs[1].value]=[inputs[1].value,inputs[0].value];setPoint(pts[0]?1:0);calculate(true)
 };
 one('#sample').onclick=()=>{
   wait++;dismiss();setManual(false);sample=!sample;
   pts[0]=sample?common.find(p=>p.name==='Станция Ступино')||staging:null;
   pts[1]=sample?common.find(p=>p.name==='Кашира')||{name:'Кашира',lat:54.837449,lng:38.150512}:null;
   inputs.forEach((el,i)=>el.value=pts[i]?nameOf(pts[i]):'');
   one('#sample').textContent=sample?'Сбросить пример':'Пример маршрута';
   setPoint(0);calculate(true)
 };
 one('#manual').onclick=()=>{setManual(!manual);calculate();if(manual)km.focus()};
 km.addEventListener('input',()=>{calculate(false,false)});
 function geo(){
   const token=++wait;
   const busy=on=>all('[data-geo]').forEach(b=>{b.disabled=on;b.setAttribute('aria-busy',String(on))});
   const note=t=>{one('#eta-note').textContent=t;say(t,true)};
   const fail=e=>{
     busy(false);if(wait!==token)return;
     note(e.code===1?'Нет доступа к геопозиции. Укажите адрес или точку на карте.':'Геопозиция недоступна. Выберите место на карте.')
   };
   if(!navigator.geolocation){fail({});return}
   busy(true);note('Определяем местоположение…');
   navigator.geolocation.getCurrentPosition(({coords})=>{
     busy(false);if(wait!==token)return;
     const p={lat:coords.latitude,lng:coords.longitude};
     choose(0,{...p,name:'Моя геопозиция · '+coordinates(p)});
     one('#eta-note').textContent=eta?'По вашей геопозиции · ориентировочно':'Точка вне зоны расчёта.';
   },fail,{enableHighAccuracy:true,maximumAge:0,timeout:10000});
 }
 all('[data-geo]').forEach(b=>b.onclick=geo);
 function review(){
  dismiss();
  const missing=inputs.findIndex(el=>!el.value.trim());
  if(missing!==-1){
   inputs[missing].focus();say(missing?'Укажите, куда отвезти автомобиль.':'Укажите место подачи.',true);return;
  }
  const repeated=pts.every(Boolean)?distanceM(...pts)<8:searchKey(inputs[0].value)===searchKey(inputs[1].value);
  if(!billed||repeated){
   if(repeated){say('Точки совпадают. Укажите другое место назначения.',true);return}
   if(!manual&&!pts.every(Boolean)){setManual(true);calculate();km.focus();say('Отметьте адреса на карте или укажите расстояние вручную.',true)}
   else if(manual&&!billed){km.focus();say('Укажите расстояние для расчёта.',true)}
   else say('Уточните точки или введите километраж вручную.',true);
   return;
  }
  const truck=equipment[one('input[name=truck]:checked').value][1];
  const description=inputs.map((e,i)=>{
   const p=pts[i];return e.value.trim()+(p&&!e.value.includes(coordinates(p))?' ('+coordinates(p)+')':'')
  });
  const text=()=>[truck,vehicleInfo.trim(),'Откуда: '+description[0],'Куда: '+description[1],fmt(billed.km)+' км'+(manual?' (вручную)':'')+' · '+price(billed.fare),'Прошу подтвердить стоимость и время подачи.'].filter(Boolean).join('\n');
  const sep=/iPad|iPhone|iPod/.test(navigator.userAgent)?'&':'?';
  popup('<h2 id="modal-title">Проверьте заказ</h2><p class="route-text">'+escapeText(text())+'</p><label class="car-label" for="vehicle-note">Машина и причина вызова <small>по желанию</small></label><input id="vehicle-note" placeholder="Например, Kia Rio, не заводится" maxlength="160" type="text"><p class="small">'+(sample?'Выбран пример маршрута. Проверьте адреса. ':'')+'Заявка ещё не отправлена. Позвоните Алексею или откройте SMS и отправьте его со своего телефона.</p>'+dial+
   '<a class="btn light" href="sms:'+digits+sep+'body='+encodeURIComponent(text())+'"><svg class="ic"><use href="#msg"/></svg>Открыть SMS с заказом</a>'+
   '<button class="copy" id="copy-order"><svg class="ic"><use href="#copy"/></svg><span>Скопировать заказ</span></button><button class="reset" data-done>Изменить маршрут</button>');
  one('#vehicle-note').value=vehicleInfo;
  one('#vehicle-note').oninput=e=>{
   vehicleInfo=e.target.value;
   one('#modal .route-text').textContent=text();
   one('#modal a[href^="sms:"]').href='sms:'+digits+sep+'body='+encodeURIComponent(text());
   const copy=one('#copy-order span'); if(copy)copy.textContent='Скопировать заказ';
   const fallback=one('#modal textarea');if(fallback)fallback.value=text();
  };
  one('#copy-order').onclick=async e=>{
   const str=text();
   const node=e.currentTarget;
   try{await navigator.clipboard.writeText(str);node.querySelector('span').textContent='Заказ скопирован';clearTimeout(copyTimer);copyTimer=setTimeout(()=>node.querySelector('span').textContent='Скопировать заказ',3000)}
   catch{const box=document.createElement('textarea');box.value=str;box.readOnly=true;box.setAttribute('aria-label','Текст для копирования');node.replaceWith(box);box.select()}
  }
 }
 one('#order-now').onclick=review;
// Fixed public example destinations. Addresses and user coordinates stay off the URL.
const opts=new URLSearchParams(location.search);
if(opts.get('tip')==='kran')one('input[name=truck][value="crane"]').checked=true;
const town=({kashira:'Кашира',mihnevo:'Михнево',malino:'Малино'})[opts.get('primer')];
if(town&&common.some(p=>p.name===town)){
 sample=true;
 pts[0]=common.find(p=>p.name==='Станция Ступино')||staging;
 inputs[0].value=nameOf(pts[0]);one('#sample').textContent='Сбросить пример';
 pts[1]=common.find(p=>p.name===town);inputs[1].value=nameOf(pts[1]);calculate(true);
}

 time();setInterval(time,30000);calculate(true)
})();
