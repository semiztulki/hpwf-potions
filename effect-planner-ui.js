"use strict";
const effectPlannerState={result:null,query:null,limit:12,revision:0};
function plannerDurations(){
  const level=Number($("plannerLevel").value),previous=$("plannerDuration").value;
  const options=Object.keys(state.mechanics?.value?.effectDivisors?.[level]||{});
  $("plannerDuration").innerHTML=options.map(d=>'<option value="'+d+'">'+esc(calculatorDurationLabels[d]||d)+'</option>').join("");
  if(options.includes(previous))$("plannerDuration").value=previous;
}
function plannerGroupTile(group,count){
  const kind={common:"Обычный",seasonal:"Сезонный",very_rare:"Особо редкий"}[group.rarity];
  const label=kind+" ингредиент "+group.level+" уровня";
  const first=group.ingredients[0].imageUrl||"",gif="assets/groups/"+group.key+".gif";
  return '<div class="planner-group" tabindex="0" role="group" aria-label="'+esc(label)+', '+count+' шт."><div class="planner-group-picture"><picture><source media="(prefers-reduced-motion: reduce)" srcset="'+esc(first)+'"><img src="'+gif+'" width="56" height="56" alt="'+esc(label)+'" loading="lazy"></picture><strong>×'+count+'</strong></div><span class="planner-group-label">'+esc(kind)+' · '+group.level+' ур.</span><div class="planner-tip" role="tooltip"><strong>'+esc('можно выбрать любой '+{common:'обычный',seasonal:'сезонный',very_rare:'особо редкий'}[group.rarity]+' ингредиент '+group.level+' уровня:')+'</strong><p>'+group.ingredients.map(i=>esc(i.name)).join(", ")+'</p></div></div>';
}
function plannerChanceText(probability){
  if(probability>0&&probability<0.0001)return 'менее 0,01%';
  return '≈'+new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:2}).format(probability);
}
function plannerRender(){
  const result=effectPlannerState.result,q=effectPlannerState.query;if(!result)return;
  const candidates=$("plannerNoMoon").checked?result.candidates.filter(c=>!c.moon):result.candidates;
  const sorted=HpwfEffectPlanner.rank(candidates,$("plannerSort").value,{seasonal:$("plannerSeasonal").checked,veryRare:$("plannerRare").checked});
  $("plannerCount").textContent=fmt(sorted.length);
  $("plannerCompositions").innerHTML=sorted.slice(0,effectPlannerState.limit).map(c=>'<article class="panel planner-option"><div class="planner-option-head"><h3>'+c.count+' '+plural(c.count,"ингредиент","ингредиента","ингредиентов")+'</h3><span class="meta">'+(c.rareN?'Особо редких: '+c.rareN:'Без особо редких')+'</span></div>'+(Number.isFinite(c.probability)?'<p class="planner-chance">Шанс получить заданное зелье: <strong>'+esc(plannerChanceText(c.probability))+'</strong></p>':'')+'<div class="planner-groups">'+result.groups.map((g,i)=>c.counts[i]?plannerGroupTile(g,c.counts[i]):"").join("")+(c.moon?plannerMoonTile():'')+'</div>'+'<p class="planner-value">Ценность: '+fmt(Math.round(c.base))+' <span class="meta">('+fmt(Math.round(c.minimum))+'–'+fmt(Math.round(c.maximum))+')</span></p><p class="potion-effect">Значение эффекта: '+c.from+'–'+c.to+'</p></article>').join("");
  if(!sorted.length)$("plannerCompositions").innerHTML='<div class="panel empty-state">Подходящих составов нет. Попробуй изменить фильтры или параметры зелья.</div>';
  $("plannerMore").hidden=effectPlannerState.limit>=sorted.length;
}
function plannerExisting(q){
  $("plannerFound").hidden=true;$("plannerFoundCards").innerHTML="";
  if(accessMode!=="authenticated")return;
  const all=[...Object.values(state.potions).flat(),...(state.wanted||[])];
  const seen=new Set(),potions=all.filter(p=>{
    if(seen.has(p.id))return false;seen.add(p.id);
    return p.category==="standard_new"&&Number(p.level)===q.level&&p.duration===q.duration&&p.effects?.length===1&&p.effects[0].type===q.type&&Number(p.effects[0].value)===q.value;
  });
  const matches=potions.map(p=>({p,recipes:Object.values(state.recipes).flat().filter(r=>r.potionId===p.id&&r.sequence?.length)}))
    .sort((a,b)=>Number(b.recipes.length>0)-Number(a.recipes.length>0));
  $("plannerFound").hidden=!matches.length;
  $("plannerFoundCards").innerHTML=matches.map(({p,recipes})=>{
    return '<article class="panel"><h3>'+esc(potionTitle(p))+'</h3><p class="potion-effect">'+esc(potionEffectSummary(p))+'</p>'+(recipes.length?'<div class="potion-recipes"><p class="recipe-label">'+(recipes.length===1?'Рецепт':'Рецепты')+'</p>'+recipes.map((r,i)=>'<div class="recipe-line"><div class="recipe-sequence"><span class="recipe-number">'+(i+1)+'.</span> '+recipeItems(r)+'</div></div>').join("")+'</div>':'<p class="meta planner-missing-recipe">Рецепт ещё не добавлен в базу.</p>')+'</article>';
  }).join("");
}
function plannerReset(){
  effectPlannerState.revision++;effectPlannerState.result=null;
  $("plannerOutput").hidden=true;$("plannerFound").hidden=true;$("plannerFoundCards").innerHTML="";$("plannerError").textContent="";$("plannerSubmit").disabled=false;
}
function initEffectPlanner(){
  $("plannerLevel").addEventListener("change",()=>{plannerDurations();plannerReset();});
  for(const id of ["plannerDuration","plannerType","plannerValue"])$(id).addEventListener("input",plannerReset);
  for(const id of ["plannerSort","plannerSeasonal","plannerRare","plannerNoMoon"])$(id).addEventListener("change",()=>{effectPlannerState.limit=12;plannerRender();});
  $("plannerMore").addEventListener("click",()=>{effectPlannerState.limit+=12;plannerRender();});
  $("plannerForm").addEventListener("submit",event=>{
    event.preventDefault();plannerReset();
    const q={level:Number($("plannerLevel").value),duration:$("plannerDuration").value,type:$("plannerType").value,value:Number($("plannerValue").value)};
    try{HpwfEffectPlanner.target(q,state.mechanics);}catch(e){$("plannerError").textContent=e.message;return;}
    const revision=effectPlannerState.revision;$("plannerSubmit").disabled=true;$("plannerError").textContent="Подбираю сочетания…";
    window.setTimeout(()=>{
      if(revision!==effectPlannerState.revision)return;
      try{
        effectPlannerState.result=HpwfEffectPlanner.solve(q,state.ingredients,state.mechanics);effectPlannerState.query=q;effectPlannerState.limit=12;
        const r=effectPlannerState.result;
        $("plannerTarget").textContent="Нужная ценность: больше "+fmt(r.low)+" и не выше "+fmt(r.high);
        plannerExisting(q);plannerRender();$("plannerOutput").hidden=false;$("plannerError").textContent="";
      }catch(e){$("plannerError").textContent=e.message;}
      $("plannerSubmit").disabled=false;
    },0);
  });
  document.addEventListener("hpwf:data-ready",plannerDurations);
  document.addEventListener("hpwf:private-data-ready",plannerReset);
  document.addEventListener("hpwf:access-changed",()=>{
    if(accessMode!=="authenticated"){$("plannerFound").hidden=true;$("plannerFoundCards").innerHTML="";}
    else if(effectPlannerState.result&&effectPlannerState.query)plannerExisting(effectPlannerState.query);
  });
  if(state.mechanics)plannerDurations();
}
initEffectPlanner();

function plannerMoonTile(){return '<div class="planner-group" tabindex="0" role="group" aria-label="Свет полной луны"><div class="planner-group-picture"><img src="assets/catalog/full-moon.png" width="56" height="56" alt="Свет полной луны"><strong>×1</strong></div><span class="planner-group-label">Свет полной луны</span><div class="planner-tip" role="tooltip">рандомный бонус к ценности 0-450</div></div>';}
