const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
function fixture(){
 const nodes=new Map();
 const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',hidden:false,focus(){this.focused=true},classList:{add(){},remove(){}}});return nodes.get(id)};
 const context={Intl,document:{getElementById:node,querySelectorAll(){return[]},querySelector:node,dispatchEvent(){}},window:{scrollTo(){}},CustomEvent:function(type){this.type=type}};
 vm.createContext(context);
 const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
 vm.runInContext(app.slice(0,app.indexOf('$("dataStatus").addEventListener')),context);
 vm.runInContext(`state.potions={special:[{id:'s',category:'special',name:'Особое',author:'Alcyone'}],'standard-new':[{id:'l2',category:'standard_new',level:2,number:323,author:'Alcyone'},{id:'l3',category:'standard_new',level:3,number:7,author:'ALCYONE'},{id:'other',category:'standard_new',level:1,number:4,author:'Alcyone II'}],'standard-old':[{id:'old',category:'standard_old',level:1,number:6,author:'Alcyone'}]};state.recipes={all:Object.values(state.potions).flat().map(p=>({id:'r-'+p.id,potionId:p.id,sequence:[]}))};`,context);
 return {node,run:s=>vm.runInContext(s,context)};
}
test('typed author search spans levels and categories regardless of the selected tab',()=>{
 const {node,run}=fixture();node('recipeSearch').value='  aLcYoNe  ';
 run('recipeView="level3"');
 assert.equal(run('recipeAuthorSearchResults().length'),5);
 assert.equal(run('visiblePotionCount()'),5);
 node('recipeSearch').value='Alcy';assert.equal(run('recipeAuthorSearchResults().length'),5);
 node('recipeSearch').value='323';assert.equal(run('recipeAuthorSearchResults()'),null);
});
test('clicking an author selects the exact nick and exposes every matching recipe',()=>{
 const {node,run}=fixture();
 run('accessMode="authenticated";renderRecipeBrowser=()=>{};searchPotionsByAuthor("Alcyone")');
 assert.equal(node('recipeSearch').value,'Alcyone');assert.equal(node('recipeSearch').focused,true);
 assert.equal(node('recipeAdvancedFilters').hidden,true);
 assert.deepEqual(JSON.parse(run('JSON.stringify(recipeAuthorSearchResults().map(p=>p.id).sort())')),['l2','l3','old','s']);
 run('recipeAvailabilityIsDefault=()=>false;recipeMatchesAvailability=()=>false');
 assert.equal(run('recipesVisibleForPotion(state.potions["standard-new"][0]).length'),1);
});
test('author text is clickable for ordinary potions and safely escaped',()=>{
 const {run}=fixture();
 const html=run(`renderPotionAuthorNote({category:'standard_new',author:'<img "x"> & nick'})`);
 assert.match(html,/data-potion-author="&lt;img &quot;x&quot;&gt; &amp; nick"/);
 assert.doesNotMatch(html,/<img/);
 assert.equal(run('renderPotionAuthorNote({category:"standard_new",author:null})'),'');
});
test('clearing author search restores the previous view and guest cannot activate it',()=>{
 const {node,run}=fixture();
 run('accessMode="authenticated";renderRecipeBrowser=()=>{};searchPotionsByAuthor("Alcyone");clearPotionAuthorSearch()');
 assert.equal(node('recipeSearch').value,'');assert.equal(run('recipeFilterState.author'),'');
 run('accessMode="guest";searchPotionsByAuthor("Alcyone")');assert.equal(node('recipeSearch').value,'');
});
