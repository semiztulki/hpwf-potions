const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {test}=require('node:test');
function fixture(){
 const nodes=new Map(),events=new Map();
 const node=id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,innerHTML:'',textContent:'',value:'',checked:true,addEventListener(){},classList:{add(){},remove(){}}});return nodes.get(id);};
 const tabs=new Map();
 const document={getElementById:node,querySelectorAll(){return[];},querySelector(selector){tabs.set(selector,true);return {classList:{add(){}}};},addEventListener(type,fn){events.set(type,fn);},dispatchEvent(e){events.get(e.type)?.(e);}};
 const c={calculatorDurationLabels:require('../data/mechanics.json').toxicity.durationLabels,document,window:{scrollTo(){}},CustomEvent:function(type){this.type=type;},HpwfEffectPlanner:require('../effect-planner.js'),potionTitle:p=>p.id,potionEffectSummary:()=>'+200',recipeItems:()=>'<b>private-recipe</b>'};
 vm.createContext(c);
 const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
 vm.runInContext(app.slice(0,app.indexOf('function initTabs()')),c);
 vm.runInContext(fs.readFileSync(require.resolve('../effect-planner-ui.js'),'utf8'),c);
 vm.runInContext(`state.potions={new:[{id:'private-potion',category:'standard_new',level:3,duration:'2mo',effects:[{type:'efficiency',value:200}]}]};state.recipes={new:[{potionId:'private-potion',sequence:[{type:'ingredient',ref:'test-ingredient'}]}]};`,c);
 return {c,node,tabs,run:s=>vm.runInContext(s,c)};
}
test('guest can open planner with its own highlighted tab, while cauldron stays locked',()=>{
 const {node,tabs,run}=fixture();
 run(`showHome('guest');openFunctionalTab('effect-planner');`);
 assert.equal(node('functionalScreen').hidden,false);
 assert.ok(tabs.has('.tab[data-tab="effect-planner"]'));
 run(`openFunctionalTab('test-brew');`);
 assert.equal(node('accessScreen').hidden,false);
});
test('guest never renders private recipes even if private state remains in memory',()=>{
 const {node,run}=fixture();
 run(`accessMode='guest';plannerExisting({level:3,duration:'2mo',type:'efficiency',value:200});`);
 assert.equal(node('plannerFound').hidden,true);assert.equal(node('plannerFoundCards').innerHTML,'');
});
test('authenticated recipes are removed immediately when leaving authenticated mode',()=>{
 const {node,run}=fixture();
 run(`accessMode='authenticated';plannerExisting({level:3,duration:'2mo',type:'efficiency',value:200});`);
 assert.equal(node('plannerFound').hidden,false);assert.match(node('plannerFoundCards').innerHTML,/private-recipe/);
 run(`showAccessScreen();`);
 assert.equal(node('plannerFound').hidden,true);assert.equal(node('plannerFoundCards').innerHTML,'');
});
test('guest navigation is visible and names ingredient combinations accurately',()=>{
 const html=fs.readFileSync(require.resolve('../_includes/application.html'),'utf8');
 assert.match(html,/<button class="tab" data-tab="effect-planner">Хочу сварить<\/button>/);
 assert.match(html,/data-home-tab="effect-planner">Хочу сварить зелье с нужным эффектом/);
 assert.match(html,/Сочетания типов ингредиентов <span id="plannerCount"/);
});

test('catalogue records without recipes are labelled instead of showing an empty recipe',()=>{
 const {node,run}=fixture();
 run(`accessMode='authenticated';state.recipes={};plannerExisting({level:3,duration:'2mo',type:'efficiency',value:200});`);
 assert.equal(node('plannerFound').hidden,false);
 assert.match(node('plannerFoundCards').innerHTML,/Рецепт ещё не добавлен в базу/);
 assert.doesNotMatch(node('plannerFoundCards').innerHTML,/private-recipe/);
});
test('all saved recipe sequences render, including ingredient and action order',()=>{
 const {node,run}=fixture();
 const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
 run(app.slice(app.indexOf('function recipeItems('),app.indexOf('function nominalRecipeValue(')));
 run(`accessMode='authenticated';state.ingredients=[{id:'test-ingredient',name:'Тестовый ингредиент'}];state.actions=[{id:'stir',name:'Помешать'}];
 state.recipes={new:[{potionId:'private-potion',sequence:[{type:'ingredient',ref:'test-ingredient'},{type:'action',ref:'stir'}]},{potionId:'private-potion',sequence:[{type:'action',ref:'stir'},{type:'ingredient',ref:'test-ingredient'}]}]};
 plannerExisting({level:3,duration:'2mo',type:'efficiency',value:200});`);
 const html=node('plannerFoundCards').innerHTML;
 assert.equal((html.match(/class="recipe-line"/g)||[]).length,2);
 assert.match(html,/Тестовый ингредиент.*Помешать.*Помешать.*Тестовый ингредиент/);
 assert.doesNotMatch(html,/Рецепт ещё не добавлен/);
});
test('potions with recipes come before catalogue-only matches and empty sequences are not recipes',()=>{
 const {node,run}=fixture();
 run(`accessMode='authenticated';state.potions.new.unshift({...state.potions.new[0],id:'no-recipe'});
 state.recipes.new.push({potionId:'no-recipe',sequence:[]});
 plannerExisting({level:3,duration:'2mo',type:'efficiency',value:200});`);
 const html=node('plannerFoundCards').innerHTML;
 assert.ok(html.indexOf('private-potion')<html.indexOf('no-recipe'));
 assert.equal((html.match(/private-recipe/g)||[]).length,1);
 assert.match(html,/Рецепт ещё не добавлен/);
});

test('no-Moon filter updates composition count and restores Moon variants when cleared',()=>{
 const {node,run}=fixture();
 run(`function plural(){return 'ингредиент';}
 effectPlannerState.result={groups:[],candidates:[
 {counts:[],count:1,rareN:0,seasonalN:0,distance:0,moon:false,base:100,minimum:85,maximum:115,from:1,to:2},
 {counts:[],count:1,rareN:0,seasonalN:0,distance:1,moon:true,base:325,minimum:85,maximum:565,from:1,to:6}
 ]};effectPlannerState.query={};`);
 node('plannerNoMoon').checked=false;run('plannerRender();');
 assert.equal(node('plannerCount').textContent,'2');
 assert.match(node('plannerCompositions').innerHTML,/full-moon\.png/);
 node('plannerNoMoon').checked=true;run('plannerRender();');
 assert.equal(node('plannerCount').textContent,'1');
 assert.doesNotMatch(node('plannerCompositions').innerHTML,/full-moon\.png/);
 node('plannerNoMoon').checked=false;run('plannerRender();');
 assert.equal(node('plannerCount').textContent,'2');
 assert.match(node('plannerCompositions').innerHTML,/full-moon\.png/);
 run('effectPlannerState.result.candidates=effectPlannerState.result.candidates.filter(c=>c.moon);');
 node('plannerNoMoon').checked=true;run('plannerRender();');
 assert.equal(node('plannerCount').textContent,'0');
 assert.match(node('plannerCompositions').innerHTML,/Подходящих составов нет/);
 assert.equal(node('plannerMore').hidden,true);
});

test('target chance is shown on composition cards and tiny chances are not rounded to zero',()=>{
 const {node,run}=fixture();
 run(`function plural(){return 'ингредиент';}
 effectPlannerState.result={groups:[],candidates:[{counts:[],count:1,rareN:0,seasonalN:0,distance:0,moon:false,base:100,minimum:85,maximum:115,from:1,to:2,probability:.125}]};
 effectPlannerState.query={};plannerRender();`);
 assert.match(node('plannerCompositions').innerHTML,/Шанс получить заданное зелье/);
 assert.match(node('plannerCompositions').innerHTML,/12,5/);
 run(`effectPlannerState.result.candidates[0].probability=.000001;plannerRender();`);
 assert.match(node('plannerCompositions').innerHTML,/менее 0,01%/);
});

test('target planner duration controls exclude level-II hours and retain level-I hours',()=>{
 const {c,node,run}=fixture();c.fixtureMechanics=require('../data/mechanics.json');
 run('state.mechanics=fixtureMechanics');node('plannerLevel').value='2';run('plannerDurations()');
 assert.ok(!node('plannerDuration').innerHTML.includes('value="1h"'));
 assert.ok(node('plannerDuration').innerHTML.includes('value="5h"'));
 node('plannerLevel').value='1';run('plannerDurations()');assert.ok(node('plannerDuration').innerHTML.includes('value="1h"'));
 node('plannerLevel').value='3';run('plannerDurations()');assert.ok(!node('plannerDuration').innerHTML.includes('value="5h"'));
});
