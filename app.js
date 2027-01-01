const state={ingredients:[],actions:[],mechanics:null,potions:{},recipes:{},wanted:[],catalogPotions:[]};
const $=id=>document.getElementById(id);
const labels={rarity:{common:"Обычный",seasonal:"Сезонный редкий",very_rare:"Особо редкий"},season:{winter:"Зима",spring:"Весна",summer:"Лето",autumn:"Осень"}};
const fmt=n=>new Intl.NumberFormat("ru-RU").format(n);
const norm=v=>String(v??"").toLowerCase().replaceAll("ё","е").trim();
const recipeSearchNorm=v=>norm(v).replace(/№\s*/g,"").replace(/\s+/g," ");
const formatXp=v=>v===1?"1 опыт":v===0.5?"1/2 опыта":Math.abs(v-1/3)<0.0001?"1/3 опыта":Math.abs(v-2/3)<0.0001?"2/3 опыта":String(v);
const esc=v=>String(v??"").replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const durationOrder=["5m","1h","5h","10h","1w","1mo","2mo"];
const effectLabels={concentration:"Концентрация",resistance:"Устойчивость",efficiency:"Эффективность",mana:"Мана",custom:"Уникальный эффект"};
const effectWords={concentration:"концентрации",resistance:"устойчивости",efficiency:"эффективности",mana:"маны"};
let recipeView="special";
const recipeFilterState={rangeKey:"",author:""};
const recipeEffectOrder=["concentration","efficiency","resistance"];
const potionCollator=new Intl.Collator("ru",{numeric:true,sensitivity:"base"});
let accessMode=document.documentElement?.dataset?.access==="guest"?"guest":"locked";

function showPortalScreen(id){
  for(const screenId of ["accessScreen","homeScreen","functionalScreen"]){const screen=$(screenId);if(screen)screen.hidden=screenId!==id;}
  document.dispatchEvent(new CustomEvent("hpwf:access-changed"));
}
function updateAccessChrome(){
  const authenticated=accessMode==="authenticated";
  const text=authenticated?"Магический замок открыт":"Ты в гостевой каморке";
  for(const id of ["homeAccessText","functionalAccessText"]){const node=$(id);if(node)node.textContent=text;}
  for(const id of ["homeAuthAction","functionalAuthAction","footerAuthAction"]){const node=$(id);if(node)node.textContent=authenticated?"Выйти":"Войти";}
  document.querySelectorAll("[data-auth-only]").forEach(x=>x.hidden=!authenticated);
}
function showHome(mode=accessMode){
  accessMode=mode;
  updateAccessChrome();
  showPortalScreen("homeScreen");
}
function showAccessScreen(){
  if(!$("accessScreen"))return showHome("guest");
  accessMode="locked";
  showPortalScreen("accessScreen");
  $("entryPassword").value="";
  $("entryLoginStatus").textContent="";
}
// Preserve the private access key in the URL fragment; never put it in a query or storage.
function rememberInventoryLink(){
  if(typeof location==="undefined"||typeof URLSearchParams==="undefined"||typeof history==="undefined")return;
  const params=new URLSearchParams(location.hash.slice(1));
  if(!/^[a-f0-9]{64}$/.test(params.get("access")||""))return;
  if(params.get("tab")==="inventory")return;
  params.set("tab","inventory");
  history.replaceState(history.state,"",location.pathname+location.search+"#"+params.toString());
}
function openFunctionalTab(id){
  if(id==="inventory"&&(typeof inventoryEditorAccess!=="function"||!inventoryEditorAccess()))return openFunctionalTab("add-recipe");
  if(["potions","test-brew","add-recipe","wanted"].includes(id)&&accessMode!=="authenticated") return showAccessScreen();
  if(id==="wanted"&&typeof wantedResetFilters==="function")wantedResetFilters();
  document.querySelectorAll(".tab,.tab-panel").forEach(x=>x.classList.remove("active"));
  const navButton=document.querySelector('.tab[data-tab="'+id+'"]');
  if(navButton) navButton.classList.add("active");
  $(id).classList.add("active");
  if(id==="inventory")rememberInventoryLink();
  updateAccessChrome();
  showPortalScreen("functionalScreen");
  window.scrollTo({top:0,behavior:"instant"});
}

function russianValidationMessage(control){
  const v=control.validity;
  if(v.badInput)return "Введи число.";
  if(v.valueMissing)return "Заполни это поле.";
  if(v.rangeUnderflow)return "Введи значение не меньше "+control.min+".";
  if(v.rangeOverflow)return "Введи значение не больше "+control.max+".";
  if(v.stepMismatch)return control.step==="1"?"Введи целое число.":"Введи значение с допустимым шагом.";
  if(v.typeMismatch)return control.type==="email"?"Введи корректный адрес электронной почты.":"Введи корректную ссылку.";
  if(v.tooShort)return "Введи не менее "+control.minLength+" символов.";
  if(v.tooLong)return "Введи не более "+control.maxLength+" символов.";
  if(v.patternMismatch)return "Проверь формат значения.";
  return "Проверь значение в этом поле.";
}
function initRussianFormValidation(){
  const clear=event=>event.target.setCustomValidity?.("");
  document.addEventListener("invalid",event=>{
    const control=event.target;if(!control.setCustomValidity)return;
    control.setCustomValidity("");
    control.setCustomValidity(russianValidationMessage(control));
  },true);
  document.addEventListener("input",clear,true);
  document.addEventListener("change",clear,true);
  document.addEventListener("reset",event=>{
    for(const control of event.target.elements||[])control.setCustomValidity?.("");
  },true);
}
function userErrorText(error){
  const message=String(error?.message||error||"");
  if(/failed to fetch|networkerror|load failed|network request failed|timeout/i.test(message))return "Не удалось связаться с сервером. Проверь соединение и попробуй ещё раз.";
  if(/unauthorized|invalid password|incorrect password/i.test(message))return "Не удалось войти. Проверь пароль.";
  if(/forbidden/i.test(message))return "Недостаточно прав для этого действия.";
  return /[А-Яа-яЁё]/.test(message)?message:"Не удалось выполнить действие. Попробуй ещё раз.";
}

function initTabs(){
  document.querySelectorAll(".tab[data-tab]").forEach(btn=>btn.addEventListener("click",()=>openFunctionalTab(btn.dataset.tab)));
  document.querySelectorAll("[data-home-tab]").forEach(btn=>btn.addEventListener("click",()=>openFunctionalTab(btn.dataset.homeTab)));
  document.querySelectorAll("[data-home-anchor]").forEach(btn=>btn.addEventListener("click",()=>openCatalogTool(btn.dataset.homeAnchor)));
  $("functionalHomeButton")?.addEventListener("click",()=>showHome());
  $("stickyHomeButton").addEventListener("click",()=>showHome());
  $("footerHomeAction").addEventListener("click",()=>showHome());
  $("footerTopAction").addEventListener("click",()=>window.scrollTo({top:0,behavior:"smooth"}));
}
function openCatalogTool(id){
  openFunctionalTab("ingredients");
  if(id==="valueCalculator")updateValueCalculator();
  if(id==="moonStatus"){$("moonStatus").hidden=false;$("moonInfoToggle").setAttribute("aria-expanded","true");renderMoonStatus();}
  requestAnimationFrame(()=>{
    const target=$(id);
    target.scrollIntoView({behavior:"smooth",block:"center"});
    if(id==="moonStatus"){
      target.classList.remove("anchor-highlight");
      void target.offsetWidth;
      target.classList.add("anchor-highlight");
      window.setTimeout(()=>target.classList.remove("anchor-highlight"),1800);
    }
  });
}
function responsiveRow(html,labels){
  let index=0;return html.replace(/<td(?=[ >])/g,()=>'<td data-label="'+esc(labels[index++])+'"');
}
function ingredientRow(x){
  const img=x.imageUrl?'<img class="catalog-icon" src="'+x.imageUrl+'" alt="">':'<span class="catalog-icon-placeholder">✦</span>';
  return '<tr><td><div class="catalog-name">'+img+'<span>'+esc(x.name)+'</span></div></td>'
    +'<td>'+x.level+'</td><td>'+labels.rarity[x.rarity]+'</td><td>'+(x.season?labels.season[x.season]:"—")+'</td>'
    +'<td class="numeric" title="'+esc(x.powerNote||'Справочная оценка силы')+'">'+fmt(Math.round(HpwfValueModel.powerOf(x)))+'</td><td class="numeric">'+x.pauseSeconds+' сек.</td><td class="numeric">'+(x.approxQuestDropRate||"—")+'</td></tr>';
}
function renderIngredients(){
  const selected=name=>{const all=document.querySelector('input[name="'+name+'"][data-filter-all]');return all.checked?null:[...document.querySelectorAll('input[name="'+name+'"]:checked')].map(x=>x.value).filter(Boolean);};
  const levels=selected("ingredient-level"),rarities=selected("ingredient-rarity"),seasons=selected("ingredient-season");
  const list=state.ingredients.filter(x=>(levels===null||levels.includes(String(x.level)))&&(rarities===null||rarities.includes(x.rarity))&&(x.rarity!=="seasonal"||seasons===null||seasons.includes(x.season)));
  $("ingredientCount").textContent=list.length+" из "+state.ingredients.length;
  $("ingredientCards").innerHTML=list.length?'<table class="catalog-table"><thead><tr><th>Ингредиент</th><th>Уровень</th><th>Категория</th><th>Сезон</th><th>Сила</th><th>Усвоение</th><th>Шанс выпадения</th></tr></thead><tbody>'+list.map(x=>responsiveRow(ingredientRow(x),["Ингредиент","Уровень","Категория","Сезон","Сила","Усвоение","Шанс выпадения"])).join("")+'</tbody></table>':'<div class="panel empty-state">По этим фильтрам ингредиентов нет.</div>';
}
function actionRow(x){
  const img=x.imageUrl?'<img class="catalog-icon" src="'+x.imageUrl+'" alt="">':'<span class="catalog-icon-placeholder">✦</span>';
  const moon=x.kind==="moon";
  return '<tr><td><div class="catalog-name">'+img+'<span>'+esc(x.name)+(moon?'*':'')+'</span></div></td>'
    +'<td>'+x.level+'</td><td class="numeric">'+x.pauseSeconds+' сек.</td></tr>';
}
function renderActions(){
  $("actionCards").innerHTML='<table class="catalog-table action-table"><thead><tr><th>Действие</th><th>Уровень</th><th>Усвоение</th></tr></thead><tbody>'+state.actions.map(x=>responsiveRow(actionRow(x),["Действие","Уровень","Усвоение"])).join("")+'</tbody></table>';
}

// Астрономический расчёт по формулам SunCalc; сетевых запросов не требует.
const moonRad=Math.PI/180,moonDay=86400000,moonJ1970=2440588,moonJ2000=2451545,moonEarthObliquity=moonRad*23.4397;
const moonRightAscension=(l,b)=>Math.atan2(Math.sin(l)*Math.cos(moonEarthObliquity)-Math.tan(b)*Math.sin(moonEarthObliquity),Math.cos(l));
const moonDeclination=(l,b)=>Math.asin(Math.sin(b)*Math.cos(moonEarthObliquity)+Math.cos(b)*Math.sin(moonEarthObliquity)*Math.sin(l));
function moonSunCoords(d){const M=moonRad*(357.5291+0.98560028*d),C=moonRad*(1.9148*Math.sin(M)+.02*Math.sin(2*M)+.0003*Math.sin(3*M)),L=M+C+moonRad*102.9372+Math.PI;return {dec:moonDeclination(L,0),ra:moonRightAscension(L,0)};}
function moonCoords(d){const L=moonRad*(218.316+13.176396*d),M=moonRad*(134.963+13.064993*d),F=moonRad*(93.272+13.22935*d),l=L+moonRad*6.289*Math.sin(M),b=moonRad*5.128*Math.sin(F);return {ra:moonRightAscension(l,b),dec:moonDeclination(l,b),dist:385001-20905*Math.cos(M)};}
function moonIllumination(date){
  const d=date.valueOf()/moonDay-.5+moonJ1970-moonJ2000,s=moonSunCoords(d),m=moonCoords(d);
  const phi=Math.acos(Math.sin(s.dec)*Math.sin(m.dec)+Math.cos(s.dec)*Math.cos(m.dec)*Math.cos(s.ra-m.ra));
  const inc=Math.atan2(149598000*Math.sin(phi),m.dist-149598000*Math.cos(phi));
  const angle=Math.atan2(Math.cos(s.dec)*Math.sin(s.ra-m.ra),Math.sin(s.dec)*Math.cos(m.dec)-Math.cos(s.dec)*Math.sin(m.dec)*Math.cos(s.ra-m.ra));
  return {fraction:(1+Math.cos(inc))/2,phase:.5+.5*inc*(angle<0?-1:1)/Math.PI};
}
function fullMoonCandidates(now){
  const cycle=29.530588853,base=2451550.09765,jd=now.valueOf()/moonDay+2440587.5;
  const center=Math.round((jd-base)/cycle-.5)+.5;
  return [-2,-1,0,1,2].map(offset=>fullMoonDate(center+offset));
}
function fullMoonDate(k){
  const sin=degrees=>Math.sin(degrees*moonRad),T=k/1236.85,T2=T*T,T3=T2*T,T4=T3*T,E=1-.002516*T-.0000074*T2;
  const M=2.5534+29.1053567*k-.0000014*T2-.00000011*T3;
  const Mp=201.5643+385.81693528*k+.0107582*T2+.00001238*T3-.000000058*T4;
  const F=160.7108+390.67050284*k-.0016118*T2-.00000227*T3+.000000011*T4;
  const omega=124.7746-1.5637558*k+.0020672*T2+.00000215*T3;
  let jde=2451550.09765+29.530588853*k+.0001337*T2-.00000015*T3+.00000000073*T4;
  jde+=-.40614*sin(Mp)+.17302*E*sin(M)+.01614*sin(2*Mp)+.01043*sin(2*F)+.00734*E*sin(Mp-M)-.00515*E*sin(Mp+M)+.00209*E*E*sin(2*M)-.00111*sin(Mp-2*F)-.00057*sin(Mp+2*F)+.00056*E*sin(2*Mp+M)-.00042*sin(3*Mp)+.00042*E*sin(M+2*F)+.00038*E*sin(M-2*F)-.00024*E*sin(2*Mp-M)-.00017*sin(omega)-.00007*sin(Mp+2*M)+.00004*sin(2*Mp-2*F)+.00004*sin(3*M)+.00003*sin(Mp+M-2*F)+.00003*sin(2*Mp+2*F)-.00003*sin(Mp+M+2*F)+.00003*sin(Mp-M+2*F)-.00002*sin(Mp-M-2*F)-.00002*sin(3*Mp+M)+.00002*sin(4*Mp);
  const angles=[299.77+.107408*k-.009173*T2,251.88+.016321*k,251.83+26.651886*k,349.42+36.412478*k,84.66+18.206239*k,141.74+53.303771*k,207.14+2.453732*k,154.84+7.30686*k,34.52+27.261239*k,207.19+.121824*k,291.34+1.844379*k,161.72+24.198154*k,239.56+25.513099*k,331.55+3.592518*k];
  const weights=[.000325,.000165,.000164,.000126,.00011,.000062,.00006,.000056,.000047,.000042,.00004,.000037,.000035,.000023];
  jde+=angles.reduce((sum,angle,index)=>sum+weights[index]*sin(angle),0);
  const year=2000+(jde-2451545)/365.2425,u=year-2000;
  const deltaT=year>=2005&&year<=2050?62.92+.32217*u+.005589*u*u:62.92;
  return new Date((jde-2440587.5)*moonDay-deltaT*1000);
}
function forumDate(date,withTime=false){
  const d=new Date(date),pad=n=>String(n).padStart(2,"0");
  return pad(d.getUTCDate())+"."+pad(d.getUTCMonth()+1)+(withTime?", "+pad(d.getUTCHours())+":"+pad(d.getUTCMinutes()):"");
}
function moonHoursMinutes(ms){
  const totalMinutes=Math.max(1,Math.ceil(ms/60000)),hours=Math.floor(totalMinutes/60),minutes=totalMinutes%60,parts=[];
  if(hours)parts.push(hours+" "+plural(hours,"час","часа","часов"));
  if(minutes)parts.push(minutes+" "+plural(minutes,"минута","минуты","минут"));
  return parts.join(" ");
}
function renderMoonStatus(){
  const now=new Date(),peaks=fullMoonCandidates(now),threshold=.985;
  const half=Math.acos(2*threshold-1)/(2*Math.PI)*29.530588853*moonDay;
  const active=peaks.find(p=>now>=p-half&&now<=p.valueOf()+half);
  let text;
  if(active){const end=new Date(active.valueOf()+half);text='<strong>Полнолуние сейчас, скорее загружай котлы!</strong> Оно продлится до '+forumDate(end)+', осталось '+moonHoursMinutes(end-now)+'.';}
  else{
    const next=peaks.find(p=>p.valueOf()-half>now)||peaks[peaks.length-1],start=new Date(next.valueOf()-half),end=new Date(next.valueOf()+half),remaining=start-now,days=Math.max(1,Math.ceil(remaining/moonDay)),phase=moonIllumination(now).phase;
    const phaseText=phase<.035||phase>.965?"Сейчас новолуние.":phase<.5?"Сейчас Луна растёт.":"Сейчас Луна убывает.";
    const remainingText=remaining<moonDay?moonHoursMinutes(remaining):days+' '+plural(days,"день","дня","дней");
    text=phaseText+' Ближайшее полнолуние будет с '+forumDate(start)+' по '+forumDate(end)+'. До начала осталось '+remainingText+'.';
  }
  $("moonStatus").innerHTML='<p>'+text+'</p>';
}
function plural(n,one,few,many){const n10=n%10,n100=n%100;return n10===1&&n100!==11?one:n10>=2&&n10<=4&&(n100<12||n100>14)?few:many;}
function calculatorIngredientGroups(){
  const groups=new Map();
  for(const ingredient of state.ingredients){
    const key=[ingredient.level,ingredient.rarity].join('-');
    if(!groups.has(key))groups.set(key,{level:ingredient.level,rarity:ingredient.rarity,power:HpwfValueModel.powerOf(ingredient),ingredients:[]});
    groups.get(key).ingredients.push(ingredient);
  }
  return [...groups.values()];
}
function calculatedValueText(estimate){
  if(estimate.partial)return 'Не все компоненты описаны: ценность пока не рассчитана';
  const range=estimate.minimum===estimate.maximum?'':' ('+fmt(Math.round(estimate.minimum))+'–'+fmt(Math.round(estimate.maximum))+')';
  return fmt(Math.round(estimate.nominal))+range;
}
const calculatorDurations={1:["5m","1h","5h","1w"],2:["1h","5h","1w","1mo"],3:["1w","1mo","2mo"]};
const calculatorDurationLabels={"5m":"5 минут","1h":"1 час","5h":"5 часов","1w":"1 неделя","1mo":"1 месяц","2mo":"2 месяца"};
function syncPotionDurationOptions(select,level){
  const previous=select.value;
  const durations=[...new Set([...durationOrder,...(previous?[previous]:[])])].filter(d=>Number(level)!==3||d!=="5h");
  select.innerHTML='<option value="">не указана</option>'+durations.map(d=>'<option value="'+esc(d)+'">'+esc(lowerInitial(state.mechanics?.toxicity?.durationLabels?.[d]||d))+'</option>').join("");
  select.value=durations.includes(previous)?previous:"";
}
const calculatorLevelWords={1:"первого",2:"второго",3:"третьего"};
const calculatorEffectDivisors={};
const testBrewState={sequence:[],duration:"",finished:false,ready:false};
const testBrewRarityOrder={common:0,seasonal:1,very_rare:2};
const testBrewRarityLabels={common:"обычный",seasonal:"сезонный",very_rare:"особо редкий"};

function testBrewItemLabel(item){
  if(item.type==="ingredient")return state.ingredients.find(x=>x.id===item.ref)?.name||item.ref;
  if(item.type==="action")return state.actions.find(x=>x.id===item.ref)?.name||item.ref;
  if(item.type==="moon")return "Свет полной луны";
  return item.ref||item.type;
}
function testBrewChoice(item,type){
  const isIngredient=type==="ingredient",isMoon=type==="moon";
  const name=item.name||(isMoon?"Свет полной луны":"Элемент"),image=item.imageUrl;
  const detail=isIngredient?testBrewRarityLabels[item.rarity]+", "+item.level+" уровень":isMoon?"дополнительный ингредиент":item.level+" уровень";
  const disabled=isMoon&&testBrewState.sequence.some(x=>x.type==="moon");
  return '<button type="button" class="test-brew-choice" data-test-brew-type="'+type+'" data-test-brew-ref="'+esc(item.id)+'" aria-label="Добавить: '+esc(name)+', '+esc(detail)+'" title="'+esc(name)+' · '+esc(detail)+'"'+(disabled?' disabled':'')+'>'
    +(image?'<img src="'+esc(image)+'" alt="">':'<span class="test-brew-choice-placeholder">✦</span>')+'</button>';
}
function testBrewRenderPalette(){
  $("testBrewIngredientRows").innerHTML=[1,2,3].map(level=>{
    const items=state.ingredients.filter(x=>Number(x.level)===level).sort((a,b)=>testBrewRarityOrder[a.rarity]-testBrewRarityOrder[b.rarity]||potionCollator.compare(a.name,b.name));
    return '<section class="test-brew-level"><h3>'+level+' уровень</h3><div class="test-brew-choice-row">'+items.map(item=>testBrewChoice(item,"ingredient")).join("")+'</div></section>';
  }).join("");
  const actions=state.actions.filter(x=>x.kind==="action").sort((a,b)=>a.level-b.level);
  const moon=state.actions.find(x=>x.kind==="moon")||{id:"full-moon",name:"Свет полной луны",imageUrl:"assets/catalog/full-moon.png"};
  $("testBrewActionRow").innerHTML=actions.map(item=>testBrewChoice(item,"action")).join("")+testBrewChoice(moon,"moon");
}
function testBrewIngredientCount(){
  return testBrewState.sequence.filter(x=>x.type==="ingredient").length;
}
function testBrewResetResult(){
  testBrewState.finished=false;
  testBrewState.duration="";
  $("testBrewResult").innerHTML="";
}
function testBrewRender(){
  const count=testBrewIngredientCount(),full=count>=11;
  $("testBrewIngredientCount").textContent=count+" из 11";
  $("testBrewChoices").hidden=full;
  $("testBrewFull").hidden=!full;
  $("testBrewClear").disabled=!testBrewState.sequence.length;
  $("testBrewFinish").disabled=!count;
  $("testBrewFinish").hidden=testBrewState.finished;
  $("testBrewSequence").innerHTML=testBrewState.sequence.length?testBrewState.sequence.map(item=>
    '<li><span>'+esc(testBrewItemLabel(item))+'</span></li>'
  ).join(""):'<li class="test-brew-empty">Добавляй ингредиенты и действия в том же порядке, что и в настоящий котёл.</li>';
  testBrewRenderPalette();
}
function testBrewAdd(type,ref){
  if(type==="ingredient"&&testBrewIngredientCount()>=11)return;
  if(type==="moon"&&testBrewState.sequence.some(x=>x.type==="moon"))return;
  testBrewState.sequence.push({type,ref});
  testBrewResetResult();
  testBrewRender();
}
function testBrewSignature(sequence){
  return JSON.stringify((sequence||[]).map(item=>({type:item.type,ref:item.ref})));
}
function testBrewMatchingPotions(){
  const signature=testBrewSignature(testBrewState.sequence),recipes=Object.values(state.recipes).flat();
  const potionIds=new Set(recipes.filter(recipe=>testBrewSignature(recipe.sequence)===signature).map(recipe=>recipe.potionId));
  return Object.values(state.potions).flat().filter(potion=>potionIds.has(potion.id));
}
function testBrewValueEstimate(){
  return HpwfValueModel.sequence(testBrewState.sequence,state.ingredients,state.mechanics);
}
function testBrewLevels(){
  const ingredients=Object.fromEntries(state.ingredients.map(x=>[x.id,x])),actions=Object.fromEntries(state.actions.map(x=>[x.id,x]));
  const potionLevel=Math.max(0,...testBrewState.sequence.filter(x=>x.type==="ingredient").map(x=>Number(ingredients[x.ref]?.level||0)));
  const actionLevel=Math.max(0,...testBrewState.sequence.filter(x=>x.type==="action").map(x=>Number(actions[x.ref]?.level||0)));
  return {potionLevel,rollLevel:Math.max(potionLevel,actionLevel)};
}
function testBrewEffectCards(level,duration,estimate,rollLevel=level){
  const divisors=calculatorEffectDivisors[rollLevel]?.[duration]||calculatorEffectDivisors[level]?.[duration];
  if(!duration)return "";
  if(estimate.partial)return '<p class="calculator-effects-unavailable">Сначала нужно описать все компоненты рецепта.</p>';
  if(!divisors)return '<p class="calculator-effects-unavailable">Для этой длительности пока недостаточно данных для надёжного прогноза.</p>';
  return '<div class="calculator-effects-head"><span>Зелье '+calculatorLevelWords[level]+' уровня · '+calculatorDurationLabels[duration]+'</span><strong>Один из трёх возможных эффектов</strong></div><div class="calculator-effects-grid">'
    +[["concentration","Концентрация"],["efficiency","Эффективность"],["resistance","Устойчивость"]].map(([key,label])=>{
      const value=Math.ceil(estimate.nominal/divisors[key]),from=Math.ceil(estimate.minimum/divisors[key]),to=Math.ceil(estimate.maximum/divisors[key]);
      const prefix=key==="efficiency"?"":"+",suffix=key==="efficiency"?"%":"";
      return '<div class="calculator-effect-card"><strong class="calculator-effect-label">'+label+'</strong><div class="calculator-effect-value"><span>'+prefix+'</span><strong>'+fmt(value)+'</strong>'+(from===to?'':'<span class="calculator-effect-range"> ('+fmt(from)+'–'+fmt(to)+')</span>')+'<span>'+suffix+'</span></div></div>';
    }).join('<span class="calculator-effect-or">или</span>')+'</div>';
}
function testBrewExpandedRecipe(){
  const ingredientCount=testBrewIngredientCount();
  return '<section class="test-brew-expanded-recipe"><div class="test-brew-expanded-head"><div><p class="eyebrow">Последовательность варки</p><h3>Рецепт</h3></div><span>'+ingredientCount+' '+plural(ingredientCount,'ингредиент','ингредиента','ингредиентов')+'</span></div><div class="recipe-sequence test-brew-inline-recipe">'+recipeItems({sequence:testBrewState.sequence})+'</div></section>';
}
function testBrewExistingResult(potions){
  const categoryLabels={standard_new:"Нового образца",standard_old:"Старого образца",special:"Именное или особое",mana:"Зелье маны"};
  const cards=potions.map(potion=>{
    const meta=[categoryLabels[potion.category],potion.level?potion.level+" уровень":null,potion.duration?(state.mechanics?.toxicity?.durationLabels?.[potion.duration]||calculatorDurationLabels[potion.duration]):null].filter(Boolean).join(" · ");
    const estimate=testBrewValueEstimate();
    const value=potion.value!=null?'<p class="test-brew-observed-value">Ценность: '+fmt(potion.value)+'</p>':'<p class="test-brew-observed-value calculated">Расчётная ценность: '+calculatedValueText(estimate)+'</p>';
    return '<article class="test-brew-match"><h4>'+esc(potionTitle(potion))+'</h4><p class="meta">'+esc(meta)+'</p>'
      +(potionEffectSummary(potion)?'<p class="potion-effect">'+esc(potionEffectSummary(potion))+'</p>':"")
      +(potion.author?'<p class="test-brew-author">Автор: '+potionAuthorButton(potion.author)+'</p>':"")+value+'</article>';
  }).join("");
  $("testBrewResult").innerHTML=testBrewExpandedRecipe()+'<section class="test-brew-conclusion"><div class="test-brew-result-title found"><p class="eyebrow">Совпадение найдено</p><h3>'+(potions.length===1?'Этот рецепт уже есть в базе':'Этот рецепт соответствует нескольким зельям')+'</h3></div><div class="test-brew-matches">'+cards+'</div></section>';
}
function testBrewNewResult(){
  const estimate=testBrewValueEstimate(),levels=testBrewLevels(),durations=calculatorDurations[levels.rollLevel]||[];
  if(!durations.includes(testBrewState.duration))testBrewState.duration="";
  const options=durations.map(duration=>'<option value="'+duration+'"'+(duration===testBrewState.duration?' selected':'')+'>'+calculatorDurationLabels[duration]+'</option>').join("");
  const levelWord=calculatorLevelWords[levels.potionLevel]||String(levels.potionLevel);
  $("testBrewResult").innerHTML=testBrewExpandedRecipe()+'<section class="test-brew-conclusion"><div class="test-brew-result-title new"><p class="eyebrow">Новый рецепт</p><h3>Такого рецепта в базе пока нет</h3><p>После варки стоит добавить его в базу.</p></div>'
    +'<div class="test-brew-estimate"><h3>Предварительная оценка</h3><div class="test-brew-estimate-grid"><div><span>Уровень</span><strong>Зелье '+levelWord+' уровня</strong></div><div><span>Примерная ценность</span><strong>'+calculatedValueText(estimate)+'</strong></div></div>'
    +'<label class="field test-brew-duration"><span>Выбери длительность</span><select id="testBrewDuration"><option value="">длительность не выбрана</option>'+options+'</select></label>'
    +'<div class="calculator-effects test-brew-effects"'+(testBrewState.duration?'':' hidden')+'>'+testBrewEffectCards(levels.potionLevel,testBrewState.duration,estimate,levels.rollLevel)+'</div></div></section>';
}
function testBrewFinish(){
  if(!testBrewIngredientCount())return;
  testBrewState.finished=true;
  const matches=testBrewMatchingPotions();
  if(matches.length)testBrewExistingResult(matches);
  else testBrewNewResult();
  $("testBrewChoices").hidden=true;
  $("testBrewFull").hidden=true;
  $("testBrewFinish").hidden=true;
  requestAnimationFrame(()=>$("testBrewResult").scrollIntoView({behavior:"smooth",block:"start"}));
}
function initTestBrew(){
  if(!$("test-brew")||testBrewState.ready||!state.ingredients.length)return;
  testBrewState.ready=true;
  $("testBrewChoices").addEventListener("click",event=>{
    const button=event.target.closest("[data-test-brew-type]");
    if(button&&!button.disabled)testBrewAdd(button.dataset.testBrewType,button.dataset.testBrewRef);
  });
  $("testBrewClear").addEventListener("click",()=>{testBrewState.sequence=[];testBrewResetResult();testBrewRender();});
  $("testBrewFinish").addEventListener("click",testBrewFinish);
  $("testBrewResult").addEventListener("change",event=>{
    if(event.target.id!=="testBrewDuration")return;
    testBrewState.duration=event.target.value;
    testBrewNewResult();
  });
  testBrewRender();
}
let calculatorLevel=null;
function initValueCalculator(){
  const rarityNames={common:"Обычный",seasonal:"Сезонный редкий",very_rare:"Особо редкий"};
  $("calculatorIngredients").innerHTML=calculatorIngredientGroups().map(group=>{const {level,rarity,power,ingredients}=group,label=rarityNames[rarity];return '<label class="calculator-field"><span>'+level+' уровень · '+esc(label)+'<small>'+fmt(Math.round(power))+'</small></span><input class="calculator-quantity" type="text" inputmode="numeric" pattern="[0-9]*" value="0" data-ref="'+ingredients[0].id+'" data-rarity="'+rarity+'" data-level="'+level+'" aria-label="Количество: '+level+' уровень, '+esc(label.toLowerCase())+'"></label>';}).join("");
  document.querySelectorAll(".calculator-quantity").forEach(input=>input.addEventListener("input",updateValueCalculator));
  $("calculatorMoon").addEventListener("change",()=>updateValueCalculator());
  $("calculatorDuration").addEventListener("change",updateValueCalculator);
  updateValueCalculator();
}
function updateCalculatorDurations(level){
  if(calculatorLevel===level)return;
  const select=$("calculatorDuration"),previous=select.value,durations=calculatorDurations[level]||[];
  calculatorLevel=level;
  select.disabled=!level;
  select.innerHTML='<option value="">'+(level?"выбери длительность":"сначала добавь ингредиенты")+'</option>'+durations.map(duration=>'<option value="'+duration+'">'+calculatorDurationLabels[duration]+'</option>').join("");
  if(durations.includes(previous))select.value=previous;
}
function renderCalculatorEffects(level,duration,nominal,minimum,maximum){
  const root=$("calculatorEffects"),divisors=calculatorEffectDivisors[level]?.[duration];
  if(!duration||!level){root.hidden=true;root.innerHTML="";return;}
  root.hidden=false;
  if(!divisors){
    root.innerHTML='<p class="calculator-effects-unavailable">Для зелий длительностью '+calculatorDurationLabels[duration].toLowerCase()+' пока недостаточно данных для надёжного прогноза.</p>';
    return;
  }
  const cards=[["concentration","Концентрация"],["efficiency","Эффективность"],["resistance","Устойчивость"]].map(([key,label])=>{
    const value=Math.ceil(nominal/divisors[key]),from=Math.ceil(minimum/divisors[key]),to=Math.ceil(maximum/divisors[key]);
    const prefix=key==="efficiency"?"":"+",suffix=key==="efficiency"?"%":"";
    return '<div class="calculator-effect-card"><strong class="calculator-effect-label">'+label+'</strong><div class="calculator-effect-value"><span>'+prefix+'</span><strong>'+fmt(value)+'</strong>'+(from===to?'':'<span class="calculator-effect-range"> ('+fmt(from)+'–'+fmt(to)+')</span>')+'<span>'+suffix+'</span></div></div>';
  }).join('<span class="calculator-effect-or">или</span>');
  root.innerHTML='<div class="calculator-effects-head"><span>Зелье '+calculatorLevelWords[level]+' уровня · '+calculatorDurationLabels[duration]+'</span><strong>Один из трёх возможных эффектов</strong></div><div class="calculator-effects-grid">'+cards+'</div>';
}
function updateValueCalculator(){
  const inputs=[...document.querySelectorAll(".calculator-quantity")];
  inputs.forEach(input=>input.value=Math.max(0,Math.floor(Number(input.value)||0)));
  const total=inputs.reduce((sum,input)=>sum+Number(input.value),0);
  const activeLevels=inputs.filter(input=>Number(input.value)>0).map(input=>Number(input.dataset.level));
  const level=activeLevels.length?Math.max(...activeLevels):null;
  updateCalculatorDurations(level);
  $("calculatorDetectedLevel").innerHTML=level?'<span class="calculator-level-value">Получится зелье <strong>'+calculatorLevelWords[level]+'</strong> уровня</span>':'<span class="calculator-level-value">Уровень зелья пока не определён</span><small>Добавь хотя бы один ингредиент</small>';
  $("calculatorCount").textContent=total+" из 11";
  $("calculatorCount").classList.toggle("error",total>11);
  if(total>11){
    $("calculatorResult").className="calculator-result error";
    $("calculatorResult").textContent="Добавлено больше 11 ингредиентов. Проверь рецепт!";
    $("calculatorEffects").hidden=true;
    $("calculatorEffects").innerHTML="";
    return;
  }
  const ingredients=Object.fromEntries(state.ingredients.map(x=>[x.id,x]));
  const estimate=HpwfValueModel.estimate(inputs.map(input=>({ingredient:ingredients[input.dataset.ref],count:Number(input.value)})),$("calculatorMoon").checked,state.mechanics);
  const finalEstimate=estimate.empirical?{...estimate,...estimate.empirical}:estimate;
  const {nominal,minimum,maximum}=finalEstimate;
  $("calculatorResult").className="calculator-result";
  $("calculatorResult").innerHTML=total?'<span>Примерная ценность</span><div class="calculator-value-line"><strong>'+calculatedValueText(finalEstimate)+'</strong></div>':'<span>Примерная ценность</span><strong>—</strong><small>Добавь ингредиенты, чтобы увидеть расчёт</small>';
  renderCalculatorEffects(level,$("calculatorDuration").value,nominal,minimum,maximum);
}
function renderMechanics(){
  const m=state.mechanics;
  const d=m.toxicity.durationLabels;
  const toxRows=["5m","1h","5h","1w","1mo","2mo"].map(k=>{
    const v1=m.toxicity.byLevel["1"][k],v2=m.toxicity.byLevel["2"][k],v3=m.toxicity.byLevel["3"][k];
    const show=v=>v==null?"—":v;
    return '<tr><td>'+d[k]+'</td><td>'+show(v1)+'</td><td>'+show(v2)+'</td><td>'+show(v3)+'</td></tr>';
  }).join("");
  const gatheringRows=m.gatheringLevels.map(x=>{
    const rewards=x.rewards||[],prize=rewards.find(r=>r.startsWith("Приз:")),drops=rewards.filter(r=>!r.startsWith("Приз:"));
    const prizeText=prize?prize.replace(/^Приз:\s*/,""):"—";
    const difficulty=x.questDifficulty?"x"+String(x.questDifficulty).replace(".",","):"—";
    const dropText=drops.length?'<div class="mechanics-lines">'+drops.map(r=>'<span>'+esc(r)+'</span>').join("")+'</div>':"—";
    return '<tr><td>'+x.level+'</td><td>'+fmt(x.thresholdXp)+'</td><td>'+esc(prizeText)+'</td><td>'+difficulty+'</td><td>'+dropText+'</td></tr>';
  }).join("");
  $("mechanicsContent").innerHTML=
    '<article class="mechanic-card wide"><h3>Ценность и величина эффекта</h3><p>Расчёт учитывает состав и возможный разброс силы ингредиентов. Свет полной луны даёт дополнительный бонус к ценности.</p><p>Величина эффекта получается делением итоговой ценности на коэффициент для выбранных длительности и вида эффекта с округлением вверх. Для двух месяцев коэффициент равен 800.</p></article>'
    +'<article class="mechanic-card wide"><h3>Какая токсикация у зелий</h3><p>'+m.toxicity.rule+'</p><div class="table-wrap"><table><thead><tr><th>Длительность</th><th>1 уровень</th><th>2 уровень</th><th>3 уровень</th></tr></thead><tbody>'+toxRows+'</tbody></table></div></article>'
    +'<article class="mechanic-card wide"><h3>Опыт зельеварения</h3><p class="callout">'+m.brewingExperienceNote+'</p><div class="table-wrap"><table><thead><tr><th>Уровень зельевара</th><th>Порог опыта</th><th>Ингредиент 1 уровня</th><th>Ингредиент 2 уровня</th><th>Ингредиент 3 уровня</th></tr></thead><tbody>'
      +m.brewingExperience.map(x=>'<tr><td>'+x.brewerLevel+'</td><td>'+x.thresholdXp+'</td><td>'+(x.xpPerIngredient["1"]==null?"—":formatXp(x.xpPerIngredient["1"]))+'</td><td>'+(x.xpPerIngredient["2"]==null?"—":formatXp(x.xpPerIngredient["2"]))+'</td><td>'+(x.xpPerIngredient["3"]==null?"—":formatXp(x.xpPerIngredient["3"]))+'</td></tr>').join("")
      +'</tbody></table></div></article>'
    +'<article class="mechanic-card wide"><h3>Система уровней сбора ингредиентов</h3><div class="gathering-notes"><p>'+esc(m.gatheringNote)+'</p><p>'+esc(m.gatheringLectureNote)+'</p></div><div class="table-wrap"><table class="gathering-table"><thead><tr><th>Уровень</th><th>Опыт</th><th>Приз за уровень</th><th>Усложнение квеста ВП</th><th>Ингредиенты и шансы выпадения</th></tr></thead><tbody>'+gatheringRows+'</tbody></table></div></article>';
}

function potionTitle(p){
  if(p.name) return p.name;
  if(p.category==="standard_old") return "Зелье старого образца №"+(p.number??"—");
  const e=(p.effects||[])[0];
  if(e&&p.number!=null) return "Зелье "+(effectWords[e.type]||e.type)+" №"+p.number;
  return p.number!=null?"Зелье №"+p.number:"Зелье без названия";
}
function comparePotions(a,b){
  const byTitle=potionCollator.compare(potionTitle(a),potionTitle(b));
  if(byTitle) return byTitle;
  const byNumber=(a.number??Number.MAX_SAFE_INTEGER)-(b.number??Number.MAX_SAFE_INTEGER);
  if(byNumber) return byNumber;
  const byDuration=durationOrder.indexOf(a.duration)-durationOrder.indexOf(b.duration);
  if(byDuration) return byDuration;
  return potionCollator.compare(potionEffectSummary(a),potionEffectSummary(b));
}
function effectValue(p,type){
  const e=(p.effects||[]).find(x=>x.type===type);
  return e?Number(e.value):-Infinity;
}
function effectLine(e){
  if(!e) return "";
  if(e.type==="custom"||e.unit==="text") return String(e.value||"");
  const unit=e.unit==="percent"?"%":"";
  return (Number(e.value)>=0?"+":"")+e.value+unit+" "+(effectWords[e.type]||e.type);
}
function potionEffectSummary(p){
  return (p.effects||[]).map(effectLine).join(" · ");
}
function recipeItems(r,ingredients=state.ingredients){
  const im=Object.fromEntries(ingredients.map(x=>[x.id,x]));
  const am=Object.fromEntries(state.actions.map(x=>[x.id,x]));
  return (r.sequence||[]).map(item=>{
    if(item.type==="ingredient") return '<span class="recipe-ingredient">'+esc(im[item.ref]?.name||item.ref||"неизвестный ингредиент")+'</span>';
    if(item.type==="action") return '<span class="recipe-action">'+esc(am[item.ref]?.name||item.ref||"действие")+'</span>';
    if(item.type==="moon") return '<span class="recipe-moon">Свет полной луны</span>';
    if(item.type==="unresolved") return '<span class="recipe-unresolved">['+esc(item.raw||item.label||item.value||item.ref||"неизвестный элемент")+']</span>';
    return '<span class="recipe-unresolved">['+esc(item.ref||item.raw||item.type||"неизвестный элемент")+']</span>';
  }).join('<span class="recipe-plus"> + </span>');
}
function nominalRecipeValue(r){
  return HpwfValueModel.sequence(r.sequence,state.ingredients,state.mechanics);
}
function recipesForPotion(potionId){
  return Object.values(state.recipes).flat().filter(r=>r.potionId===potionId);
}
function currentRecipeLevel(){
  return recipeView.startsWith("level")?Number(recipeView.replace("level","")):null;
}
function selectedRecipeEra(){
  return document.querySelector('input[name="recipe-era"]:checked')?.value||"all";
}
function selectedRecipeRarities(){
  return new Set([...document.querySelectorAll('input[name="recipe-rarity"]:checked')].map(x=>x.value));
}
function selectedRecipeMoonModes(){
  return new Set([...document.querySelectorAll('input[name="recipe-moon"]:checked')].map(x=>x.value));
}
function updateRecipeMoonSummary(){
  const selected=selectedRecipeMoonModes(),summary=document.querySelector("[data-recipe-moon-summary]");
  if(!summary)return;
  summary.textContent=selected.size===2?"все варианты":selected.has("with")?"с луной":"без луны";
}
function recipeMatchesRarities(r,allowed){
  if(allowed.size===3)return true;
  const items=(r.sequence||[]).filter(item=>item.type==="ingredient");
  if(!items.length)return false;
  const im=Object.fromEntries(state.ingredients.map(x=>[x.id,x]));
  return items.every(item=>{
    const rarity=im[item.ref]?.rarity;
    return rarity&&allowed.has(rarity);
  });
}
function recipeHasMoon(r){
  return (r.sequence||[]).some(item=>item.type==="moon");
}
function recipeMatchesMoon(r,allowed){
  return allowed.has(recipeHasMoon(r)?"with":"without");
}
function recipeAvailabilityIsDefault(){
  return selectedRecipeRarities().size===3&&selectedRecipeMoonModes().size===2;
}
function recipeMatchesAvailability(r){
  return recipeMatchesRarities(r,selectedRecipeRarities())&&recipeMatchesMoon(r,selectedRecipeMoonModes());
}
function recipesVisibleForPotion(p){
  const recipes=recipesForPotion(p.id);
  if(potionMatchesAuthorQuery(p)||recipeAvailabilityIsDefault())return recipes;
  return recipes.filter(recipeMatchesAvailability);
}
function potionMatchesAvailability(p){
  return recipesVisibleForPotion(p).length>0;
}
function recipeEffectNumber(p,type){
  const e=(p.effects||[]).find(x=>x.type===type&&x.value!=null&&x.value!==""&&Number.isFinite(Number(x.value)));
  return e?Number(e.value):null;
}
function recipeRangeText(from,to,type){
  return type==="efficiency"?"от "+fmt(from)+" до "+fmt(to)+"%":"от +"+fmt(from)+" до +"+fmt(to);
}
function updateRecipeRangeVisual(){
  const low=$("recipeRangeMin"),high=$("recipeRangeMax"),track=$("recipeDualRange");
  const floor=Number(low.min),ceiling=Number(low.max),span=Math.max(1,ceiling-floor);
  const from=ceiling===floor?0:(Number(low.value)-floor)/span*100,to=ceiling===floor?100:(Number(high.value)-floor)/span*100;
  track.style.setProperty("--range-from",from+"%");
  track.style.setProperty("--range-to",to+"%");
  $("recipeRangeOutput").textContent=recipeRangeText(Number(low.value),Number(high.value),$("recipeEffectFilter").value);
}
function syncRecipeRange(changed){
  const low=$("recipeRangeMin"),high=$("recipeRangeMax");
  if(Number(low.value)>Number(high.value)){
    if(changed===low)low.value=high.value;
    else high.value=low.value;
  }
  updateRecipeRangeVisual();
}
function lowerInitial(text){return String(text).replace(/^./u,letter=>letter.toLocaleLowerCase("ru-RU"));}
function setRecipeFilterOptions(select,items,emptyLabel){
  const previous=select.value;
  select.innerHTML='<option value="">'+lowerInitial(emptyLabel)+'</option>'+items.map(([value,label])=>'<option value="'+esc(value)+'">'+esc(lowerInitial(label))+'</option>').join("");
  if(items.some(([value])=>value===previous))select.value=previous;
}
function updateRecipeFilterControls(){
  const level=currentRecipeLevel(),panel=$("recipeAdvancedFilters");
  if(recipeAuthorSearchResults()!==null){panel.hidden=true;return;}
  panel.hidden=false;
  document.querySelector(".recipe-era-filter").hidden=!level;
  if(!level){
    $("newPotionFilters").hidden=true;
    $("recipeEffectRange").hidden=true;
    return;
  }
  const allNew=(state.potions["standard-new"]||[]).filter(p=>Number(p.level)===level);
  const durationValues=[...new Set(allNew.map(p=>p.duration).filter(Boolean))].sort((a,b)=>durationOrder.indexOf(a)-durationOrder.indexOf(b));
  setRecipeFilterOptions($("recipeDurationFilter"),durationValues.map(value=>[value,state.mechanics?.toxicity?.durationLabels?.[value]||value]),"Все длительности");
  const duration=$("recipeDurationFilter").value;
  const availableForEffects=duration?allNew.filter(p=>p.duration===duration):allNew;
  const effectValues=recipeEffectOrder.filter(type=>availableForEffects.some(p=>recipeEffectNumber(p,type)!=null));
  setRecipeFilterOptions($("recipeEffectFilter"),effectValues.map(type=>[type,effectLabels[type]]),"Все эффекты");
  const era=selectedRecipeEra(),newFilters=$("newPotionFilters");
  newFilters.hidden=era!=="new";
  if(era!=="new"){$("recipeEffectRange").hidden=true;return;}
  const effect=$("recipeEffectFilter").value;
  if(!duration||!effect){$("recipeEffectRange").hidden=true;return;}
  const values=allNew
    .filter(p=>p.duration===duration&&potionMatchesAvailability(p))
    .map(p=>recipeEffectNumber(p,effect)).filter(v=>v!=null);
  if(!values.length){$("recipeEffectRange").hidden=true;return;}
  const floor=Math.min(...values),ceiling=Math.max(...values),key=[level,duration,effect,[...selectedRecipeRarities()].sort().join(","),[...selectedRecipeMoonModes()].sort().join(","),floor,ceiling].join("|");
  const low=$("recipeRangeMin"),high=$("recipeRangeMax");
  low.min=high.min=String(floor);low.max=high.max=String(ceiling);low.step=high.step="1";
  if(recipeFilterState.rangeKey!==key){low.value=String(floor);high.value=String(ceiling);recipeFilterState.rangeKey=key;}
  else{low.value=String(Math.max(floor,Math.min(ceiling,Number(low.value))));high.value=String(Math.max(floor,Math.min(ceiling,Number(high.value))));}
  $("recipeRangeFloor").textContent=effect==="efficiency"?fmt(floor)+"%":"+"+fmt(floor);
  $("recipeRangeCeiling").textContent=effect==="efficiency"?fmt(ceiling)+"%":"+"+fmt(ceiling);
  $("recipeEffectRange").hidden=false;
  syncRecipeRange();
}
function potionSearchText(p){
  return recipeSearchNorm([potionTitle(p),p.name,p.number].filter(x=>x!=null&&x!=="").join(" "));
}
function potionAuthorButton(author){
  const nick=String(author??"").trim();
  return nick?'<button type="button" class="potion-author-link" data-potion-author="'+esc(nick)+'" aria-label="'+esc("Показать зелья автора "+nick)+'">'+esc(nick)+'</button>':"";
}
function potionMatchesAuthorQuery(p){
  const query=norm($("recipeSearch")?.value),author=norm(p.author);
  if(!query||!author)return false;
  return recipeFilterState.author?author===norm(recipeFilterState.author):author.includes(query);
}
function recipeAuthorSearchResults(){
  if(!norm($("recipeSearch")?.value))return null;
  const matches=Object.values(state.potions).flat().filter(potionMatchesAuthorQuery);
  if(!matches.length&&!recipeFilterState.author)return null;
  return [...new Map(matches.filter(p=>recipesForPotion(p.id).length).map(p=>[p.id,p])).values()].sort(comparePotions);
}
function searchPotionsByAuthor(author){
  if(accessMode!=="authenticated")return;
  const field=$("recipeSearch"),nick=String(author??"").trim();
  if(!field||!nick)return;
  field.value=nick;recipeFilterState.author=nick;
  openFunctionalTab("potions");updateRecipeFilterControls();renderRecipeBrowser();
  field.focus({preventScroll:true});
}
function clearPotionAuthorSearch(){
  const field=$("recipeSearch");if(!field)return;
  field.value="";recipeFilterState.author="";
  updateRecipeFilterControls();renderRecipeBrowser();field.focus({preventScroll:true});
}
function renderPotionAuthorNote(p){
  const comment=["special","mana"].includes(p.category)?String(p.description??"").trim():"",author=String(p.author??"").trim();
  if(!comment&&!author) return "";
  return '<div class="potion-author-note">'
    +(comment?'<p class="potion-author-comment">'+esc(comment)+'</p>':"")
    +(author?'<p class="potion-author-name">Автор: '+potionAuthorButton(author)+'</p>':"")+'</div>';
}
function renderPotionCard(p){
  const rs=recipesVisibleForPotion(p);
  const observed=p.value!=null;
  const imageHtml=p.imageUrl?'<img class="potion-icon" src="'+esc(p.imageUrl)+'" alt="">':"";
  const recipeHtml=rs.map(r=>{
    const est=nominalRecipeValue(r);
    const estimate=p.category!=='standard_old'&&p.category!=='mana'?'<div class="recipe-estimate">Расчётная ценность: '+calculatedValueText(est)+'</div>':"";
    return '<div class="recipe-line"><div class="recipe-sequence">'+recipeItems(r)+'</div>'+estimate
      +(typeof canEditPotions==="function"&&canEditPotions()?'<button type="button" class="potion-edit-link" data-edit-recipe="'+esc(r.id)+'">Изменить рецепт</button>':"")+'</div>';
  }).join("");
  const valueHtml=observed?'<p class="potion-value">Ценность: '+fmt(p.value)+'</p>':"";
  const meta=[state.mechanics?.toxicity?.durationLabels?.[p.duration]||p.duration,p.toxicity==null?null:"токсикация "+p.toxicity].filter(Boolean);
  return '<article class="potion-card">'
    +'<div class="potion-card-head"><div class="potion-title-wrap">'+imageHtml+'<div><h4>'+esc(potionTitle(p))+'</h4><p class="potion-effect">'+esc(potionEffectSummary(p)||"Эффект пока не указан")+'</p></div></div>'
    +'<div class="badges">'+meta.map(x=>'<span class="badge">'+esc(x)+'</span>').join("")+'</div></div>'
    +'<div class="potion-recipes"><p class="recipe-label">'+(rs.length===1?"Рецепт":"Рецепты")+'</p>'+recipeHtml+'</div>'
    +renderPotionAuthorNote(p)+valueHtml
    +(typeof canEditPotions==="function"&&canEditPotions()?'<button type="button" class="potion-edit-link" data-edit-potion="'+esc(p.id)+'">Изменить данные зелья</button>':"")+'</article>';
}
function durationBlock(title,potions,sorter){
  if(!potions.length) return "";
  const q=recipeSearchNorm($("recipeSearch").value);
  const sorted=[...potions].sort(sorter);
  return '<details class="duration-block"'+(q?' open':'')+'><summary><span>'+esc(title)+'</span><span class="duration-count">'+sorted.length+' '+plural(sorted.length,"зелье","зелья","зелий")+'</span></summary><div class="duration-content">'+sorted.map(renderPotionCard).join("")+'</div></details>';
}
function filterPotions(list){
  const q=recipeSearchNorm($("recipeSearch").value);
  if(!currentRecipeLevel())return list.filter(p=>{
    if(!potionMatchesAvailability(p))return false;
    return !q||potionSearchText(p).includes(q);
  });
  const era=selectedRecipeEra(),duration=$("recipeDurationFilter").value,effect=$("recipeEffectFilter").value;
  const rangeActive=era==="new"&&duration&&effect&&!$("recipeEffectRange").hidden;
  const from=rangeActive?Number($("recipeRangeMin").value):null,to=rangeActive?Number($("recipeRangeMax").value):null;
  return list.filter(p=>{
    if(era==="new"&&p.category!=="standard_new")return false;
    if(era==="old"&&p.category!=="standard_old")return false;
    if(!potionMatchesAvailability(p))return false;
    if(era==="new"){
      if(duration&&p.duration!==duration)return false;
      if(effect&&recipeEffectNumber(p,effect)==null)return false;
      if(rangeActive){const value=recipeEffectNumber(p,effect);if(value<from||value>to)return false;}
    }
    return !q||potionSearchText(p).includes(q);
  });
}
function effectSection(title,type,potions){
  const filtered=filterPotions(potions.filter(p=>(p.effects||[]).some(e=>e.type===type)));
  if(!filtered.length) return "";
  const blocks=durationOrder.map(d=>durationBlock(state.mechanics.toxicity.durationLabels[d],filtered.filter(p=>p.duration===d),(a,b)=>effectValue(a,type)-effectValue(b,type)||(a.number??999999)-(b.number??999999))).join("");
  return blocks?'<section class="recipe-effect-section"><h3>'+esc(title)+'</h3>'+blocks+'</section>':"";
}
function oldSection(level){
  const list=filterPotions((state.potions["standard-old"]||[]).filter(p=>p.level===level));
  if(!list.length) return "";
  const blocks=durationOrder.map(d=>durationBlock(state.mechanics.toxicity.durationLabels[d],list.filter(p=>p.duration===d),(a,b)=>(a.number??999999)-(b.number??999999))).join("");
  return blocks?'<section class="recipe-effect-section recipe-old-section"><h3>Старого образца</h3>'+blocks+'</section>':"";
}
function renderLevelView(level){
  const list=(state.potions["standard-new"]||[]).filter(p=>p.level===level);
  return '<div class="recipe-page-title"><p class="eyebrow">Рецепты</p><h2>Рецепты зелий '+calculatorLevelWords[level]+' уровня</h2></div>'
    +effectSection("Концентрация","concentration",list)
    +effectSection("Устойчивость","resistance",list)
    +effectSection("Эффективность","efficiency",list)
    +oldSection(level);
}
function specialGroupKey(p){
  if(p.category==="mana"||(p.effects||[]).some(e=>e.type==="mana")) return "mana";
  if((p.effects||[]).some(e=>e.type==="custom"||e.unit==="text")) return "other";
  const types=[...new Set((p.effects||[]).map(e=>e.type))];
  if(types.length===0) return "other";
  if(types.length>1) return "mixed";
  return ["concentration","resistance","efficiency"].includes(types[0])?types[0]:"other";
}
function flatSpecialList(title,key,list){
  const filtered=filterPotions(list.filter(p=>specialGroupKey(p)===key)).sort((a,b)=>String(potionTitle(a)).localeCompare(potionTitle(b),"ru"));
  return filtered.length?'<details class="duration-block"><summary><span>'+esc(title)+'</span><span class="duration-count">'+filtered.length+' '+plural(filtered.length,"зелье","зелья","зелий")+'</span></summary><div class="duration-content">'+filtered.map(renderPotionCard).join("")+'</div></details>':"";
}
function otherSpecialSection(list){
  const lists=flatSpecialList("Зелья маны","mana",list)+flatSpecialList("Зелья с уникальными эффектами","other",list);
  return lists?'<section class="recipe-effect-section"><h3>Прочее</h3>'+lists+'</section>':"";
}
function specialSection(title,key,list){
  const filtered=filterPotions(list.filter(p=>specialGroupKey(p)===key));
  if(!filtered.length) return "";
  const sorter=(a,b)=>{
    if(["concentration","resistance","efficiency"].includes(key)) return effectValue(a,key)-effectValue(b,key)||String(potionTitle(a)).localeCompare(potionTitle(b),"ru");
    return String(potionTitle(a)).localeCompare(potionTitle(b),"ru");
  };
  const blocks=durationOrder.map(d=>durationBlock(state.mechanics.toxicity.durationLabels[d],filtered.filter(p=>p.duration===d),sorter)).join("")
    +durationBlock("Без длительности",filtered.filter(p=>!p.duration),sorter);
  return blocks?'<section class="recipe-effect-section"><h3>'+esc(title)+'</h3>'+blocks+'</section>':"";
}
function renderSpecialView(){
  const list=[...(state.potions.special||[]),...(state.potions.mana||[])];
  return '<div class="recipe-page-title"><p class="eyebrow">Рецепты</p><h2>Именные и особые зелья</h2></div>'
    +specialSection("Концентрация","concentration",list)
    +specialSection("Устойчивость","resistance",list)
    +specialSection("Эффективность","efficiency",list)
    +specialSection("Несколько эффектов","mixed",list)
    +otherSpecialSection(list);
}
function visiblePotionCount(){
  const authorResults=recipeAuthorSearchResults();if(authorResults!==null)return authorResults.length;
  let list=recipeView==="special"?[...(state.potions.special||[]),...(state.potions.mana||[])]:[
    ...(state.potions["standard-new"]||[]),...(state.potions["standard-old"]||[])
  ].filter(p=>p.level===Number(recipeView.replace("level","")));
  return filterPotions(list).length;
}
function renderRecipeSearchResults(){
  const authorResults=recipeAuthorSearchResults();
  if(authorResults!==null){
    const title="Поиск по автору: «"+$("recipeSearch").value.trim()+"»";
    return '<div class="recipe-page-title"><p class="eyebrow">По всей базе</p><h2>'+esc(title)+'</h2><button type="button" class="text-action" data-clear-author-search>Сбросить поиск</button></div>'
      +(authorResults.length?'<div class="duration-content">'+authorResults.map(renderPotionCard).join("")+'</div>':'<div class="panel empty-state">По этому запросу ничего не найдено.</div>');
  }
  const level=Number(recipeView.replace("level",""));
  const list=recipeView==="special"?[...(state.potions.special||[]),...(state.potions.mana||[])]:[
    ...(state.potions["standard-new"]||[]),...(state.potions["standard-old"]||[])
  ].filter(p=>p.level===level);
  const found=filterPotions(list).sort(comparePotions);
  if(!found.length) return '<div class="panel empty-state">По этому запросу ничего не найдено.</div>';
  return '<div class="recipe-page-title"><p class="eyebrow">Поиск</p><h2>Результаты поиска в алфавитном порядке.</h2></div><div class="duration-content">'+found.map(renderPotionCard).join("")+'</div>';
}
function renderRecipeBrowser(){
  const searching=recipeSearchNorm($("recipeSearch").value)!=="";
  $("recipeBrowser").innerHTML=searching?renderRecipeSearchResults():(recipeView==="special"?renderSpecialView():renderLevelView(Number(recipeView.replace("level",""))));
  const count=visiblePotionCount();
  $("recipeCount").textContent=count+" "+plural(count,"зелье","зелья","зелий");
  if(!$("recipeBrowser").innerHTML.trim()) $("recipeBrowser").innerHTML='<div class="panel empty-state">По этому запросу ничего не найдено.</div>';
}

function renderWanted(){
  if(typeof renderDiscoveryWanted==="function")renderDiscoveryWanted();
}

async function loadPrivateData(password){
  const call=async(path,body={})=>{
    const r=await fetch("https://hpwf-potions-editor-api-siidraen-3125.vercel.app/api"+path,{
      method:"POST",headers:{"Content-Type":"application/json","X-Editor-Password":password},
      body:JSON.stringify(body),cache:"no-store"
    });
    let data={};try{data=await r.json();}catch(e){}
    if(!r.ok) throw new Error(data.error||("Ошибка сервера: "+r.status));
    return data;
  };
  const catalog=await call("/catalog");
  async function loadMany(paths){return (await Promise.all(paths.map(path=>call("/file",{path})))).flat();}
  const potions={},recipes={},allPotions={};
  for(const key of ["standard-new","standard-old","special","mana"]){
    allPotions[key]=await loadMany(catalog.potions[key]||[]);
    recipes[key]=await loadMany(catalog.recipes[key]||[]);
  }
  const recipePotionIds=new Set(Object.values(recipes).flat().map(r=>r.potionId));
  for(const key of Object.keys(allPotions)) potions[key]=allPotions[key].filter(p=>!p.draft||recipePotionIds.has(p.id));
  state.potions=potions;state.recipes=recipes;state.catalogPotions=Object.values(allPotions).flat();
  state.wanted=Object.values(allPotions).flat().filter(p=>p.imageUrl&&!recipePotionIds.has(p.id));
  updateRecipeFilterControls();
  renderRecipeBrowser();
  renderWanted();
  document.dispatchEvent(new CustomEvent("hpwf:private-data-ready"));
}

async function load(){
  try{
    const [i,a,m]=await Promise.all([fetch("data/ingredients.json?v=20261006-groups1"),fetch("data/actions.json?v=20260918-1"),fetch("data/mechanics.json?v=20261129-exclude-l2-hour1")]);
    if(![i,a,m].every(r=>r.ok)) throw new Error("load");
    state.ingredients=await i.json(); state.actions=await a.json(); state.mechanics=await m.json();
    Object.assign(calculatorEffectDivisors,state.mechanics.value.effectDivisors);
    renderIngredients();renderActions();renderMechanics();initValueCalculator();initTestBrew();
    if(Object.values(state.potions).some(list=>list.length)){updateRecipeFilterControls();renderRecipeBrowser();}
    document.dispatchEvent(new CustomEvent("hpwf:data-ready"));
  }catch(e){$("dataStatus").title="Не удалось загрузить справочник";}
}
$("dataStatus").addEventListener("click",()=>showHome());
function updateCheckSelect(input){
  const root=input.closest(".check-select"),all=root.querySelector("[data-filter-all]"),specific=[...root.querySelectorAll(".ingredient-filter:not([data-filter-all])")];
  if(input===all&&all.checked) specific.forEach(x=>x.checked=false);
  if(input!==all&&input.checked) all.checked=false;
  const chosen=specific.filter(x=>x.checked);
  if(!chosen.length) all.checked=true;
  root.querySelector("[data-filter-summary]").textContent=all.checked?"все":chosen.length===1?chosen[0].parentElement.textContent.trim():"выбрано: "+chosen.length;
}
function updateSeasonFilterAvailability(){
  const root=document.querySelector('[data-filter-group="ingredient-season"]'),rarityAll=document.querySelector('input[name="ingredient-rarity"][data-filter-all]'),seasonal=document.querySelector('input[name="ingredient-rarity"][value="seasonal"]');
  const enabled=!rarityAll.checked&&seasonal.checked;
  root.classList.toggle("is-disabled",!enabled);
  root.setAttribute("aria-disabled",String(!enabled));
  root.querySelectorAll("input").forEach(input=>input.disabled=!enabled);
  if(!enabled){
    root.open=false;
    root.querySelectorAll("input").forEach(input=>input.checked=input.hasAttribute("data-filter-all"));
    root.querySelector("[data-filter-summary]").textContent="все";
  }
}
document.querySelectorAll(".ingredient-filter").forEach(input=>input.addEventListener("change",()=>{updateCheckSelect(input);if(input.name==="ingredient-rarity")updateSeasonFilterAvailability();renderIngredients();}));
document.querySelectorAll(".check-select").forEach(select=>select.addEventListener("toggle",()=>{if(select.open)document.querySelectorAll(".check-select[open]").forEach(other=>{if(other!==select)other.open=false;});}));
document.querySelector('[data-filter-group="ingredient-season"] summary').addEventListener("click",e=>{if(e.currentTarget.parentElement.classList.contains("is-disabled"))e.preventDefault();});
document.addEventListener("click",e=>{if(!e.target.closest(".check-select"))document.querySelectorAll(".check-select[open]").forEach(select=>select.open=false);});
$("moonInfoToggle").addEventListener("click",()=>{const panel=$("moonStatus"),show=panel.hidden;panel.hidden=!show;$("moonInfoToggle").setAttribute("aria-expanded",String(show));if(show)renderMoonStatus();});
window.setInterval(()=>{if(!$("moonStatus").hidden)renderMoonStatus();},60000);
if($("recipeSearch"))$("recipeSearch").placeholder="Номер, название зелья или ник автора";
$("recipeSearch")?.addEventListener("input",()=>{recipeFilterState.author="";updateRecipeFilterControls();renderRecipeBrowser();});
document.addEventListener("click",event=>{
  const author=event.target.closest("[data-potion-author]");
  if(author){event.preventDefault();searchPotionsByAuthor(author.dataset.potionAuthor);}
  else if(event.target.closest("[data-clear-author-search]")){event.preventDefault();clearPotionAuthorSearch();}
});
document.querySelectorAll('input[name="recipe-era"]').forEach(input=>input.addEventListener("change",()=>{recipeFilterState.rangeKey="";updateRecipeFilterControls();renderRecipeBrowser();}));
for(const group of ["recipe-rarity","recipe-moon"]){
  document.querySelectorAll('input[name="'+group+'"]').forEach(input=>input.addEventListener("change",()=>{
    const checked=document.querySelectorAll('input[name="'+group+'"]:checked');
    if(!checked.length)input.checked=true;
    if(group==="recipe-moon")updateRecipeMoonSummary();
    recipeFilterState.rangeKey="";updateRecipeFilterControls();renderRecipeBrowser();
  }));
}
for(const id of ["recipeDurationFilter","recipeEffectFilter"])$(id)?.addEventListener("change",()=>{recipeFilterState.rangeKey="";updateRecipeFilterControls();renderRecipeBrowser();});
for(const id of ["recipeRangeMin","recipeRangeMax"])$(id)?.addEventListener("input",e=>{syncRecipeRange(e.currentTarget);renderRecipeBrowser();});
document.querySelectorAll(".recipe-view-btn").forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".recipe-view-btn").forEach(x=>x.classList.remove("active"));
  btn.classList.add("active");
  recipeView=btn.dataset.recipeView;
  recipeFilterState.rangeKey="";
  updateRecipeFilterControls();
  renderRecipeBrowser();
}));
initRussianFormValidation();
initTabs();
if(accessMode==="guest")showHome("guest");
load();


