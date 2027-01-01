const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const planner=require('../effect-planner.js'),wanted=require('../wanted-planner.js'),inventory=require('../inventory-planner.js');
const ingredients=[1,2,3].flatMap(level=>['common','seasonal','very_rare'].map((rarity,i)=>({id:level+'-'+rarity,name:level+'-'+rarity,level,rarity,basePower:100*level*(i+1)})));
const mechanics={value:{effectDivisors:Object.fromEntries([1,2,3].map(level=>[level,{a:{concentration:100,efficiency:100,resistance:100}}]))}};
const query={level:3,duration:'all',type:'all'};
const key=c=>[...c.counts,Number(c.moon)].join(',');
test('cap is the total seasonal units across all three levels, including repeated ingredients',()=>{
  const selected=ingredients.filter(i=>i.rarity==='seasonal');
  function get(maxSeasonal){const rows=[];planner.eachComposition(3,selected,mechanics,c=>rows.push({...c,counts:c.counts.slice()}),{maxSeasonal,moon:'all'});return rows;}
  const unlimited=get(undefined),limited=get(5);
  assert.deepEqual(limited.map(key),unlimited.filter(c=>c.seasonalN<=5).map(key));
  assert.ok(limited.some(c=>key(c)==='2,0,3,0'));
  assert.ok(limited.some(c=>key(c)==='0,0,5,0'));
  assert.ok(!limited.some(c=>c.seasonalN>5));
  assert.ok(unlimited.some(c=>c.seasonalN===11));
  assert.deepEqual(get(11).map(key),unlimited.map(key));
  assert.equal(get(0).length,0);
});
test('Wanted ranks only permitted compositions; 0 excludes seasonal but not other rarities',()=>{
  const result=wanted.compositions(planner,ingredients,mechanics,[],query,'coverage','all',60,{maxSeasonal:5});
  assert.equal(result.candidates.length,60);
  assert.ok(result.candidates.every(c=>c.seasonalN<=5));
  assert.ok(result.candidates.every(c=>c.seasonalN===result.groups.reduce((n,g,i)=>n+(g.rarity==='seasonal'?c.counts[i]:0),0)));
  const none=wanted.compositions(planner,ingredients,mechanics,[],query,'coverage','all',500,{maxSeasonal:0});
  assert.ok(none.candidates.length);
  assert.ok(none.candidates.every(c=>c.seasonalN===0));
  assert.ok(none.candidates.some(c=>c.rareN>0));
  const common=wanted.compositions(planner,ingredients,mechanics,[],query,'coverage','common',60,{maxSeasonal:5});
  assert.ok(common.candidates.every(c=>!c.seasonalN&&!c.rareN));
});
test('inventory cap also limits actual ingredient-unit consumption and respects stock',()=>{
  const selected=ingredients.filter(i=>i.rarity==='seasonal');
  const stock={'1-seasonal':2,'2-seasonal':5,'3-seasonal':9};
  const get=cap=>inventory.solve(planner,wanted,selected,[],mechanics,[],[],stock,{level:'3',moon:'without',maxSeasonal:cap},100);
  const rows=get(5);
  assert.ok(rows.some(c=>c.count===5&&c.counts[0]===2&&c.counts[2]===3));
  assert.ok(rows.some(c=>c.count===5&&c.counts[2]===5));
  assert.ok(rows.every(c=>c.sequence.filter(x=>x.type==='ingredient').length===c.seasonalN&&c.seasonalN<=5&&c.counts[0]<=2));
  assert.deepEqual(get(0),[]);
  assert.ok(get(11).some(c=>c.seasonalN>5));
});
test('both private UIs insert a native 0–11 slider in the legacy encrypted shell and update displayed value',()=>{
  for(const prefix of ['wanted','inventory']){
    const source=fs.readFileSync(require.resolve('../'+prefix+'-ui.js'),'utf8'),nodes=new Map();
    const node=id=>{if(!nodes.has(id))nodes.set(id,{value:'',textContent:'',hidden:false,handlers:{},addEventListener(type,fn){this.handlers[type]=fn;}});return nodes.get(id);};
    let inserted=false;
    const $=id=>id===prefix+'SeasonalLimit'&&!inserted?null:node(id);
    node(prefix+'Rarity').closest=selector=>{assert.equal(selector,'label');return{insertAdjacentHTML(position,html){
      assert.equal(position,'afterend');assert.match(html,/type="range" min="0" max="11" step="1" value="11"/);
      assert.match(html,new RegExp('id="'+prefix+'SeasonalLimit"'));inserted=true;node(prefix+'SeasonalLimit').value='11';
    }}};
    const context={$,state:{mechanics:null},accessMode:'guest',adminState:{},document:{addEventListener(){},querySelectorAll(){return[]}},clearTimeout(){}};
    node('inventory').classList={contains:()=>false};
    vm.runInNewContext(source,context);
    assert.ok(inserted);
    const input=node(prefix+'SeasonalLimit');
    input.value='5';input.handlers.input();
    assert.equal(node(prefix+'SeasonalLimitValue').textContent,'5');
    assert.equal(typeof input.handlers.change,'function');
  }
});
