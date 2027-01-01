const adminState={sequence:[],ready:false,password:"",writePassword:"",confirmedPotionId:null,selectedPotionId:null};
const a$=id=>document.getElementById(id);
const adminApi="https://hpwf-potions-editor-api-siidraen-3125.vercel.app/api";

function adminStateKey(category){
  return category==="standard_new"?"standard-new":category==="standard_old"?"standard-old":category;
}
function adminPaths(category,level){
  if(category==="standard_new") return {potions:"data/potions/standard-new-l"+level+".json",recipes:"data/recipes/standard-new-l"+level+".json"};
  if(category==="standard_old") return {potions:"data/potions/standard-old-l"+level+".json",recipes:"data/recipes/standard-old-l"+level+".json"};
  if(category==="special") return {potions:"data/potions/special.json",recipes:"data/recipes/special.json"};
  throw new Error("Неизвестный раздел базы.");
}
function adminCategoryLabel(category){
  return {standard_new:"Нового образца",standard_old:"Старого образца",special:"Именное или особое"}[category]||category;
}
function adminRarityLabel(rarity){
  return {common:"обычный",seasonal:"сезонный",very_rare:"особо редкий"}[rarity]||rarity;
}
function adminNumber(id){
  const v=a$(id).value.trim();
  return v===""?null:Number(v);
}
function adminEffectsDraft(){
  if(a$("adminCategory").value==="special"&&a$("adminUniqueEffectToggle").checked){
    const value=a$("adminUniqueEffect").value.trim();
    return value?[{type:"custom",value,unit:"text"}]:[];
  }
  const fields=[
    ["adminConcentration","concentration","points"],
    ["adminResistance","resistance","points"],
    ["adminEfficiency","efficiency","percent"]
  ];
  return fields.flatMap(([id,type,unit])=>{
    const v=a$(id).value.trim();
    return v===""?[]:[{type,value:Number(v),unit}];
  });
}
function adminDraft(){
  const category=a$("adminCategory").value;
  const level=adminNumber("adminLevel");
  const duration=a$("adminDuration").value||null;
  const value=adminNumber("adminObservedValue");
  const hasCustomEffect=category==="special"&&a$("adminUniqueEffectToggle").checked;
  const toxicity=hasCustomEffect
    ?adminNumber("adminUniqueToxicity")
    :(level&&duration)?state.mechanics?.toxicity?.byLevel?.[String(level)]?.[duration]??null:null;
  return {
    category,
    level,
    number:category==="special"?null:adminNumber("adminNumber"),
    name:category==="special"?(a$("adminName").value.trim()||null):null,
    duration,
    toxicity,
    value,
    valueStatus:value==null?"unknown":"observed",
    effects:adminEffectsDraft(),
    description:a$("adminDescription").value.trim()||null,
    author:a$("adminAuthor").value.trim()||null
  };
}
function adminPopulateBuilder(){
  adminRenderPalette();
}
function adminChoice(item,type){
  const isIngredient=type==="ingredient",isMoon=type==="moon";
  const name=item.name||(isMoon?"Свет полной луны":"Элемент"),image=item.imageUrl;
  const detail=isIngredient?adminRarityLabel(item.rarity)+", "+item.level+" уровень":isMoon?"дополнительный ингредиент":item.level+" уровень";
  const ingredientCount=adminState.sequence.filter(x=>x.type==="ingredient").length;
  const disabled=(isIngredient&&ingredientCount>=11)||(isMoon&&adminState.sequence.some(x=>x.type==="moon"));
  return '<button type="button" class="test-brew-choice" data-admin-type="'+type+'" data-admin-ref="'+esc(item.id)+'" aria-label="Добавить: '+esc(name)+', '+esc(detail)+'" title="'+esc(name)+' · '+esc(detail)+'"'+(disabled?' disabled':'')+'>'
    +(image?'<img src="'+esc(image)+'" alt="">':'<span class="test-brew-choice-placeholder">✦</span>')+'</button>';
}
function adminRenderPalette(){
  const rarityOrder={common:0,seasonal:1,very_rare:2};
  a$("adminIngredientRows").innerHTML=[1,2,3].map(level=>{
    const items=state.ingredients.filter(x=>Number(x.level)===level).sort((a,b)=>rarityOrder[a.rarity]-rarityOrder[b.rarity]||a.name.localeCompare(b.name,"ru"));
    return '<section class="test-brew-level"><h3>'+level+' уровень</h3><div class="test-brew-choice-row">'+items.map(item=>adminChoice(item,"ingredient")).join("")+'</div></section>';
  }).join("");
  const actions=state.actions.filter(x=>x.kind==="action").sort((a,b)=>a.level-b.level||a.name.localeCompare(b.name,"ru"));
  const moon=state.actions.find(x=>x.kind==="moon")||{id:"full-moon",name:"Свет полной луны",imageUrl:"assets/catalog/full-moon.png"};
  a$("adminActionRow").innerHTML=actions.map(item=>adminChoice(item,"action")).join("")+adminChoice(moon,"moon");
}
function adminEffectMap(effects){
  return Object.fromEntries((effects||[]).map(e=>[e.type,e]));
}
function adminSameEffectValues(a,b){
  const am=adminEffectMap(a),bm=adminEffectMap(b);
  const keys=new Set([...Object.keys(am),...Object.keys(bm)]);
  for(const k of keys){
    if(!am[k]||!bm[k]) return false;
    if(k==="custom"){
      if(norm(am[k].value)!==norm(bm[k].value)) return false;
    }else if(Number(am[k].value)!==Number(bm[k].value)) return false;
    if((am[k].unit||"")!==(bm[k].unit||"")) return false;
  }
  return true;
}
function adminMatchesEffectType(d,p){
  if(d.category!=="standard_new"||!d.effects?.length||!p.effects?.length) return true;
  const types=effects=>[...new Set(effects.map(e=>e.type))].sort().join(",");
  return types(d.effects)===types(p.effects);
}
function adminIdentityCandidates(d,potions){
  if(d.category==="standard_new"||d.category==="standard_old"){
    if(!d.level||d.number==null) return [];
    return potions.filter(p=>p.category===d.category&&Number(p.level)===Number(d.level)&&Number(p.number)===Number(d.number)&&adminMatchesEffectType(d,p));
  }
  if(d.category==="special"){
    if(!d.name) return [];
    return potions.filter(p=>p.category===d.category&&norm(p.name)===norm(d.name));
  }
  return [];
}
function adminPotionConflicts(d,p){
  const conflicts=[];
  if(d.duration&&p.duration&&d.duration!==p.duration) conflicts.push("длительность");
  if(d.level!=null&&p.level!=null&&Number(d.level)!==Number(p.level)) conflicts.push("уровень");
  if(d.effects.length&&p.effects?.length&&!adminSameEffectValues(d.effects,p.effects)) conflicts.push("эффекты");
  if(d.value!=null&&p.value!=null&&Number(d.value)!==Number(p.value)) conflicts.push("наблюдаемая ценность");
  return conflicts;
}
function adminFindPotion(d,potions){
  const candidates=adminIdentityCandidates(d,potions);
  if(!candidates.length) return {status:"new",potion:null,candidates:[]};
  if(candidates.length===1){
    const conflicts=adminPotionConflicts(d,candidates[0]);
    return conflicts.length?{status:"conflict",potion:candidates[0],candidates,conflicts}:{status:"existing",potion:candidates[0],candidates};
  }
  const compatible=candidates.filter(p=>adminPotionConflicts(d,p).length===0);
  if(compatible.length===1) return {status:"existing",potion:compatible[0],candidates};
  if(compatible.length>1) return {status:"ambiguous",potion:null,candidates:compatible};
  return {status:"conflict",potion:null,candidates,conflicts:["в базе есть несколько записей с тем же идентификатором, но их параметры не совпадают с введёнными"]};
}
function adminLocalMatch(){
  const d=adminDraft();
  const key=adminStateKey(d.category);
  const potions=adminPotionsForKey(key);
  if(adminState.selectedPotionId){
    const selected=potions.find(p=>p.id===adminState.selectedPotionId);
    if(selected){
      const conflicts=adminPotionConflicts(d,selected);
      return conflicts.length?{status:"conflict",potion:selected,candidates:[selected],conflicts}:{status:"existing",potion:selected,candidates:[selected]};
    }
  }
  return adminFindPotion(d,potions);
}
function adminPotionsForKey(key){
  const potions=[...(state.potions?.[key]||[]),...(state.wanted||[]).filter(p=>adminStateKey(p.category)===key)];
  return [...new Map(potions.map(p=>[p.id,p])).values()];
}
function adminSetField(id,value,overwrite=false){
  const input=a$(id);
  if(overwrite) input.value=value==null?"":String(value);
  else if((input.value===""||input.value==null)&&value!==null&&value!==undefined) input.value=String(value);
}
function adminPopulatePotion(p,overwrite=false){
  const effects=adminEffectMap(p.effects);
  adminSetField("adminLevel",p.level,overwrite);
  syncPotionDurationOptions(a$("adminDuration"),a$("adminLevel").value);
  adminSetField("adminNumber",p.number,overwrite);
  adminSetField("adminName",p.name,overwrite);
  adminSetField("adminDuration",p.duration,overwrite);
  adminSetField("adminObservedValue",p.value,overwrite);
  adminSetField("adminConcentration",effects.concentration?.value,overwrite);
  adminSetField("adminResistance",effects.resistance?.value,overwrite);
  adminSetField("adminEfficiency",effects.efficiency?.value,overwrite);
  const custom=effects.custom?.value;
  if(overwrite||custom){
    a$("adminUniqueEffectToggle").checked=Boolean(custom);
    adminSetField("adminUniqueEffect",custom,overwrite);
  }
  adminSetField("adminUniqueToxicity",p.toxicity,overwrite);
  adminSyncEffectMode();
  adminSetField("adminDescription",p.description,overwrite);
  adminSetField("adminAuthor",p.author,overwrite);
}
function adminConfirmExistingPotion(){
  const match=adminLocalMatch();
  if(match.status!=="existing") return;
  adminState.selectedPotionId=match.potion.id;
  adminState.confirmedPotionId=match.potion.id;
  adminPopulatePotion(match.potion);
  adminRenderValidation();
}
function adminSuggestionPotions(){
  const d=adminDraft(),potions=adminPotionsForKey(adminStateKey(d.category));
  if(d.category==="special"){
    const q=norm(d.name);
    if(q.length<2) return [];
    return potions.filter(p=>norm(p.name).includes(q)).sort(comparePotions).slice(0,8);
  }
  const numberText=a$("adminNumber").value.trim();
  if(!numberText) return [];
  return potions.filter(p=>(!d.level||Number(p.level)===Number(d.level))&&String(p.number??"").includes(numberText)&&adminMatchesEffectType(d,p)).sort((a,b)=>Number(a.number)-Number(b.number)||comparePotions(a,b)).slice(0,8);
}
function adminRenderSuggestions(){
  const box=a$("adminPotionSuggestions");
  if(adminState.selectedPotionId){box.innerHTML="";return;}
  const rows=adminSuggestionPotions();
  box.innerHTML=rows.length?'<p class="admin-mini-title">Подходящие зелья</p><div class="admin-suggestion-list">'+rows.map(p=>{
    const duration=p.duration?state.mechanics?.toxicity?.durationLabels?.[p.duration]:"длительность не указана";
    return '<button type="button" class="admin-suggestion" data-potion-suggestion="'+esc(p.id)+'"><span><strong>'+esc(potionTitle(p))+'</strong><small>'+esc(adminCategoryLabel(p.category)+(p.level?" · "+p.level+" уровень":"")+" · "+duration)+'</small></span><span>'+esc(potionEffectSummary(p)||"эффект не указан")+'</span></button>';
  }).join("")+'</div>':"";
}
function adminSelectPotion(id){
  const d=adminDraft(),p=adminPotionsForKey(adminStateKey(d.category)).find(x=>x.id===id);
  if(!p) return;
  adminState.selectedPotionId=p.id;
  adminState.confirmedPotionId=p.id;
  adminPopulatePotion(p,true);
  adminRenderValidation();
}
function adminOpenWantedPotion(id){
  const p=(state.wanted||[]).find(x=>x.id===id);
  if(!p||!adminState.writePassword) return;
  adminClearForm();
  a$("adminCategory").value=p.category==="standard_new"?"standard_new":p.category==="standard_old"?"standard_old":"special";
  adminSyncEffectMode();
  adminState.selectedPotionId=p.id;
  adminState.confirmedPotionId=p.id;
  adminPopulatePotion(p,true);
  adminRenderValidation();
  openFunctionalTab("add-recipe");
}
function adminClearForm(){
  a$("adminRecipeForm").reset();
  adminState.sequence=[];
  adminState.selectedPotionId=null;
  adminState.confirmedPotionId=null;
  adminStatus("");
  adminRenderSequence();
  adminSyncEffectMode();
  adminRenderValidation();
}
function adminRenderPotionMatch(){
  const box=a$("adminPotionMatch"),d=adminDraft();
  const enough=(["standard_new","standard_old"].includes(d.category)?d.level&&d.number!=null:!!d.name);
  if(!enough){
    box.innerHTML='<div class="admin-message warning">Заполни основные данные зелья — форма сама проверит, есть ли оно уже в базе.</div>';
    return;
  }
  const m=adminLocalMatch();
  if(m.status==="existing"){
    const p=m.potion;
    const meta=[adminCategoryLabel(p.category),p.level?p.level+" уровень":null,p.duration?state.mechanics?.toxicity?.durationLabels?.[p.duration]:null,p.toxicity==null?null:"токсикация "+p.toxicity].filter(Boolean).join(" · ");
    const confirmed=adminState.confirmedPotionId===p.id;
    box.innerHTML='<div class="admin-selected-card"><p class="eyebrow">Найдено в базе</p><h4>'+esc(potionTitle(p))+'</h4><div class="meta">'+esc(meta)+'</div>'+(potionEffectSummary(p)?'<div class="potion-effect">'+esc(potionEffectSummary(p))+'</div>':"")+(confirmed?'<p class="meta admin-match-note">Зелье подтверждено. Известные свойства подставлены; пустые поля можно дополнить.</p>':'<p class="meta admin-match-note">Хочешь добавить новый рецепт к этому зелью?</p><button type="button" class="admin-secondary-btn" data-confirm-existing>Да, добавить рецепт</button>')+'</div>';
  }else if(m.status==="new"){
    box.innerHTML='<div class="admin-message ok">Такого зелья в базе не найдено. При сохранении оно будет создано автоматически.</div>';
  }else if(m.status==="ambiguous"){
    box.innerHTML='<div class="admin-message error">Найдено несколько подходящих зелий. Уточни данные, чтобы выбрать одно из них.</div>';
  }else{
    box.innerHTML='<div class="admin-message error">Зелье с таким номером или названием уже есть, но расходятся следующие данные: '+esc((m.conflicts||[]).join(", "))+'. Проверь введённые значения.</div>';
  }
}
function adminItemLabel(item){
  if(item.type==="ingredient") return state.ingredients.find(x=>x.id===item.ref)?.name||item.ref;
  if(item.type==="action") return state.actions.find(x=>x.id===item.ref)?.name||item.ref;
  if(item.type==="moon") return "Свет полной луны";
  return item.ref||item.type;
}
function adminItemKind(item){
  if(item.type==="ingredient") return "ингредиент";
  if(item.type==="action") return "действие";
  if(item.type==="moon") return "Луна";
  return "элемент";
}
function adminRenderSequence(){
  const box=a$("adminSequence");
  const count=adminState.sequence.filter(x=>x.type==="ingredient").length;
  a$("adminIngredientCount").textContent=count+" / 11";
  if(adminState.ready) adminRenderPalette();
  if(!adminState.sequence.length){
    box.className="admin-sequence empty";
    box.textContent="Рецепт пока пуст.";
    adminRenderValidation();
    return;
  }
  box.className="admin-sequence";
  box.innerHTML=adminState.sequence.map((item,i)=>
    '<div class="admin-seq-item" data-index="'+i+'"><div class="admin-seq-index">'+(i+1)+'</div><div class="admin-seq-main"><span>'+esc(adminItemLabel(item))+'</span><span class="admin-seq-kind">'+esc(adminItemKind(item))+'</span></div><div class="admin-seq-controls"><button type="button" class="admin-seq-btn" data-seq-action="up" title="Выше">↑</button><button type="button" class="admin-seq-btn" data-seq-action="down" title="Ниже">↓</button><button type="button" class="admin-seq-btn" data-seq-action="remove" title="Удалить">×</button></div></div>'
  ).join("");
  adminRenderValidation();
}
function adminSequenceSignature(sequence){
  return JSON.stringify((sequence||[]).map(x=>({type:x.type,ref:x.ref})));
}
function adminValidatePotionDraft(d){
  const errors=[];
  if(["standard_new","standard_old"].includes(d.category)){
    if(!d.level) errors.push("Укажи уровень зелья.");
    if(d.number==null) errors.push("Укажи номер зелья.");
    if(!d.duration) errors.push("Укажи длительность.");
  }
  if(d.category==="standard_new"){
    const normal=d.effects.filter(x=>["concentration","resistance","efficiency"].includes(x.type));
    if(normal.length!==1||d.effects.some(x=>x.type==="mana")) errors.push("Для зелья нового образца укажи ровно один эффект: концентрацию, устойчивость или эффективность.");
  }
  if(d.category==="standard_old"&&!d.effects.length) errors.push("Для зелья старого образца укажи хотя бы один эффект.");
  if(d.category==="special"){
    if(!d.name) errors.push("Для именного или особого зелья укажи название.");
    if(!d.duration) errors.push("Укажи длительность именного или особого зелья.");
    if(a$("adminUniqueEffectToggle").checked&&!a$("adminUniqueEffect").value.trim()) errors.push("Опиши уникальный эффект.");
  }
  return errors;
}
function adminValidation(){
  const errors=[],warnings=[],info=[],seq=adminState.sequence,d=adminDraft();
  errors.push(...adminValidatePotionDraft(d));

  const match=adminLocalMatch();
  if(match.status==="existing"&&adminState.confirmedPotionId!==match.potion.id) errors.push("Подтверди, что хочешь добавить новый рецепт к найденному зелью.");
  if(match.status==="conflict") errors.push("Введённые данные не совпадают с записью в базе: "+(match.conflicts||[]).join(", ")+".");
  if(match.status==="ambiguous") errors.push("По введённым данным найдено несколько зелий. Уточни параметры.");

  const ingredientCount=seq.filter(x=>x.type==="ingredient").length;
  const moonCount=seq.filter(x=>x.type==="moon").length;
  if(!seq.length) errors.push("Добавь хотя бы один элемент рецепта.");
  if(ingredientCount>11) errors.push("В рецепте больше 11 ингредиентов.");
  if(moonCount>1) errors.push("Свет полной луны можно добавить только один раз.");

  let seenIng=0,eleventhIndex=-1;
  seq.forEach((x,i)=>{if(x.type==="ingredient"){seenIng++;if(seenIng===11)eleventhIndex=i;}});
  if(eleventhIndex>=0&&eleventhIndex<seq.length-1) errors.push("После 11-го ингредиента есть дополнительные элементы: варка уже должна завершиться.");
  for(let i=0;i<seq.length-1;i++) if(seq[i].type==="action"&&seq[i+1].type==="action") errors.push("Два обычных действия стоят подряд.");

  const im=Object.fromEntries(state.ingredients.map(x=>[x.id,x]));
  const am=Object.fromEntries(state.actions.map(x=>[x.id,x]));
  const maxIng=Math.max(0,...seq.filter(x=>x.type==="ingredient").map(x=>im[x.ref]?.level||0));
  const maxAction=Math.max(0,...seq.filter(x=>x.type==="action").map(x=>am[x.ref]?.level||0));
  const targetLevel=match.status==="existing"?(match.potion.level??d.level):d.level;
  if(targetLevel&&maxIng>targetLevel) errors.push("В рецепте есть ингредиент "+maxIng+" уровня, а зелье относится к "+targetLevel+" уровню.");

  if(match.status==="existing"&&seq.length){
    const sig=adminSequenceSignature(seq);
    const duplicate=Object.values(state.recipes).flat().some(r=>r.potionId===match.potion.id&&adminSequenceSignature(r.sequence)===sig);
    if(duplicate) errors.push("Такой рецепт у этого зелья уже есть в базе.");
  }

  const estimate=HpwfValueModel.sequence(seq,state.ingredients,state.mechanics);
  if(seq.length&&errors.length===0){
    info.push("Расчётная ценность: "+calculatedValueText(estimate)+".");
    if(targetLevel) info.push("Уровень зелья: "+targetLevel+".");
    info.push(match.status==="existing"?"Рецепт будет добавлен к существующему зелью.":"Будет создано новое зелье и добавлен его первый рецепт.");
  }
  return {errors,warnings,info};
}
function adminRenderValidation(){
  adminRenderSuggestions();
  adminRenderPotionMatch();
  const box=a$("adminValidation"),v=adminValidation();
  box.innerHTML=[
    ...v.errors.map(x=>'<div class="admin-message error">'+esc(x)+'</div>'),
    ...v.warnings.map(x=>'<div class="admin-message warning">'+esc(x)+'</div>'),
    ...(!v.errors.length?v.info.map(x=>'<div class="admin-message ok">'+esc(x)+'</div>'):[])
  ].join("");
  a$("adminSubmit").disabled=v.errors.length>0;
  return v;
}
function adminAdd(item){
  if(item.type==="ingredient"&&adminState.sequence.filter(x=>x.type==="ingredient").length>=11) return;
  if(item.type==="moon"&&adminState.sequence.some(x=>x.type==="moon")) return;
  adminState.sequence.push(item);
  adminRenderSequence();
}
function adminNextNumericId(arr,prefix,pad){
  let max=0;
  for(const x of arr){
    const id=String(x.id||"");
    if(!id.startsWith(prefix)) continue;
    const n=Number(id.slice(prefix.length));
    if(Number.isInteger(n)) max=Math.max(max,n);
  }
  return prefix+String(max+1).padStart(pad,"0");
}
function adminPotionId(d,current){
  if(d.category==="standard_new") return "pn-l"+d.level+"-"+d.effects[0].type+"-"+d.number;
  if(d.category==="standard_old") return "po-l"+d.level+"-"+d.number;
  if(d.category==="special") return adminNextNumericId(current,"ps-",3);
  throw new Error("Не удалось определить ID зелья.");
}
function adminRecipeId(category,level,current){
  if(category==="standard_new") return adminNextNumericId(current,"rn-l"+level+"-",4);
  if(category==="standard_old") return adminNextNumericId(current,"ro-l"+level+"-",4);
  if(category==="special") return adminNextNumericId(current,"rs-",4);
  throw new Error("Не удалось определить ID рецепта.");
}
async function adminApiCall(path,body){
  const r=await fetch(adminApi+path,{
    method:"POST",
    headers:{"Content-Type":"application/json","X-Editor-Password":adminState.password,"X-Add-Password":adminState.writePassword},
    body:JSON.stringify(body||{})
  });
  let data={}; try{data=await r.json();}catch(e){}
  if(!r.ok) throw new Error(data.error||("Ошибка сервера: "+r.status));
  return data;
}
let adminInventoryLinkPending=false;
function adminRequestedInventory(){
  if(typeof location==="undefined"||typeof URLSearchParams==="undefined")return false;
  const params=new URLSearchParams(location.hash.slice(1));
  return /^[a-f0-9]{64}$/.test(params.get("access")||"")&&params.get("tab")==="inventory";
}
function adminRouteInventoryLink(){
  if(!adminInventoryLinkPending||accessMode!=="authenticated"||!adminState.password)return;
  if(adminState.writePassword){
    adminInventoryLinkPending=false;
    openFunctionalTab("inventory");
  }else{
    openFunctionalTab("add-recipe");
    a$("editorLoginStatus").textContent="Введи пароль редактора, чтобы открыть инвентаризацию кладовой.";
  }
}
async function adminResumeInventoryLink(savedPassword){
  if(!adminInventoryLinkPending||accessMode!=="authenticated"||adminState.password!==savedPassword)return;
  if(adminState.writePassword){
    const savedWritePassword=adminState.writePassword;
    try{await adminApiCall("/add-auth",{});}
    catch(err){
      if(adminState.password!==savedPassword||adminState.writePassword!==savedWritePassword)return;
      adminState.writePassword="";
      sessionStorage.removeItem("hpwf-add-recipe-password");
      adminRenderAuth();
    }
  }
  if(adminState.password===savedPassword)adminRouteInventoryLink();
}
async function adminAuthenticate(password){
  if(!password) throw new Error("Введи пароль.");
  adminState.password=password;
  try{
    await loadPrivateData(password);
  }catch(err){
    adminState.password="";
    throw err;
  }
  sessionStorage.setItem("hpwf-editor-password",password);
  adminRenderAuth();
}
async function adminLogin(){
  const password=a$("editorPassword").value;
  if(!password) throw new Error("Введи пароль редактора.");
  adminState.writePassword=password;
  try{await adminApiCall("/add-auth",{});}catch(err){adminState.writePassword="";throw err;}
  sessionStorage.setItem("hpwf-add-recipe-password",password);
  adminRenderAuth();
  a$("editorPassword").value="";
  adminRouteInventoryLink();
}
async function databaseLogin(){
  const password=a$("databasePassword").value;
  await adminAuthenticate(password);
  a$("databasePassword").value="";
}
function adminLogout(){
  adminState.password="";
  adminState.writePassword="";
  state.potions={};state.recipes={};state.wanted=[];state.catalogPotions=[];
  sessionStorage.removeItem("hpwf-editor-password");
  sessionStorage.removeItem("hpwf-add-recipe-password");
  adminRenderAuth();
  showAccessScreen();
}
function adminEditorLogout(){
  adminState.writePassword="";
  sessionStorage.removeItem("hpwf-add-recipe-password");
  adminRenderAuth();
  openFunctionalTab("potions");
}
function adminRenderAuth(){
  const logged=!!adminState.password;
  const editorLogged=logged&&!!adminState.writePassword;
  a$("editorGate").hidden=editorLogged;
  a$("adminRecipeForm").hidden=!editorLogged;
  a$("editorLoginStatus").textContent="";
  const databaseGate=a$("databaseGate"),databaseContent=a$("databaseContent"),databaseStatus=a$("databaseLoginStatus");
  if(databaseGate) databaseGate.hidden=logged;
  if(databaseContent) databaseContent.hidden=!logged;
  const recipeCount=a$("recipeCount");
  if(recipeCount) recipeCount.hidden=!logged;
  const wantedNav=a$("wantedNavButton");
  if(wantedNav) wantedNav.hidden=!logged;
  if(typeof renderWanted==="function") renderWanted();
  if(!logged&&a$("wanted")?.classList.contains("active")) openFunctionalTab("potions");
  if(databaseStatus&&logged) databaseStatus.textContent="";
  if(typeof hpwfEditAuthChanged==="function") hpwfEditAuthChanged();
  if(typeof inventoryAuthChanged==="function") inventoryAuthChanged();
}
async function adminSubmitRecipe(){
  const validation=adminValidation();
  if(validation.errors.length) throw new Error("Исправь ошибки формы перед сохранением.");
  if(!adminState.password||!adminState.writePassword) throw new Error("Сначала войди с паролем редактора.");
  const d=adminDraft();
  const result=await adminApiCall("/add-recipe",{potion:d,sequence:adminState.sequence.map(x=>({...x}))});
  const key=adminStateKey(d.category);
  const localMatch=adminFindPotion(d,adminPotionsForKey(key));
  let potion=localMatch.potion;
  if(result.created){
    potion={id:result.potionId,number:d.number,name:d.name,category:d.category,level:d.level,duration:d.duration,toxicity:d.toxicity,value:d.value,valueStatus:d.valueStatus,effects:d.effects,description:d.description,author:d.author,notes:null,sources:[{file:"Добавлено через форму",line:null}],validation:{status:"ok",issues:[]}};
    state.potions[key].push(potion);
  }else if(result.updated&&potion){
    for(const field of ["name","duration","toxicity","value","description","author"]){
      if((potion[field]==null||potion[field]==="")&&d[field]!=null&&d[field]!=="") potion[field]=d[field];
    }
    if((!potion.effects||!potion.effects.length)&&d.effects.length) potion.effects=d.effects;
    if(potion.value!=null) potion.valueStatus=d.valueStatus;
  }
  if(potion){
    potion.draft=false;
    state.wanted=state.wanted.filter(x=>x.id!==potion.id);
    if(!state.potions[key].some(x=>x.id===potion.id)) state.potions[key].push(potion);
  }
  state.recipes[key].push({id:result.recipeId,potionId:result.potionId,sequence:adminState.sequence.map(x=>({...x})),source:{file:"Добавлено через форму",line:null},validation:{status:"ok",issues:[]}});
  renderRecipeBrowser();
  renderWanted();
  adminState.sequence=[];
  adminState.confirmedPotionId=null;
  adminState.selectedPotionId=null;
  adminRenderSequence();
  adminRenderPotionMatch();
  adminRenderAuth();
  return result;
}
function adminStatus(text,type=""){
  const el=a$("adminStatus");
  el.textContent=text;
  el.className="admin-status"+(type?" "+type:"");
}
function adminSyncEffectMode(){
  const isSpecial=a$("adminCategory").value==="special";
  const isCustom=isSpecial&&a$("adminUniqueEffectToggle").checked;
  a$("adminNumberField").hidden=isSpecial;
  a$("adminNameField").hidden=!isSpecial;
  a$("adminUniqueEffectToggleWrap").hidden=!isSpecial;
  a$("adminUniqueEffectFields").hidden=!isCustom;
  a$("adminStandardEffects").hidden=isCustom;
  for(const id of ["adminConcentration","adminResistance","adminEfficiency"]) a$(id).disabled=isCustom;
  if(!isSpecial){
    a$("adminUniqueEffectToggle").checked=false;
    a$("adminUniqueEffect").value="";
    a$("adminUniqueToxicity").value="";
  }
}
function initAdmin(){
  if(adminState.ready||!state.ingredients?.length) return;
  adminState.ready=true;
  adminInventoryLinkPending=adminRequestedInventory();
  adminPopulateBuilder();
  adminSyncEffectMode();

  ["adminCategory","adminLevel","adminNumber","adminName","adminDuration","adminObservedValue","adminConcentration","adminResistance","adminEfficiency","adminUniqueEffectToggle","adminUniqueEffect","adminUniqueToxicity","adminDescription","adminAuthor"]
    .forEach(id=>a$(id).addEventListener("input",()=>{
      if(id==="adminLevel")syncPotionDurationOptions(a$("adminDuration"),a$("adminLevel").value);
      if(id==="adminCategory"||id==="adminUniqueEffectToggle") adminSyncEffectMode();
      if(["adminCategory","adminLevel","adminNumber","adminName","adminConcentration","adminResistance","adminEfficiency"].includes(id)){
        adminState.selectedPotionId=null;
        adminState.confirmedPotionId=null;
      }
      adminRenderValidation();
    }));

  a$("adminPotionSuggestions").addEventListener("click",e=>{
    const btn=e.target.closest("[data-potion-suggestion]");
    if(btn) adminSelectPotion(btn.dataset.potionSuggestion);
  });

  a$("adminPotionMatch").addEventListener("click",e=>{
    if(e.target.closest("[data-confirm-existing]")) adminConfirmExistingPotion();
  });
  a$("adminClearForm").addEventListener("click",adminClearForm);

  a$("adminPalette").addEventListener("click",e=>{
    const btn=e.target.closest("[data-admin-type]");
    if(btn&&!btn.disabled) adminAdd({type:btn.dataset.adminType,ref:btn.dataset.adminRef});
  });

  a$("adminSequence").addEventListener("click",e=>{
    const btn=e.target.closest("[data-seq-action]");
    if(!btn) return;
    const row=btn.closest("[data-index]");
    const i=Number(row.dataset.index),action=btn.dataset.seqAction;
    if(action==="remove") adminState.sequence.splice(i,1);
    if(action==="up"&&i>0) [adminState.sequence[i-1],adminState.sequence[i]]=[adminState.sequence[i],adminState.sequence[i-1]];
    if(action==="down"&&i<adminState.sequence.length-1) [adminState.sequence[i+1],adminState.sequence[i]]=[adminState.sequence[i],adminState.sequence[i+1]];
    adminRenderSequence();
  });

  document.querySelectorAll("[data-password-toggle]").forEach(btn=>btn.addEventListener("click",()=>{
    const input=a$(btn.dataset.passwordToggle);
    const show=input.type==="password";
    input.type=show?"text":"password";
    btn.classList.toggle("active",show);
    btn.setAttribute("aria-label",show?"Скрыть пароль":"Показать пароль");
    btn.setAttribute("title",show?"Скрыть пароль":"Показать пароль");
  }));

  a$("entryLoginButton").addEventListener("click",async ()=>{
    const st=a$("entryLoginStatus"),password=a$("entryPassword").value;
    st.textContent="Проверяю пароль…";st.className="admin-status";
    try{await adminAuthenticate(password);st.textContent="";showHome("authenticated");adminRouteInventoryLink();}
    catch(err){adminState.password="";sessionStorage.removeItem("hpwf-editor-password");st.textContent=userErrorText(err);st.className="admin-status error";}
  });
  a$("entryPassword").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();a$("entryLoginButton").click();}});
  a$("guestLoginButton").addEventListener("click",()=>{
    adminState.password="";adminState.writePassword="";sessionStorage.removeItem("hpwf-editor-password");sessionStorage.removeItem("hpwf-add-recipe-password");showHome("guest");
  });
  ["homeAuthAction","functionalAuthAction","footerAuthAction"].forEach(id=>a$(id).addEventListener("click",()=>{
    if(accessMode==="authenticated") adminLogout(); else showAccessScreen();
  }));

  a$("editorLoginButton").addEventListener("click",async ()=>{
    const st=a$("editorLoginStatus"); st.textContent="Проверяю пароль…"; st.className="admin-status";
    try{await adminLogin();st.textContent="";}catch(err){adminState.writePassword="";sessionStorage.removeItem("hpwf-add-recipe-password");st.textContent=userErrorText(err);st.className="admin-status error";}
  });
  a$("editorPassword").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();a$("editorLoginButton").click();}});
  a$("editorLogoutButton").addEventListener("click",adminEditorLogout);
  a$("openAddRecipe").addEventListener("click",()=>openFunctionalTab("add-recipe"));

  a$("databaseLoginButton").addEventListener("click",async ()=>{
    const st=a$("databaseLoginStatus"); st.textContent="Проверяю пароль…"; st.className="admin-status";
    try{await databaseLogin();}catch(err){sessionStorage.removeItem("hpwf-editor-password");st.textContent=userErrorText(err);st.className="admin-status error";}
  });
  a$("databasePassword").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();a$("databaseLoginButton").click();}});
  a$("databaseLogoutButton").addEventListener("click",adminLogout);

  a$("adminRecipeForm").addEventListener("submit",async e=>{
    e.preventDefault();
    adminStatus("Записываю в GitHub…");
    a$("adminSubmit").disabled=true;
    try{
      const r=await adminSubmitRecipe();
      adminStatus(r.created?"Создано новое зелье и добавлен рецепт.":"Рецепт добавлен к существующему зелью.","success");
    }catch(err){
      adminStatus(userErrorText(err),"error");
    }finally{
      adminRenderValidation();
    }
  });

  adminRenderSequence();
  adminRenderPotionMatch();
  adminRenderAuth();
  const savedPassword=sessionStorage.getItem("hpwf-editor-password");
  const savedWritePassword=sessionStorage.getItem("hpwf-add-recipe-password");
  if(savedPassword){
    adminState.password=savedPassword;
    adminState.writePassword=savedWritePassword||"";
    adminRenderAuth();
    showHome("authenticated");
    loadPrivateData(savedPassword).then(()=>adminResumeInventoryLink(savedPassword)).catch(()=>{
      adminState.password="";
      adminState.writePassword="";
      sessionStorage.removeItem("hpwf-editor-password");
      sessionStorage.removeItem("hpwf-add-recipe-password");
      adminRenderAuth();
      showAccessScreen();
    });
  }
}
document.addEventListener("hpwf:data-ready",initAdmin);
if(typeof state!=="undefined"&&state.ingredients?.length) initAdmin();


