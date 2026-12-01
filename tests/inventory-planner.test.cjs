const assert=require('node:assert/strict');
const {test}=require('node:test');
const inventory=require('../inventory-planner.js'),planner=require('../effect-planner.js'),wanted=require('../wanted-planner.js');
const base=require('../data/ingredients.json'),actions=require('../data/actions.json'),mechanics=require('../data/mechanics.json');
const ingredients=inventory.withSeasonalExtras(base);
test('copy parser handles heading, joined amounts, spaces, ё, duplicates and unknown ingredients',()=>{
  const parsed=inventory.parse('Ингредиенты:\n3Соцветия вербены2Мята\n1 000Аконит\n4Паучий шелк\n2Мята\n1Несуществующий компонент\nДействия:\nПомешать',ingredients);
  assert.deepEqual(parsed.stock,{'ing-003':3,'ing-012':4,'ing-001':1000,'inventory-spider-silk':4});
  assert.deepEqual(parsed.duplicates,['Мята']);
  assert.equal(parsed.issues.length,1);assert.equal(parsed.issues[0].unknown,true);
});
test('invalid amounts and zero stock cannot create ingredients',()=>{
  const parsed=inventory.parse('-2Мята\n1.5Мята\n1,5Мята\n1e3Мята\n9007199254740992Мята\n0Мята\nне число',ingredients);
  assert.equal(parsed.stock['ing-012'],0);assert.equal(parsed.issues.length,6);
  assert.deepEqual(inventory.parse('',ingredients).stock,{});
});
test('Markdown inventory tables use the named stock column and ignore image links and numeric metadata',()=>{
  const text=`**Ингредиенты**
| | Название | Описание | Уровень | Усвоение | У вас |
|---|---|---|---|---|---|
| [Аконит](https://example.com/9001.png) | **Аконит**<br> | Для зелий 1-го уровня | 1 | 30 секунд | 3<br> |
| [Мята](https://example.com/2002.png) | **Мята**<br> | Для зелий 2-го уровня | 2 | 45 секунд | 0<br> |
| [Шёлк](https://example.com/638.png) | **Паучий шелк**<br> | Для зелий 2-го уровня | 2 | 30 секунд | 2<br> |`;
  const parsed=inventory.parse(text,ingredients);
  assert.deepEqual(parsed.stock,{'ing-001':3,'ing-012':0,'inventory-spider-silk':2});
  assert.deepEqual(parsed.issues,[]);assert.deepEqual(parsed.duplicates,[]);
});
test('browser text tables support empty image columns, reordered columns and thousands separators',()=>{
  const copied='Ингредиенты\n\tНазвание\tОписание\tУровень\tУсвоение\tУ вас\n\tМята\tДля зелий 2-го уровня\t2\t30 секунд\t1\u00a0000\n\tПризрачная роса\t3-го уровня\t3\t30 секунд\t0';
  assert.deepEqual(inventory.parse(copied,ingredients).stock,{'ing-012':1000,'inventory-ghost-dew':0});
  const reordered='| У вас | Усвоение | Название | Уровень |\n|---:|---|---|---|\n| 4 | 45 секунд | **Кленовый листок** | 1 |';
  assert.deepEqual(inventory.parse(reordered,ingredients).stock,{'ing-006':4});
});
test('all catalogue and quest ingredients give identical results in table and cauldron formats',()=>{
  const quantities=ingredients.map((i,index)=>index%5);
  const table='| | Название | Описание | Уровень | Усвоение | У вас |\n|---|---|---|---|---|---|\n'+ingredients.map((i,index)=>'| [image](https://example.com/1234.png) | **'+i.name+'**<br> | 9999 произвольное описание | '+i.level+' | 30 секунд | '+quantities[index]+'<br> |').join('\n');
  const cauldron='Ингредиенты:\n'+ingredients.map((i,index)=>quantities[index]+i.name).join('\n');
  const fromTable=inventory.parse(table,ingredients),fromCauldron=inventory.parse(cauldron,ingredients);
  assert.deepEqual(fromTable,fromCauldron);assert.equal(Object.keys(fromTable.stock).length,36);
});
test('missing or invalid stock cells never borrow level or assimilation numbers',()=>{
  const table='Название\tОписание\tУровень\tУсвоение\tУ вас\nАконит\tПервый уровень\t1\t30 секунд\t\nМята\tВторой уровень\t2\t45 секунд\t-1\nЧеснок\tВторой уровень\t2\t30 секунд\t1.5\nБелладонна\tТретий уровень\t3\t30 секунд\t9007199254740992\nНеизвестный компонент\tОписание\t3\t30 секунд\t2';
  const parsed=inventory.parse(table,ingredients);
  assert.deepEqual(parsed.stock,{});assert.equal(parsed.issues.length,5);
  assert.equal(parsed.issues.filter(x=>x.unknown).length,1);
});
test('browser copy with stacked cells and duplicated image labels uses stock after seconds',()=>{
  const text='Ингредиенты\nНазвание Описание Уровень Усвоение У вас\nАконит\nАконит\nИнгредиент для зелий 1-го уровня.\n1\n30 секунд\n3\nВоронец колосистый\nВоронец колосистый\nИнгредиент для зелий 1-го уровня.\n1\n30 секунд\n0\nСоцветия вербены\nСоцветия вербены\nИнгредиент для зелий 1-го уровня.\n1\n30 секунд\n4\nПаучий шелк\nПаучий шелк\nРедкий сезонный ингредиент 2-го уровня\n2\n30 секунд\n1';
  const parsed=inventory.parse(text,ingredients);
  assert.deepEqual(parsed.stock,{'ing-001':3,'ing-002':0,'ing-003':4,'inventory-spider-silk':1});
  assert.deepEqual(parsed.issues,[]);assert.deepEqual(parsed.duplicates,[]);
  assert.deepEqual(inventory.parse(text.replaceAll('\n',' '),ingredients),parsed);
  assert.deepEqual(inventory.parse(text.replace('Название Описание Уровень Усвоение У вас','Название\tОписание\tУровень\tУсвоение\tУ вас'),ingredients),parsed);
});
test('all 36 stacked browser records match cauldron stocks, including zeros and rare descriptions',()=>{
  const quantities=ingredients.map((i,index)=>index%4);
  const text='Название Описание Уровень Усвоение У вас\n'+ingredients.map((i,index)=>{
    const description=i.rarity==='common'?'Ингредиент для зелий '+i.level+'-го уровня.':i.rarity==='seasonal'?'Редкий сезонный ингредиент '+i.level+'-го уровня':'Особо редкий магический ингредиент для зельеварения '+['I','II','III'][i.level-1]+'-го уровня.';
    return [i.name,i.name,description,i.level,i.rarity==='very_rare'?'45 секунд':'30 секунд',quantities[index]].join('\n');
  }).join('\n');
  const cauldron='Ингредиенты:\n'+ingredients.map((i,index)=>quantities[index]+i.name).join('\n');
  assert.deepEqual(inventory.parse(text,ingredients),inventory.parse(cauldron,ingredients));
});
test('missing, negative and fractional stacked quantities never become seconds or a neighboring quantity',()=>{
  for(const amount of ['', '-1', '1.5']){
    const text='Название Описание Уровень Усвоение У вас\nАконит\nАконит\nИнгредиент для зелий 1-го уровня.\n1\n30 секунд\n'+amount+'\nМята\nМята\nИнгредиент для зелий 2-го уровня.\n2\n45 секунд\n2';
    const parsed=inventory.parse(text,ingredients);
    assert.deepEqual(parsed.stock,{'ing-012':2});assert.equal(parsed.issues.length,1);
  }
});
test('quest additions are seasonal at their own levels without modifying the global catalogue',()=>{
  const before=JSON.stringify(base),extended=inventory.withSeasonalExtras(base);
  const parsed=inventory.parse('2Тыквенное семечко\n3Паучий шёлк\n4Призрачная роса',extended);
  assert.equal(parsed.issues.length,0);
  assert.deepEqual(inventory.summary(parsed.stock,extended),[
    {level:1,common:0,seasonal:2,very_rare:0},{level:2,common:0,seasonal:3,very_rare:0},{level:3,common:0,seasonal:4,very_rare:0}
  ]);
  for(const extra of extended.filter(i=>i.inventoryOnly))assert.equal(extra.basePower,base.find(i=>i.level===extra.level&&i.rarity==='seasonal').basePower);
  assert.equal(JSON.stringify(base),before);assert.equal(base.length,33);
  assert.equal(inventory.withSeasonalExtras(extended).length,extended.length);
});
test('composition capacities prune impossible group totals and leave unrestricted callers unchanged',()=>{
  const selected=ingredients.filter(i=>['ing-003','ing-012'].includes(i.id)),found=[];
  planner.eachComposition(2,selected,mechanics,c=>found.push({count:c.count,counts:c.counts.slice()}),{capacities:{'1-common':2,'2-common':1}});
  assert.equal(found.length,3);assert.ok(found.every(c=>c.count<=3&&c.counts[0]<=2&&c.counts[1]===1));
});
test('recipe finder exhausts exactly all valid one-ingredient action and Moon variants',()=>{
  const selected=[base[0]],groups=planner.groups(selected,1),stock={[base[0].id]:1};
  for(const moon of [false,true]){
    const recipes=[],seen=new Set(),c={counts:[1],count:1,moon};
    for(let n=0;n<40;n++){
      const sequence=inventory.recipeFinder(stock,actions,recipes)(c,groups);
      if(!sequence)break;
      const signature=inventory.signature(sequence);assert.ok(!seen.has(signature));seen.add(signature);
      assert.notEqual(sequence[0].type,'action');
      assert.equal(sequence.filter(x=>x.type==='moon').length,Number(moon));
      assert.ok(!sequence.some((x,i)=>i&&x.type==='action'&&sequence[i-1].type==='action'));
      recipes.push({potionId:'any-category',sequence});
    }
    assert.equal(seen.size,moon?32:4);
    assert.equal(inventory.recipeFinder(stock,actions,recipes)(c,groups),null);
  }
});
test('eleventh ingredient ends brewing, while Moon and actions remain available before it',()=>{
  const groups=planner.groups([base[0]],1),c={counts:[11],count:11,moon:true};
  const first=inventory.recipeFinder({'ing-001':11},actions,[])(c,groups);
  const second=inventory.recipeFinder({'ing-001':11},actions,[{sequence:first}])(c,groups);
  for(const sequence of [first,second]){
    assert.equal(sequence.at(-1).type,'ingredient');assert.equal(sequence.filter(x=>x.type==='ingredient').length,11);
    assert.equal(sequence.filter(x=>x.type==='moon').length,1);
    assert.ok(sequence.findIndex(x=>x.type==='moon')<sequence.length-1);
  }
  assert.notEqual(inventory.signature(first),inventory.signature(second));
});
test('ranking respects real per-ingredient supply, Moon, rarity, level, known recipes and quest names',()=>{
  const stock={'ing-001':2,'ing-012':1,'ing-011':1,'inventory-spider-silk':1,'inventory-ghost-dew':1};
  for(const filters of [{rarity:'common',moon:'without'},{rarity:'seasonal',moon:'with'},{level:'2',moon:'without'},{}]){
    const results=inventory.solve(planner,wanted,ingredients,actions,mechanics,[],[],stock,filters);
    assert.ok(results.length&&results.length<=6);
    for(let k=0;k<results.length;k++){
      const c=results[k],used={};
      for(const x of c.sequence)if(x.type==='ingredient')used[x.ref]=(used[x.ref]||0)+1;
      for(const [ref,count] of Object.entries(used))assert.ok(count<=stock[ref]);
      if(filters.moon)assert.equal(c.moon,filters.moon==='with');
      if(filters.level)assert.equal(c.level,Number(filters.level));
      if(filters.rarity==='common')assert.equal(c.rareN+c.seasonalN,0);
      if(filters.rarity==='seasonal')assert.equal(c.rareN,0);
      if(k)assert.ok(results[k-1].probability>=c.probability);
    }
  }
  const first=inventory.solve(planner,wanted,ingredients,actions,mechanics,[],[],stock)[0];
  const result=inventory.solve(planner,wanted,ingredients,actions,mechanics,[],[{sequence:first.sequence}],stock);
  assert.ok(result.every(c=>inventory.signature(c.sequence)!==inventory.signature(first.sequence)));
  const questOnly={'inventory-spider-silk':1};
  assert.equal(inventory.solve(planner,wanted,ingredients,actions,mechanics,[],[],questOnly,{rarity:'common'}).length,0);
  assert.equal(inventory.solve(planner,wanted,ingredients,actions,mechanics,[],[],questOnly,{level:'2',rarity:'seasonal'})[0].sequence.find(x=>x.type==='ingredient').ref,'inventory-spider-silk');
});
test('known named effects close targets and empty stock returns no candidates',()=>{
  const m={value:{effectDivisors:{1:{'1h':{concentration:10000,efficiency:10000,resistance:10000}}}}};
  const potions=['concentration','efficiency','resistance'].map(type=>({id:type,name:'Именное',category:'special',level:1,duration:'1h',effects:[{type,value:1}]}));
  assert.deepEqual(inventory.solve(planner,wanted,ingredients,actions,m,potions,[],{'ing-001':1},{moon:'without'}),[]);
  assert.deepEqual(inventory.solve(planner,wanted,ingredients,actions,mechanics,[],[],{}),[]);
});
