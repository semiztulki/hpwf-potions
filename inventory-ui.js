'use strict';
const inventoryState={parsed:null,candidates:[],revision:0,timer:null};
function inventoryIngredients(){return HpwfInventoryPlanner.withSeasonalExtras(state.ingredients);}
function inventoryEditorAccess(){return accessMode==='authenticated'&&!!adminState.password&&!!adminState.writePassword;}
function inventoryAuthChanged(){
  const allowed=inventoryEditorAccess();
  document.querySelectorAll('[data-editor-only]').forEach(node=>node.hidden=!allowed);
  if(!allowed){
    clearTimeout(inventoryState.timer);inventoryState.revision++;inventoryState.parsed=null;inventoryState.candidates=[];
    for(const id of ['inventorySummary','inventoryIssues','inventoryCards','inventoryStatus'])$(id).textContent='';
    $('inventoryInput').value='';
    if($('inventory').classList.contains('active')){$('inventory').classList.remove('active');openFunctionalTab('potions');}
  }
}
function inventoryParse(){
  if(!inventoryEditorAccess())return null;
  const ingredients=inventoryIngredients();
  const parsed=HpwfInventoryPlanner.parse($('inventoryInput').value,ingredients);
  inventoryState.parsed=parsed;
  const rows=HpwfInventoryPlanner.summary(parsed.stock,ingredients);
  $('inventorySummary').innerHTML='<div class="table-wrap"><table><caption>Запасы по уровню и редкости, шт.</caption><thead><tr><th scope="col">Уровень</th><th scope="col">Обычные</th><th scope="col">Сезонные</th><th scope="col">Особо редкие</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+r.level+'</th><td>'+fmt(r.common)+'</td><td>'+fmt(r.seasonal)+'</td><td>'+fmt(r.very_rare)+'</td></tr>').join('')+'</tbody></table></div><details class="inventory-details"><summary>Распознанные ингредиенты</summary><ul>'+ingredients.filter(i=>(parsed.stock[i.id]||0)>0).map(i=>'<li>'+esc(i.name)+' — '+fmt(parsed.stock[i.id])+'</li>').join('')+'</ul></details>';
  $('inventoryIssues').innerHTML=parsed.issues.length?'<p>Не учтены в расчёте:</p><ul>'+parsed.issues.map(i=>'<li>'+esc(i.raw)+(i.quantity!=null?' — '+fmt(i.quantity)+' шт.':'')+(i.unknown?' (нет в справочнике)':' (проверь формат)')+'</li>').join('')+'</ul>':'';
  if(parsed.duplicates.length)$('inventoryIssues').innerHTML+='<p>Повторные строки суммированы: '+parsed.duplicates.map(esc).join(', ')+'.</p>';
  return parsed;
}
function inventoryRender(){
  if(!inventoryEditorAccess())return;
  const percent=p=>p<.0001?'менее 0,01%':new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:2}).format(p);
  $('inventoryCards').innerHTML=inventoryState.candidates.map((c,index)=>'<article class="panel inventory-card"><h3>'+c.level+' уровень · шанс нового результата ≈'+percent(c.probability)+'</h3><div class="planner-groups">'+c.groups.map((g,j)=>c.counts[j]?plannerGroupTile(g,c.counts[j]):'').join('')+(c.moon?plannerMoonTile():'')+'</div><p class="meta">Ценность: '+fmt(Math.round(c.minimum))+'–'+fmt(Math.round(c.maximum))+'</p><div class="recipe-sequence">'+recipeItems({sequence:c.sequence},inventoryIngredients())+'</div><button type="button" class="admin-secondary-btn" data-inventory-copy="'+index+'">Скопировать рецепт</button><p class="meta">Запасов хватит на одну такую варку.</p><details><summary>Возможные новые результаты</summary>'+c.outcomes.map(o=>'<p><strong>'+esc(calculatorDurationLabels[o.duration])+' · '+esc(effectLabels[o.type])+'</strong>: '+o.gaps.map(([a,b])=>a===b?a:a+'–'+b).join(', ')+(o.type==='efficiency'?'%':'')+'</p>').join('')+'</details></article>').join('')||'<div class="panel empty-state">Из этих запасов с выбранными фильтрами подходящих составов не найдено.</div>';
}
function inventoryCalculate(){
  if(!inventoryEditorAccess())return;
  const parsed=inventoryParse(),revision=++inventoryState.revision;
  inventoryState.candidates=[];$('inventoryCards').innerHTML='';
  if(!parsed||!Object.values(parsed.stock).some(n=>n>0)){$('inventoryStatus').textContent='Вставь запасы с названиями и количеством ингредиентов.';return;}
  $('inventoryStatus').textContent='Подбираю составы из кладовой…';
  const filters={level:$('inventoryLevel').value,rarity:$('inventoryRarity').value,moon:$('inventoryMoon').value};
  window.setTimeout(()=>{
    if(revision!==inventoryState.revision||!inventoryEditorAccess())return;
    try{
      const potions=[...(state.catalogPotions||[]),...Object.values(state.potions).flat(),...(state.wanted||[])];
      inventoryState.candidates=HpwfInventoryPlanner.solve(HpwfEffectPlanner,HpwfWantedPlanner,inventoryIngredients(),state.actions,state.mechanics,potions,Object.values(state.recipes).flat(),parsed.stock,filters);
      if(revision!==inventoryState.revision||!inventoryEditorAccess())return;
      inventoryRender();$('inventoryStatus').textContent='Подобрано составов: '+inventoryState.candidates.length+'. Это альтернативы: запасов должно хватать на каждый состав отдельно.';
    }catch(error){$('inventoryStatus').textContent='Не удалось выполнить расчёт. Проверь запасы и повтори попытку.';}
  },0);
}
$('inventoryForm').addEventListener('submit',event=>{event.preventDefault();inventoryCalculate();});
$('inventoryInput').addEventListener('input',()=>{
  clearTimeout(inventoryState.timer);inventoryState.revision++;inventoryState.candidates=[];$('inventoryCards').innerHTML='';$('inventoryStatus').textContent='';
  inventoryState.timer=setTimeout(inventoryParse,180);
});
for(const id of ['inventoryLevel','inventoryRarity','inventoryMoon'])$(id).addEventListener('change',()=>{if(inventoryState.parsed)inventoryCalculate();});
$('inventoryClear').addEventListener('click',()=>{
  clearTimeout(inventoryState.timer);inventoryState.revision++;inventoryState.parsed=null;inventoryState.candidates=[];$('inventoryInput').value='';
  for(const id of ['inventorySummary','inventoryIssues','inventoryCards','inventoryStatus'])$(id).textContent='';
});
$('inventoryCards').addEventListener('click',async event=>{
  const button=event.target.closest('[data-inventory-copy]');if(!button||!inventoryEditorAccess())return;
  const c=inventoryState.candidates[Number(button.dataset.inventoryCopy)];if(!c)return;
  const refs=new Map([...inventoryIngredients(),...state.actions].map(i=>[i.id,i.name]));
  try{await navigator.clipboard.writeText(c.sequence.map(x=>refs.get(x.ref)).join(' + '));if(inventoryEditorAccess())$('inventoryStatus').textContent='Рецепт скопирован.';}
  catch(error){if(inventoryEditorAccess())$('inventoryStatus').textContent='Не удалось скопировать автоматически. Можно выделить текст рецепта на карточке.';}
});
document.addEventListener('hpwf:access-changed',()=>{
  inventoryAuthChanged();
  if(inventoryEditorAccess()&&!$('functionalScreen').hidden&&$('inventory').classList.contains('active')&&inventoryState.parsed)inventoryCalculate();
});
document.addEventListener('hpwf:private-data-ready',()=>{if(inventoryEditorAccess()&&inventoryState.parsed)inventoryCalculate();});
inventoryAuthChanged();
