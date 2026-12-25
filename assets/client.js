let acceptLocation;
let cancelLocation=()=>{};
const distanceFromTruck=trip=>fmt(Math.round(trip.km*10)/10)+' км от эвакуатора';
function bindPosition(load,auto=true){
 const controls=all('[data-geo]');
 const note=one('#eta-note'), status=one('#geo-status')||note, edit=one('#geo-manual');
 let seq=0,active=false,timer;
 const busy=on=>{
   active=on;
   document.body.classList.toggle('locating',on);
   for(const b of controls){
     b.disabled=on;
     b.setAttribute('aria-busy',String(on));
     const label=b.querySelector('span');
     if(!label.dataset.normal)label.dataset.normal=label.textContent;
     label.textContent=on?'Определяем…':label.dataset.normal;
   }
 };
 const show=(message,problem=false)=>{
   if(note&&note!==status)note.textContent=message;
   if(edit)edit.hidden=!problem;
   status.textContent=message;
   status.classList.toggle('warn',problem);
   status.classList.toggle('request-error',problem);
 };
 cancelLocation=()=>{
   ++seq;clearTimeout(timer);
   if(active)busy(false);
   show('');
 };
 function request(){
   if(active)return;
   const token=++seq;
   const error=(message)=>{
     if(seq!==token)return;
     ++seq;clearTimeout(timer);busy(false);show(message,true);
   };
   if(window.isSecureContext===false || !navigator.geolocation){
     error('Геолокация недоступна. Откройте сайт в браузере по HTTPS или укажите адрес.');return;
   }
   busy(true);show('Разрешите браузеру определить ваше местоположение.');
   const received=async ({coords})=>{
     if(seq!==token)return;
     const {latitude:lat,longitude:lng,accuracy}=coords;
     if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180){
       error('Координаты не определены. Укажите адрес или выберите точку на карте.');return;
     }
     show('Место найдено. Считаем время по дорогам…');
     try{await load({lat,lng})}
     catch{error('Не удалось загрузить карту. Повторите запрос или позвоните Алексею.');return}
     if(seq!==token)return;
     if(!acceptLocation){error('Карта не загрузилась. Обновите страницу или позвоните Алексею.');return}
     clearTimeout(timer);busy(false);
     acceptLocation({lat,lng,accuracy:Math.round(accuracy||0)});
   };
   const lookup=high=>{
     const failed=err=>{
       if(seq!==token)return;
       if(err.code===1){error('Доступ закрыт. Разрешите геолокацию в настройках сайта или укажите адрес.');return}
       if(high){show('Пробуем определить место с меньшей точностью…');lookup(false);return}
       error(err.code===3?'Время ожидания истекло. Повторите запрос или укажите адрес.':'Не удалось определить место. Проверьте геолокацию устройства или укажите адрес.');
     };
     try{
       navigator.geolocation.getCurrentPosition(received,failed,{
         enableHighAccuracy:high,maximumAge:high?0:60000,timeout:high?10000:6000
       });
     }catch{failed({code:1})}
   };
   timer=setTimeout(()=>error('Нет ответа от устройства. Повторите запрос или укажите адрес.'),30000);
   lookup(true);
 }
 for(const button of controls)button.addEventListener('click',request);
 if(edit)edit.onclick=()=>{
   activate('prices');
   one('#pickup').focus({preventScroll:true});
 };
 // Never let a delayed fix overwrite an address the driver just selected.
 one('#pickup')?.addEventListener('input',ev=>{
   if(ev.isTrusted)cancelLocation();
 });
 // Request once at entry. The buttons are only needed for a retry or a new fix.
 if(auto&&!one('#pickup')?.value){
   if(document.prerendering)document.addEventListener('prerenderingchange',request,{once:true});
   else request();
 }
}

'use strict';
const one = selector => document.querySelector(selector);
const menu = one('#navigation');
const burger = one('.burger');
const dialog = one('#modal');
const modalBody = one('.modal-body');
const km = one('#km');
const prices = {base:5000, perKm:100};
const rates = {platform:prices.base,crane:prices.base};
const fmt = n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2}).replace(/^(\d)(\d{3})(?=,|$)/,'$1 $2');
const price=n=>n.toLocaleString('ru-RU',{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2}).replace(/^(\d)(\d{3})(?=,|$)/,'$1 $2')+' ₽';
function setMenu(open) {
  burger.setAttribute('aria-expanded', String(open));
  burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  burger.querySelector('use').setAttribute('href', open ? '#close' : '#menu');
  menu.classList.toggle('open', open);
}
burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.classList.contains('open')) {
    setMenu(false);
    burger.focus();
  }
});
matchMedia('(max-width:1010px)').addEventListener('change', () => setMenu(false));

function popup(html) {
  dialog.classList.toggle('detail', html.startsWith('<img'));
  modalBody.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  one('.close').focus({preventScroll:true});
}
dialog.addEventListener('click', e => {
  if (e.target !== dialog) return;
  const {left,right,top,bottom} = dialog.getBoundingClientRect();
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) dialog.close();
});
const phone = '<svg class="ic" aria-hidden="true"><use href="#phone"/></svg>';
const callButton = '<button class="btn lime wide" data-call>' + phone + 'Вызвать эвакуатор</button>';
const questions = {
  start: ['Колёса крутятся?', 'Выберите то, что уже знаете о машине.', [['Да, все колёса крутятся','access'], ['Есть заблокированные колёса','damage'], ['Не знаю','unclear']]],
  access: ['Можно подъехать к машине?', 'Для классической погрузки нужен прямой подъезд и возможность повернуть руль.', [['Да, подъезд есть, руль работает','platform'],['Тесно или руль заблокирован','crane'],['Не уверен','unclear']]],
  damage: ['Что с колёсами?', 'От этого зависит, нужны ли дополнительные приспособления или кран.', [['Заблокировано одно колесо','single'],['Несколько колёс или сломана подвеска','crane'],['Не могу определить','unclear']]],
  single: ['Уточним способ погрузки', 'При одном заблокированном колесе иногда достаточно подкатной тележки. Скажите диспетчеру, какое колесо не вращается и есть ли повреждения подвески.', []],
  unclear: ['Диспетчер поможет выбрать', 'Можно сказать так — «Машина стоит в Ступино, нужно отвезти её в сервис. Не знаю, крутятся ли колёса. Подскажите, какой эвакуатор нужен».', []]
};
function quiz(id) {
  if (id in rates) return model(id,true);
  const [title, text, options] = questions[id];
  popup(`<h2 id="modal-title">${title}</h2><p>${text}</p>
    ${options.map(([label,step]) => '<button class="option" data-step="'+step+'">'+label+'</button>').join('')}
    ${callButton}${id === 'start' ? '' : '<button class="reset" data-help>Начать заново</button>'}`);
}

const equipment = {
  platform:['Лебёдка','Классический эвакуатор','Трос лебёдки подтягивает машину на наклонную платформу. Затем водитель закрепляет автомобиль для перевозки.','Если у машины низкий клиренс или перед ней стоит другая машина, расскажите об этом при звонке.'],
  crane:['Кран','Эвакуатор с краном','Если машину нельзя закатить на платформу, водитель может поднять её краном. Способ подъёма зависит от состояния автомобиля.','Нужно знать марку и модель, что случилось с колёсами, есть ли место для опор и что находится над машиной.']
};
const activate = (id) => {
  const section=one('#'+id);
  if (!section) return;
  window.scrollTo({top:section.getBoundingClientRect().top + scrollY - 10,behavior:'auto'});
};
function model(id, fromQuiz=false){
  const [,name,description,note]=equipment[id];
  const photo=one('.model.'+id+' img');
  popup('<img src="'+photo.src+'" alt="'+photo.alt+'"><h2 id="modal-title">'+name+'</h2>'+
    '<p>'+description+'</p><p class="small">'+note+'</p><strong class="quote">от '+price(rates[id])+'</strong>'+
    '<p class="small">Подача и '+price(prices.perKm)+' за каждый километр перевозки. На иллюстрации показан пример погрузки.</p>'+
    '<button class="btn dark" data-select="'+id+'">Рассчитать цену</button>'+callButton+
    (fromQuiz?'<button class="reset" data-help>Начать заново</button>':''));
}
const all=selector=>Array.from(document.querySelectorAll(selector));
const digits='+79165691213';
const phoneText='+7 916 569-12-13';
const dial='<a class="btn lime" href="tel:'+digits+'">'+phone+phoneText+'</a>';
const escapeText=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function call(){
 popup('<h2 id="modal-title">Позвонить Алексею</h2><p>Ступино · Круглосуточно</p>'+dial+
 '<h3>При звонке сообщите</h3><ul><li>Откуда забрать машину и куда отвезти.</li><li>Марку и модель автомобиля.</li><li>Крутятся ли колёса.</li></ul>'+
 '<p class="small">Алексей уточнит способ погрузки и подтвердит цену до выезда.</p><button class="btn light" data-estimate>Рассчитать маршрут</button>')
}
function demo(){
 popup('<h2 id="modal-title">Когда приедет эвакуатор?</h2><p>Когда вы разрешите геолокацию, сайт покажет время в пути от эвакуатора до вас. Если автомобиль в другом месте, укажите адрес погрузки в калькуляторе.</p><p>Считаем маршрут по дорогам от постоянной точки выезда в Ступино. Добавляем 5 минут на подготовку и запас на дорогу. Пробки и занятость водителей не отслеживаем. Свободную машину и время подачи подтвердит Алексей.</p><p class="small">Подъезд уже входит в 5 000 ₽. За километры платите только от А до Б. Координаты остаются на устройстве до отправки заявки.</p>'+dial);
}
equipment.uncertain=['Подбор','Помогите подобрать эвакуатор'];
const rootPath=document.body.dataset.root;
const booking=one('.booking');
const sticky=one('.mobile-call');
function stickyState(){
 const b=booking?.getBoundingClientRect();
 const hero=one('.actions,.page-actions,.big-number,.banner');
 sticky.hidden=(hero&&hero.getBoundingClientRect().bottom>=0)||one('footer').getBoundingClientRect().top<innerHeight||
  !!(b&&b.top<innerHeight&&b.bottom>0)||!!one('#review-form')||(one('.banner')===null&&scrollY<90);
}
addEventListener('scroll',stickyState,{passive:true});addEventListener('resize',stickyState);stickyState();
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.classList.contains('open')){setMenu(false);burger.focus()}});
document.addEventListener('click',e=>{
 const button=e.target.closest('button');
 if(button!==burger&&menu.classList.contains('open'))setMenu(false);
 if(!button)return;
 const d=button.dataset;
 if ('call' in d)call();
 else if ('done' in d)dialog.close();
 else if ('help' in d)quiz('start');
 else if ('step' in d)quiz(d.step);
 else if ('detail' in d)model(d.detail);
 else if ('demo' in d)demo();
 else if ('select' in d||'estimate' in d){
  if(dialog.open)dialog.close();
  if(!booking){location.href=rootPath+'ceny/'+(d.select==='crane'?'?tip=kran':'')+'#prices';return}
  if(d.select) one('input[name=truck][value="'+d.select+'"]').checked=true;
  activate('prices');
 }
 if('filter' in d){
   all('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===button)));
   all('[data-rubric]').forEach(x=>x.hidden=d.filter!=='Все'&&d.filter!==x.dataset.rubric);
 }
});
const script=f=>new Promise((resolve,reject)=>{
  const el=document.createElement('script');
  el.src=rootPath+'assets/'+f+'.js?v='+document.body.dataset.version;
  el.onload=resolve;el.onerror=reject;document.head.append(el);
 });
const entry=one('#entry-eta');
const params=new URLSearchParams(location.search);
const preset=['kashira','mihnevo','malino','moskva','ryazan'].includes(params.get('primer'));
const auto=!preset&&params.get('manual')!=='1';
// Only remember that the tab has opened the site. Never persist a location.
let firstPage=!document.referrer.startsWith(location.origin+rootPath);
if(booking||entry){
 try{
   const key='podvezu:opened';
   firstPage=!sessionStorage.getItem(key);
   sessionStorage.setItem(key,'1');
 }catch{}
}
if(entry)entry.hidden=booking?!auto:!firstPage;
if(booking){
 const state=one('#map-st');
 let ready=false,promise;
 window.loadRegionalData=()=>script('regional-data');
 bindPosition(load,auto);
 function load(){
  if(!promise){
   promise=Promise.all([script('mapdata'),script('map')]).then(()=>script('order')).then(()=>{
    state.hidden=true;ready=true;
    for(const el of all('.entry input'))if(el.value&&!location.search.includes('primer='))el.dispatchEvent(new Event('input'));
    if(km.value)km.dispatchEvent(new Event('input'));
    if(one('.entry input:focus'))document.activeElement.click();
   }).catch(()=>{
    state.textContent='Не удалось загрузить карту.';
    one('#route-msg').innerHTML='Повторите загрузку или <a class="inline" href="tel:'+digits+'">позвоните Алексею</a>.';
    const b=document.createElement('button');b.textContent='Обновить страницу';b.className='helper';b.onclick=()=>location.reload();one('#route-msg').append(b);
    if(one('#eta-note'))one('#eta-note').textContent='Не удалось загрузить карту. Обновите страницу.';
   });
  }
  return promise;
 }
 if('IntersectionObserver' in window){
  const ob=new IntersectionObserver(entries=>{if(entries[0].isIntersecting){ob.disconnect();load()}},{rootMargin:'240px 0px'});
  ob.observe(booking)
 }else load();
 if(location.hash==='#prices'||location.search.includes('primer='))load();
 booking.addEventListener('focusin',load,{once:true});
 document.addEventListener('click',ev=>{
   if(ready)return;
   const el=ev.target.closest('.booking button');
   if(!el||el.matches('[data-geo],[data-demo]')||el.closest('#route-msg'))return;
   ev.preventDefault();ev.stopPropagation();
   load().then(()=>{if(ready)el.click()});
 },true);
}else if(entry&&!entry.hidden){
 // A direct link to a service or article only needs the routing data, not the map UI.
 acceptLocation=point=>{
   const result=window.LocalRoads.arrival(point);
   const rough=point.accuracy>150;
   one('[data-eta]').textContent=result?result.range.join('–')+' мин':'Уточним';
   one('#eta-context').textContent=result?'до вас':'по телефону';
   one('#eta-note').textContent=!result?'Маршрут не найден. Уточните адрес у Алексея.':
     rough?'Точность около '+fmt(point.accuracy)+' м. Проверьте адрес.':distanceFromTruck(result.trip);
 };
 bindPosition(async point=>{
   if(!window.LocalRoads)await script('mapdata');
   const roads=window.LocalRoads;
   if(!roads.expanded&&roads.inside(point)&&!roads.local(point)){
     await script('regional-data');
     roads.extend(window.RegionalData);window.RegionalData=null;
   }
 });
}
const small=one('#trip');
if(small){
 const value=()=>Number(small.value.trim().replace(',','.'));
 function recalc(){
  const n=value(),ok=/^\d{1,4}([.,]\d{1,2})?$/.test(small.value.trim())&&n>0;
  small.setAttribute('aria-invalid',String(!ok));
  one('#trip-result').textContent=ok?price(Math.round(prices.base+n*prices.perKm)):'Укажите км';
 }
 small.oninput=recalc;
 for(const b of all('[data-change]'))b.onclick=()=>{
  small.value=fmt(Math.round(Math.min(9999,Math.max(1,(value()||0)+Number(b.dataset.change)))*100)/100).replace(/[\s\u00a0]/g,'');recalc()
 };
}
const rev=one('#review-form');
if(rev){
 const txt=one('#feedback-text'),info=one('#feedback-status');
 const feedback=()=>{
  const vals=new FormData(rev);
  return ['Отзыв о ПОДВЕЗУ',vals.get('truck-review'),vals.get('score')?'Оценка '+vals.get('score')+' из 5':'',txt.value.trim()].filter(Boolean).join('\n')
 };
 function validate(){
   txt.setCustomValidity(txt.value.trim()?'':'Напишите несколько слов о поездке.');
   return rev.reportValidity()
 }
 rev.oninput=()=>{one('[data-unrate]').hidden=!one('input[name="score"]:checked');info.textContent='';txt.setCustomValidity('')};
 one('[data-unrate]').onclick=()=>{all('.stars input').forEach(x=>x.checked=false);rev.oninput();one('.stars input').focus()};
 rev.onsubmit=ev=>{
  ev.preventDefault();if(!validate())return;
  const sep=/iPad|iPhone|iPod/.test(navigator.userAgent)?'&':'?';
  info.textContent='Отправьте SMS на телефоне. Если приложение не открылось, скопируйте текст и отправьте его на '+phoneText+'.';
  location.href='sms:'+digits+sep+'body='+encodeURIComponent(feedback());
 };
 one('#copy-review').onclick=async()=>{
  if(!validate())return;
  try{await navigator.clipboard.writeText(feedback());info.textContent='Текст скопирован. Его можно отправить Алексею на '+phoneText+'.'}
  catch{const box=document.createElement('textarea');box.value=feedback();box.readOnly=true;box.setAttribute('aria-label','Отзыв для копирования');info.replaceChildren(box);box.select()}
 };
}
