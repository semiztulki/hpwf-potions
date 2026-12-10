const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {test}=require('node:test');
function fixture(){
  const nodes=new Map(),events=new Map(),timers=new Map();let timerId=0;
  const node=id=>{
    if(!nodes.has(id)){
      const classes=new Set();let text='',html='';
      nodes.set(id,{id,hidden:false,value:'',dataset:{},handlers:{},
        get textContent(){return text;},set textContent(v){text=v;html=v;},
        get innerHTML(){return html;},set innerHTML(v){html=v;text=v;},
        classList:{add(x){classes.add(x);},remove(x){classes.delete(x);},contains(x){return classes.has(x);}},
        addEventListener(type,fn){this.handlers[type]=fn;},
        dispatchEvent(event){this.handlers[event.type]?.(event);}
      });
    }
    return nodes.get(id);
  };
  const editorNodes=[node('inventoryHome'),node('inventoryNav'),node('inventory')];
  const document={getElementById:node,querySelectorAll(selector){return selector==='[data-editor-only]'?editorNodes:[];},querySelector:node,
    addEventListener(type,fn){if(!events.has(type))events.set(type,[]);events.get(type).push(fn);},
    dispatchEvent(event){for(const fn of events.get(event.type)||[])fn(event);}
  };
  const setTimeout=fn=>{const id=++timerId;timers.set(id,fn);return id;},clearTimeout=id=>timers.delete(id);
  const context={document,window:{scrollTo(){},setTimeout},setTimeout,clearTimeout,
    CustomEvent:function(type){this.type=type;},Event:function(type){this.type=type;},adminState:{password:'',writePassword:''},
    HpwfInventoryPlanner:require('../inventory-planner.js'),HpwfEffectPlanner:require('../effect-planner.js'),HpwfWantedPlanner:require('../wanted-planner.js'),
    fixtureIngredients:require('../data/ingredients.json'),fixtureActions:require('../data/actions.json'),fixtureMechanics:require('../data/mechanics.json'),
    calculatorDurationLabels:require('../data/mechanics.json').toxicity.durationLabels,
    plannerGroupTile:(g,n)=>g.key+':'+n,plannerMoonTile:()=>'<b>Луна</b>'
  };
  vm.createContext(context);const run=s=>vm.runInContext(s,context);
  const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
  run(app.slice(0,app.indexOf('function initTabs()')));
  run(app.slice(app.indexOf('function recipeItems('),app.indexOf('function nominalRecipeValue(')));
  run('state.ingredients=fixtureIngredients;state.actions=fixtureActions;state.mechanics=fixtureMechanics;');
  run(fs.readFileSync(require.resolve('../inventory-ui.js'),'utf8'));
  const flush=()=>{const callbacks=[...timers.values()];timers.clear();callbacks.forEach(fn=>fn());};
  return {node,run,flush,editorNodes,context};
}
test('inventory navigation requires both passwords and cannot be opened by the first password',()=>{
  const {run,node,editorNodes}=fixture();
  assert.ok(editorNodes.every(n=>n.hidden));
  run("accessMode='authenticated';adminState.password='database-test';inventoryAuthChanged();openFunctionalTab('inventory');");
  assert.ok(editorNodes.every(n=>n.hidden));assert.equal(node('add-recipe').classList.contains('active'),true);
  run("adminState.writePassword='editor-test';inventoryAuthChanged();openFunctionalTab('inventory');");
  assert.ok(editorNodes.every(n=>!n.hidden));assert.equal(node('inventory').classList.contains('active'),true);
});
test('editor logout clears input, parsed stock, rendered recipes and pending calculations',()=>{
  const {run,node,flush,editorNodes}=fixture();
  run("accessMode='authenticated';adminState.password='database-test';adminState.writePassword='editor-test';inventoryAuthChanged();openFunctionalTab('inventory');");
  node('inventoryInput').value='Ингредиенты:\n2Мята\n1Паучий шелк';
  run('inventoryCalculate()');
  assert.match(node('inventorySummary').innerHTML,/Сезонные/);
  run("adminState.writePassword='';inventoryAuthChanged();");flush();
  assert.ok(editorNodes.every(n=>n.hidden));
  for(const id of ['inventoryInput','inventoryCards','inventorySummary','inventoryIssues'])assert.equal(node(id)[id==='inventoryInput'?'value':'innerHTML'],'');
  assert.equal(run('inventoryState.parsed'),null);assert.equal(run('inventoryState.candidates.length'),0);
});
test('quest names remain in recognized stock, while unknown input is escaped and stock stays in memory',()=>{
  const {run,node,flush}=fixture();
  run("accessMode='authenticated';adminState.password='database-test';adminState.writePassword='editor-test';inventoryAuthChanged();");
  node('inventoryLevel').value='2';node('inventoryMoon').value='without';node('inventoryRarity').value='seasonal';
  node('inventoryInput').value='1Паучий шёлк\n1<img src=x onerror=alert(1)>';
  run('inventoryCalculate()');flush();
  assert.match(node('inventorySummary').innerHTML,/Паучий шёлк/);
  assert.doesNotMatch(node('inventoryCards').innerHTML,/inventory-spider-silk/);
  assert.match(node('inventoryIssues').innerHTML,/&lt;img/);
  const ui=fs.readFileSync(require.resolve('../inventory-ui.js'),'utf8');
  assert.doesNotMatch(ui,/localStorage|sessionStorage|fetch\(/);
  assert.doesNotMatch(ui,/data-inventory-copy|navigator\.clipboard|writeText|Скопировать рецепт/);
});
test('both menus place inventory last and keep it hidden before authentication',()=>{
  const html=fs.readFileSync(require.resolve('../_includes/application.html'),'utf8').replace(/<!-- owner-only:(?:start|end) -->/g,'');
  assert.match(html,/data-home-tab="inventory" data-editor-only hidden>Инвентаризация кладовой<\/button>\s*<\/div>/);
  assert.match(html,/data-tab="inventory" data-editor-only hidden>Инвентаризация кладовой<\/button>\s*<\/nav>/);
  assert.match(html,/id="inventory" class="tab-panel" data-editor-only hidden/);
  const admin=fs.readFileSync(require.resolve('../admin.js'),'utf8');assert.match(admin,/typeof inventoryAuthChanged==="function"\) inventoryAuthChanged\(\)/);
});
test('returning to inventory recomputes recipes after new discoveries in the editor',()=>{
  const {run,node,flush}=fixture();
  run("accessMode='authenticated';adminState.password='database-test';adminState.writePassword='editor-test';inventoryAuthChanged();");
  node('inventoryLevel').value='2';node('inventoryMoon').value='without';node('inventoryRarity').value='seasonal';
  node('inventoryInput').value='1Паучий шёлк';run('inventoryCalculate()');flush();
  const previous=run('HpwfInventoryPlanner.signature(inventoryState.candidates[0].sequence)');
  run("state.recipes.new=[{sequence:inventoryState.candidates[0].sequence}];openFunctionalTab('ingredients');openFunctionalTab('inventory');");flush();
  const next=run('HpwfInventoryPlanner.signature(inventoryState.candidates[0].sequence)');
  assert.notEqual(next,previous);
  assert.equal(node('inventoryStatus').textContent,'');
});
test('cards retain group quantities, chance and value without the removed explanations or fixed recipe',()=>{
  const {run,node}=fixture();
  run("accessMode='authenticated';adminState.password='database-test';adminState.writePassword='editor-test';inventoryAuthChanged();");
  node('inventoryInput').value='3Аконит\n4Соцветия вербены\n4Кленовый листок\n1Перо гиппогрифа';
  run(`inventoryParse();
    inventoryState.candidates=[{level:1,probability:.4,minimum:7000,maximum:7500,moon:false,outcomes:[],
      groups:HpwfEffectPlanner.groups(inventoryIngredients().filter(i=>inventoryState.parsed.stock[i.id]>0),1),
      counts:[2,3,1],sequence:[{type:'ingredient',ref:'ing-001'}]}];
    inventoryRender();`);
  const html=node('inventoryCards').innerHTML;
  assert.match(html,/1-common:2/);assert.match(html,/1-seasonal:3/);assert.match(html,/1-very_rare:1/);
  assert.match(html,/шанс нового результата/);assert.match(html,/Ценность:/);assert.match(html,/Возможные новые результаты/);
  assert.doesNotMatch(html,/Любые ингредиенты|Что можно выбрать|recipe-sequence|data-inventory-copy|Скопировать/);
});
test('a plain copied table replaces the snapshot while cauldron pastes retain normal input behavior',()=>{
  const {run,node,context,flush}=fixture();
  run("accessMode='authenticated';adminState.password='database-test';adminState.writePassword='editor-test';inventoryAuthChanged();");
  node('inventoryInput').value='100Мята';
  let prevented=false;
  context.pasteEvent={clipboardData:{getData(type){return type==='text/plain'?'Название\tУровень\tУсвоение\tУ вас\nМята\t2\t30 секунд\t0':'';}},preventDefault(){prevented=true;}};
  run('inventoryPaste(pasteEvent)');flush();
  assert.equal(prevented,true);assert.equal(run("inventoryState.parsed.stock['ing-012']"),0);
  prevented=false;context.pasteEvent.clipboardData.getData=type=>type==='text/plain'?'3Мята':'';
  run('inventoryPaste(pasteEvent)');assert.equal(prevented,false);
});
test('rich browser tables use cell text and never insert clipboard HTML into the page',()=>{
  const {run,node,context,flush}=fixture();
  run("accessMode='authenticated';adminState.password='database-test';adminState.writePassword='editor-test';inventoryAuthChanged();");
  const rows=[['','Название','Описание','Уровень','Усвоение','У вас'],['Мята','Мята','Для зелий 2-го уровня','2','30 секунд','3'],['Роса','Призрачная роса','Сезонный 3-го уровня','3','30 секунд','0']];
  let captured='',prevented=false;
  context.document.createElement=tag=>{
    assert.equal(tag,'template');
    return {set innerHTML(html){captured=html;},content:{querySelectorAll(selector){assert.equal(selector,'table');return [{querySelectorAll(){return rows.map(cells=>({children:cells.map(textContent=>({tagName:'TD',textContent}))}));}}];}}};
  };
  context.pasteEvent={clipboardData:{getData(type){return type==='text/html'?'<table><tr><td>clipboard fixture</td></tr></table>':'Мята\n2\n30 секунд\n3';}},preventDefault(){prevented=true;}};
  run('inventoryPaste(pasteEvent)');flush();
  assert.equal(prevented,true);assert.ok(captured.startsWith('<table>'));
  assert.equal(run("inventoryState.parsed.stock['ing-012']"),3);
  assert.equal(run("inventoryState.parsed.stock['inventory-ghost-dew']"),0);
  assert.doesNotMatch(node('inventoryInput').value,/<table|<tr/);
});
test('the reported plain browser paste works when headers use spaces and every cell is on its own line',()=>{
  const {run,node,context,flush}=fixture();
  run("accessMode='authenticated';adminState.password='database-test';adminState.writePassword='editor-test';inventoryAuthChanged();");
  let prevented=false;
  context.pasteEvent={clipboardData:{getData(type){return type==='text/plain'?'Ингредиенты\nНазвание Описание Уровень Усвоение У вас\nАконит\nАконит\nИнгредиент для зелий 1-го уровня.\n1\n30 секунд\n3\nВоронец колосистый\nВоронец колосистый\nИнгредиент для зелий 1-го уровня.\n1\n30 секунд\n0':'';}},preventDefault(){prevented=true;}};
  run('inventoryPaste(pasteEvent)');flush();
  assert.equal(prevented,true);assert.equal(run("inventoryState.parsed.stock['ing-001']"),3);
  assert.equal(run("inventoryState.parsed.stock['ing-002']"),0);
  assert.equal(node('inventoryIssues').innerHTML,'');
  assert.equal(run('inventoryState.parsed.duplicates.length'),0);
});
