const assert=require('node:assert/strict');
const {test}=require('node:test');
const planner=require('../effect-planner.js'),wanted=require('../wanted-planner.js'),mechanics=require('../data/mechanics.json');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);

test('target duration weights match Wanted, with only three supported level-III durations',()=>{
 for(const level of [1,2,3]){
  const scenes=wanted.scenarios(mechanics,[],{level,duration:'all',type:'all'});
  let sum=0;for(const duration of planner.planningDurations(level,mechanics)){
   const p=planner.durationProbability(level,duration,mechanics);sum+=p;
   near(p,3*scenes.find(s=>s.duration===duration&&s.type==='concentration').weight);
  }
  near(sum,1);
 }
 const five=planner.durationProbability(3,'5h',mechanics);
 assert.equal(five,0);
 assert.deepEqual(Object.keys(mechanics.value.effectDivisors[3]),['1w','1mo','2mo']);
 assert.throws(()=>planner.solve({level:3,duration:'5h',type:'concentration',value:500},[],mechanics));
 assert.equal(planner.durationProbability(3,'5m',mechanics),0);
});
test('fixed and uniform ingredient values respect open-low/closed-high effect bins',()=>{
 const exact={minimum:100,maximum:100,moon:false};
 assert.equal(planner.valueIntervalChance(exact,{low:0,high:100}),1);
 assert.equal(planner.valueIntervalChance(exact,{low:100,high:200}),0);
 const spread={minimum:100,maximum:200,moon:false};
 near(planner.valueIntervalChance(spread,{low:125,high:150}),.25);
 assert.equal(planner.valueIntervalChance(spread,{low:200,high:300}),0);
 assert.equal(planner.valueIntervalChance(spread,{low:0,high:300}),1);
});
test('Moon only adds 0..450, including fixed ingredient values',()=>{
 const c={minimum:100,maximum:550,moon:true};
 assert.equal(planner.valueIntervalChance(c,{low:0,high:100}),0);
 near(planner.valueIntervalChance(c,{low:100,high:200}),100/450);
 assert.equal(planner.valueIntervalChance(c,{low:550,high:650}),0);
 assert.equal(planner.valueIntervalChance(c,{low:0,high:550}),1);
});
test('Moon and ingredient spreads form a normalized trapezoid with lighter tails',()=>{
 const c={minimum:0,maximum:550,moon:true}; // ingredient range 0..100 + Moon 0..450
 near(planner.valueIntervalChance(c,{low:0,high:50}),1/36);
 near(planner.valueIntervalChance(c,{low:500,high:550}),1/36);
 near(planner.valueIntervalChance(c,{low:100,high:450}),7/9);
 let sum=0;for(let low=0;low<550;low+=50)sum+=planner.valueIntervalChance(c,{low,high:low+50});
 near(sum,1);
 const triangular={minimum:0,maximum:900,moon:true};
 near(planner.valueIntervalChance(triangular,{low:0,high:450}),.5);
 near(planner.valueIntervalChance(triangular,{low:225,high:675}),.75);
});
test('target chance multiplies duration, effect third, and value-bin probability without conditioning',()=>{
 const m={value:{effectDivisors:{1:{a:{concentration:100,efficiency:100,resistance:100},b:{concentration:100,efficiency:100,resistance:100}}},discoveryDurationModel:{counts:{1:{a:9,b:1}},pseudocount:0},modifierModel:{byRarity:{common:{relativeSpread:0}}}}};
 const ing=[{id:'x',level:1,rarity:'common',basePower:100}];
 const q={level:1,duration:'a',type:'efficiency',value:1,moon:false};
 const exact=planner.solve(q,ing,m).candidates[0];near(exact.probability,.9/3);
 const moon=planner.solve({...q,value:2,moon:true},ing,m).candidates.find(c=>c.count===1);
 near(moon.probability,.9/3*100/450);
 const rare=planner.solve({...q,duration:'b'},ing,m).candidates[0];near(rare.probability,.1/3);
 assert.equal(exact.minimum,100);assert.equal(exact.maximum,100);
});

test('level-II hourly outcomes are excluded and remaining probabilities are renormalized',()=>{
 assert.deepEqual(planner.planningDurations(2,mechanics),['5h','1w','1mo']);
 assert.equal(planner.durationProbability(2,'1h',mechanics),0);
 assert.throws(()=>planner.target({level:2,duration:'1h',type:'resistance',value:631},mechanics));
 near(planner.durationProbability(2,'5h',mechanics),85.5/1079.5);
 near(planner.durationProbability(2,'1w',mechanics),184.5/1079.5);
 near(planner.durationProbability(2,'1mo',mechanics),809.5/1079.5);
 const scenes=wanted.scenarios(mechanics,[],{level:2,duration:'all',type:'all'});
 assert.equal(scenes.length,9);near(scenes.reduce((n,s)=>n+s.weight,0),1);
 assert.deepEqual(wanted.scenarios(mechanics,[],{level:2,duration:'1h',type:'all'}),[]);
 assert.deepEqual(wanted.missing([[5000,7000]],mechanics,[],{level:2,duration:'1h',type:'all'}),[]);
 assert.ok(planner.durationProbability(1,'1h',mechanics)>0);
 assert.equal(planner.durationProbability(3,'5h',mechanics),0);
 // Historical reference coefficients remain available for stored hourly potions.
 assert.equal(mechanics.value.effectDivisors[2]['1h'].resistance,10);
 for(const level of [1,2,3])assert.deepEqual(wanted.planningDurations(level,mechanics),planner.planningDurations(level,mechanics));
 assert.equal(Object.values(mechanics.value.discoveryDurationModel.counts).flatMap(Object.values).reduce((a,b)=>a+b,0),2982);
});
