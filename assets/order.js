// Расчёт выполняется в браузере. До явного перехода к звонку или SMS адреса не передаются.
(()=>{
 const roads=window.LocalRoads;
 const staging=roads.staging;
 const inputs=[one('#pickup'),one('#destination')], lists=all('.matches');
 const pts=[null,null];
 let current=0, manual=false, sample=false, route=null, billed=null, eta=null, copyTimer,vehicleInfo="";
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
 const locs=[];
 function indexPlaces(){
   for(let j=locs.length;j<roads.places.length;j++){
     const p=roads.places[j];
     locs.push({p,key:searchKey(nameOf(p)),short:searchKey(p.name)});
   }
 }
 indexPlaces();
 const common=['Ступино','Станция Ступино','Москва','Рязань','Кашира','Михнево','Малино'].map(n=>roads.places.find(p=>p.name===n&&!p.city)||roads.places.find(p=>p.name===n)).filter(Boolean);
 function matches(value){
   const literal=coordsFrom(value);if(literal)return [literal];
   const query=searchKey(value);if(!query)return common;
   if(['акри белопесоцкая','белопесоцкая акри'].includes(query))return [staging];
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
 const centre=common.find(p=>p.name==='Ступино');
 let pending=null, failedRegion=false, approach, lastPoint;
 const needsRegion=p=>!roads.expanded&&roads.inside(p)&&!roads.local(p);
 const regionalPair=()=>pts.some(needsRegion);
 function time(){
   const loading=needsRegion(pts[0])&&!failedRegion;
   const str=eta?eta.join('–')+' мин':loading?'Считаем…':'Уточним';
   all('[data-eta]').forEach(el=>el.textContent=str);
   const defaultPoint=!pts[0]&&!inputs[0].value.trim();
   const label=one('#eta-context');
   if(label)label.textContent=loading?'по дорогам':!eta?'по телефону':defaultPoint?'до центра Ступино':pts[0]?.gps?'до вас':'до точки А';
   one('#arrival-time').textContent=eta?'≈ '+eta.map(m=>clock.format(Date.now()+m*60000)).join('–')+' мск':'';
   const where=defaultPoint?'центра Ступино':pts[0]?.gps?'вас':'точки А';
   const info=one('#approach');
   info.textContent=approach?distanceFromTruck(approach)+' до '+where+' · без учёта пробок':
     loading?'Загружаем дороги до места подачи…':'Уточните место и время подачи у Алексея.';
   const fix=pts[0];
   if(fix?.gps&&!one('[data-geo][disabled]')&&!one('#geo-status').classList.contains('request-error')){
     const rough=fix.accuracy>150;
     const message=loading?'Считаем время по дорогам…':!eta?'Нет маршрута до этой точки. Уточните место на карте.':
      rough?'Точность около '+fmt(fix.accuracy)+' м. Проверьте точку А на карте.':
      distanceFromTruck(approach);
     if(one('#eta-note'))one('#eta-note').textContent=message;
     one('#geo-status').textContent=eta&&!loading?'Подача через '+str+' · '+message:message;
     one('#geo-status').classList.toggle('warn',rough||(!eta&&!loading));
     if(one('#geo-manual'))one('#geo-manual').hidden=!!eta&&!rough||loading;
   }
 }
 function updateTime(){
   const to=pts[0]||(!inputs[0].value.trim()?centre:null);
   if(lastPoint!==to){
     const result=to?roads.arrival(to):null;
     approach=result?.trip;eta=result?.range;
     lastPoint=to;
   }
   time();
 }
 function expand(retry=false){
   if(roads.expanded||pending||failedRegion&&!retry||!window.loadRegionalData)return;
   failedRegion=false;
   pending=window.loadRegionalData().then(()=>{
     roads.extend(window.RegionalData);window.RegionalData=null;
     indexPlaces();map.refresh();
     const focused=inputs.indexOf(document.activeElement);
     let refit=pts.some(p=>p&&!roads.local(p));
     for(const [i,input] of inputs.entries()){
       if(!input.value.trim()||pts[i])continue;
       pts[i]=exactMatch(input.value);
       if(pts[i])refit=true;
     }
     lastPoint=undefined;
     calculate(refit);
     if(focused>=0&&!lists[focused].hidden)present(focused,true);
   }).catch(()=>{
     failedRegion=true;lastPoint=undefined;calculate();
     const focused=inputs.indexOf(document.activeElement);
     if(focused>=0&&!lists[focused].hidden)present(focused,true);
   }).finally(()=>pending=null);
 }
 const map=window.createMap(p=>{setManual(false);choose(current,nearest(p),false)},expand);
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
   if(regionalPair())expand();
   updateTime();
   all('[data-city]').forEach(b=>b.setAttribute('aria-pressed',String(pts[1]?.name===b.dataset.city)));
   const pair=pts.every(Boolean),same=pair&&distanceM(...pts)<8;
   if(update)route=pair&&!same?roads.route(pts[0],pts[1]):null;
   const valid=route&&Number.isFinite(route.km)&&route.km>0;
   const preview=pts[0]&&!pts[1]&&approach&&approach.km>.25?{...approach,dispatch:true}:null;
   map.render(pts,!manual&&valid?route:preview,fit);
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
   else if(regionalPair()&&failedRegion){
     say('Дороги не загрузились. Укажите километраж вручную или повторите загрузку. ',true);
     const b=document.createElement('button');b.className='helper';b.textContent='Загрузить ещё раз';
     b.onclick=()=>{expand(true);calculate()};one('#route-msg').append(b);
   }
   else if(regionalPair())say('Загружаем дороги Москвы и Рязани…');
   else if(pair&&!valid)say('Маршрут не найден. Отметьте ближайшую дорогу или введите километраж вручную.',true);
   else if(sample)say('Пример маршрута. Замените точки своими перед заказом.');
   else if(valid)say('По дорогам · около '+fmt(dist)+' км.'+(pts.some(p=>p.kind==='town')?' Для города выбран ориентир. Уточните точку на карте.':route.access>.25?' Проверьте подъезд на карте.':''));
   else if(pts[0]&&!eta)say('Не удалось построить подъезд. Время подачи уточнит Алексей.',true);
   else if(pts[0])say('Укажите пункт назначения в поле или на карте.');
   else if(pts[1])say('Укажите, где забрать автомобиль.');
   else say('');
 }
 function dismiss(){
   lists.forEach((list,i)=>{list.hidden=true;inputs[i].setAttribute('aria-expanded','false');inputs[i].removeAttribute('aria-activedescendant')})
 }
 function choose(i,p,fit=true){
   if(i===0)cancelLocation();
   if(p&&needsRegion(p))expand(true);
   resetSample();dismiss();
   pts[i]=p;inputs[i].value=p?nameOf(p):'';
   if(p&&pts.every(Boolean)&&manual&&!km.value)setManual(false);
   setPoint(!p?i:1-i);calculate(fit);
 }
 function present(i,editing=false){
   dismiss();const list=lists[i],field=inputs[i],res=matches(pts[i]&&!editing?'':field.value);
   list.replaceChildren();
   if(!res.length){
     const note=document.createElement('p');
     note.textContent=pending&&!failedRegion&&!roads.expanded?'Ищем в Москве и Рязани…':'Попробуйте название улицы без номера дома, выберите точку на карте или введите километраж вручную.';
     list.append(note)
   }
   for(const item of res){
     const b=document.createElement('button');b.type='button';b.setAttribute('role','option');b.id=list.id+'-'+list.childElementCount;
     b.tabIndex=-1;b.textContent=nameOf(item);
     b.addEventListener('mousedown',e=>e.preventDefault());
     b.addEventListener('click',()=>choose(i,item));list.append(b)
   }
   list.hidden=false;field.setAttribute('aria-expanded','true')
 }
 function exactMatch(val){
    const literal=coordsFrom(val);if(literal)return literal;
    const key=searchKey(val);
    if(['акри белопесоцкая','белопесоцкая акри'].includes(key))return staging;
    const exact=matches(val).filter(p=>[p.name,nameOf(p)].some(t=>searchKey(t)===key));
    return exact.length===1?exact[0]:null;
 }
 inputs.forEach((el,i)=>{
  el.addEventListener('focus',()=>{setPoint(i);present(i)});
  el.addEventListener('click',()=>{if(lists[i].hidden){setPoint(i);present(i)}});
  el.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==el&&!lists[i].hidden) dismiss()},160));
  el.addEventListener('input',()=>{
    resetSample();pts[i]=null;setPoint(i);
    const val=el.value.trim();
    if(val)pts[i]=exactMatch(val);
    if((!pts[i]&&val.length>=3&&!matches(val).length)||/москв|рязан/i.test(val))expand();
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
    cancelLocation();resetSample();pts.reverse();[inputs[0].value,inputs[1].value]=[inputs[1].value,inputs[0].value];setPoint(pts[0]?1:0);calculate(true)
 };
 one('#sample').onclick=()=>{
   cancelLocation();dismiss();setManual(false);sample=!sample;
   pts[0]=sample?common.find(p=>p.name==='Станция Ступино')||staging:null;
   pts[1]=sample?common.find(p=>p.name==='Кашира')||{name:'Кашира',lat:54.837449,lng:38.150512}:null;
   inputs.forEach((el,i)=>el.value=pts[i]?nameOf(pts[i]):'');
   one('#sample').textContent=sample?'Сбросить пример':'Пример маршрута';
   setPoint(0);calculate(true)
 };
 one('#manual').onclick=()=>{setManual(!manual);calculate();if(manual)km.focus()};
 km.addEventListener('input',()=>{calculate(false,false)});
 acceptLocation=p=>{
   const editingDestination=document.activeElement===inputs[1]&&!lists[1].hidden;
   choose(0,{...p,gps:true,name:'Моя геопозиция'});
   if(editingDestination)present(1,true);
 };
 all('[data-city]').forEach(b=>b.onclick=()=>{
   const useExample=sample||(!inputs[0].value.trim()&&!one('[data-geo][disabled]'));
   if(useExample){
     pts[0]=common.find(p=>p.name==='Станция Ступино')||centre;
     inputs[0].value=nameOf(pts[0]);
   }
   setManual(false);choose(1,common.find(p=>p.name===b.dataset.city));
   if(useExample){
     sample=true;one('#sample').textContent='Сбросить пример';calculate(false,false);
   }
 });
 function review(){
  dismiss();
  if(!manual&&regionalPair()&&pending){say('Дождитесь загрузки дорог.');return}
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
const town=({kashira:'Кашира',mihnevo:'Михнево',malino:'Малино',moskva:'Москва',ryazan:'Рязань'})[opts.get('primer')];
if(town&&common.some(p=>p.name===town)){
 sample=true;
 pts[0]=common.find(p=>p.name==='Станция Ступино')||staging;
 inputs[0].value=nameOf(pts[0]);one('#sample').textContent='Сбросить пример';
 pts[1]=common.find(p=>p.name===town);inputs[1].value=nameOf(pts[1]);calculate(true);
}

 setInterval(time,30000);calculate(true)
})();
