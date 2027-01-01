'use strict';
const inventoryState={parsed:null,candidates:[],revision:0,timer:null};
// Insert into the existing encrypted owner shell; keep the editor-only boundary unchanged.
if(!$('inventorySeasonalLimit')){
  $('inventoryRarity').closest('label').insertAdjacentHTML('afterend','<label class="field seasonal-limit"><span>Сезонных ингредиентов, не более: <output id="inventorySeasonalLimitValue" for="inventorySeasonalLimit">11</output></span><input id="inventorySeasonalLimit" type="range" min="0" max="11" step="1" value="11"></label>');
}
function inventorySeasonalLabel(){
  $('inventorySeasonalLimitValue').textContent=$('inventorySeasonalLimit').value;
}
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
  $('inventoryCards').innerHTML=inventoryState.candidates.map(c=>'<article class="panel inventory-card"><h3>'+c.level+' уровень · шанс нового результата ≈'+percent(c.probability)+'</h3><div class="planner-groups">'+c.groups.map((g,j)=>c.counts[j]?plannerGroupTile(g,c.counts[j]):'').join('')+(c.moon?plannerMoonTile():'')+'</div><p class="meta">Ценность: '+fmt(Math.round(c.minimum))+'–'+fmt(Math.round(c.maximum))+' · сезонных ингредиентов: '+c.seasonalN+'</p><details><summary>Возможные новые результаты</summary>'+c.outcomes.map(o=>'<p><strong>'+esc(calculatorDurationLabels[o.duration])+' · '+esc(effectLabels[o.type])+'</strong>: '+o.gaps.map(([a,b])=>a===b?a:a+'–'+b).join(', ')+(o.type==='efficiency'?'%':'')+'</p>').join('')+'</details></article>').join('')||'<div class="panel empty-state">Из этих запасов с выбранными фильтрами подходящих составов не найдено.</div>';
}
function inventoryCalculate(){
  if(!inventoryEditorAccess())return;
  const parsed=inventoryParse(),revision=++inventoryState.revision;
  inventoryState.candidates=[];$('inventoryCards').innerHTML='';
  if(!parsed||!Object.values(parsed.stock).some(n=>n>0)){$('inventoryStatus').textContent='Вставь запасы с названиями и количеством ингредиентов.';return;}
  $('inventoryStatus').textContent='Подбираю составы из кладовой…';
  const filters={level:$('inventoryLevel').value,rarity:$('inventoryRarity').value,moon:$('inventoryMoon').value,maxSeasonal:Number($('inventorySeasonalLimit').value||11)};
  window.setTimeout(()=>{
    if(revision!==inventoryState.revision||!inventoryEditorAccess())return;
    try{
      const potions=[...(state.catalogPotions||[]),...Object.values(state.potions).flat(),...(state.wanted||[])];
      inventoryState.candidates=HpwfInventoryPlanner.solve(HpwfEffectPlanner,HpwfWantedPlanner,inventoryIngredients(),state.actions,state.mechanics,potions,Object.values(state.recipes).flat(),parsed.stock,filters);
      if(revision!==inventoryState.revision||!inventoryEditorAccess())return;
      inventoryRender();$('inventoryStatus').textContent='';
    }catch(error){$('inventoryStatus').textContent='Не удалось выполнить расчёт. Проверь запасы и повтори попытку.';}
  },0);
}
function inventoryPaste(event){
  if(!inventoryEditorAccess())return;
  let text=event.clipboardData?.getData('text/plain')||'';
  const html=event.clipboardData?.getData('text/html')||'';
  if(html&&html.length<=500000){
    // Detached template contents are never inserted into the live document.
    const template=document.createElement('template');template.innerHTML=html;
    for(const table of template.content.querySelectorAll('table')){
      const rows=Array.from(table.querySelectorAll('tr'),row=>Array.from(row.children)
        .filter(cell=>['TH','TD'].includes(cell.tagName))
        .map(cell=>cell.textContent.replace(/\s+/g,' ').trim()).join('\t')).join('\n');
      if(HpwfInventoryPlanner.tableRows(rows)){text=rows;break;}
    }
  }
  if(text.length>30000){event.preventDefault();$('inventoryStatus').textContent='Слишком длинный текст: не более 30 000 символов.';return;}
  if(!HpwfInventoryPlanner.tableRows(text))return;
  event.preventDefault();$('inventoryInput').value=text;
  $('inventoryInput').dispatchEvent(new Event('input',{bubbles:true}));
}
$('inventoryForm').addEventListener('submit',event=>{event.preventDefault();inventoryCalculate();});
$('inventoryInput').addEventListener('paste',inventoryPaste);
$('inventoryInput').addEventListener('input',()=>{
  clearTimeout(inventoryState.timer);inventoryState.revision++;inventoryState.candidates=[];$('inventoryCards').innerHTML='';$('inventoryStatus').textContent='';
  inventoryState.timer=setTimeout(inventoryParse,180);
});
$('inventorySeasonalLimit').addEventListener('input',inventorySeasonalLabel);
for(const id of ['inventoryLevel','inventoryRarity','inventoryMoon','inventorySeasonalLimit'])$(id).addEventListener('change',()=>{if(inventoryState.parsed)inventoryCalculate();});
$('inventoryClear').addEventListener('click',()=>{
  clearTimeout(inventoryState.timer);inventoryState.revision++;inventoryState.parsed=null;inventoryState.candidates=[];$('inventoryInput').value='';
  for(const id of ['inventorySummary','inventoryIssues','inventoryCards','inventoryStatus'])$(id).textContent='';
});
document.addEventListener('hpwf:access-changed',()=>{
  inventoryAuthChanged();
  if(inventoryEditorAccess()&&!$('functionalScreen').hidden&&$('inventory').classList.contains('active')&&inventoryState.parsed)inventoryCalculate();
});
document.addEventListener('hpwf:private-data-ready',()=>{if(inventoryEditorAccess()&&inventoryState.parsed)inventoryCalculate();});
inventoryAuthChanged();
