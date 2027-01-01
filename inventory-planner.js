(function(root){
  'use strict';
  const norm=s=>String(s).toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ').trim();
  const signature=s=>JSON.stringify(s.map(x=>[x.type,x.ref]));
  function withSeasonalExtras(ingredients){
    // These quest ingredients belong to the personal inventory only.
    const extras=[['inventory-pumpkin-seed','Тыквенное семечко',1],['inventory-spider-silk','Паучий шёлк',2],['inventory-ghost-dew','Призрачная роса',3]];
    const result=ingredients.slice();
    for(const [id,name,level] of extras){
      if(result.some(i=>norm(i.name)===norm(name)))continue;
      const seasonal=ingredients.find(i=>i.level===level&&i.rarity==='seasonal');
      if(seasonal)result.push({id,name,level,rarity:'seasonal',basePower:seasonal.basePower,inventoryOnly:true});
    }
    return result;
  }
  function cleanCell(value){
    return String(value).replace(/<br\s*\/?\s*>/gi,' ').replace(/<[^>]*>/g,'')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*_`]/g,'')
      .replace(/&nbsp;|&#160;|&#xa0;/gi,' ').replace(/&amp;/gi,'&')
      .replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'")
      .replace(/[\u200b-\u200d\ufeff]/g,'').replace(/\s+/g,' ').trim();
  }
  function stackedTableRows(text,ingredients){
    const plain=cleanCell(text);
    const header=/название\s+описание\s+уровень\s+усвоение\s+у\s+вас/iu.exec(plain);
    if(!header)return null;
    const body=plain.slice(header.index+header[0].length),entries=[],issues=[];
    const known=ingredients.slice().sort((a,b)=>b.name.length-a.name.length);
    const metadata=/(?:^|\s)([123])\s+\d+\s+(?:секунд(?:а|ы)?|сек\.)(?=\s|$)/giu;
    let cursor=0,match;
    while((match=metadata.exec(body))){
      const prefix=body.slice(cursor,match.index).trim();
      const descriptions=[...prefix.matchAll(/(?:^|\s)(?:ингредиент\s+для\s+зелий|редкий\s+сезонный\s+ингредиент|особо\s+редкий\s+магический\s+ингредиент)/giu)];
      const amount=/^\s+(\d(?:[\d ]*\d)?)(?:\s*шт\.?)?(?=\s|$)/iu.exec(body.slice(metadata.lastIndex));
      cursor=metadata.lastIndex+(amount?amount[0].length:0);
      metadata.lastIndex=cursor;
      if(descriptions.length!==1){issues.push({raw:prefix||'Строка таблицы'});continue;}
      let label=prefix.slice(0,descriptions[0].index).trim();
      const normalized=norm(label);
      const ingredient=known.find(i=>normalized===norm(i.name)||normalized.endsWith(' '+norm(i.name)));
      if(ingredient)label=ingredient.name;
      else{
        const words=label.split(/\s+/),half=words.length/2;
        if(Number.isInteger(half)&&norm(words.slice(0,half).join(' '))===norm(words.slice(half).join(' ')))label=words.slice(0,half).join(' ');
      }
      const count=amount?Number(amount[1].replace(/\s/g,'')):NaN;
      if(!label||!Number.isSafeInteger(count)||count<0){issues.push({raw:(label||'Строка таблицы')+' — проверь остаток после времени усвоения'});continue;}
      entries.push({quantity:count,name:norm(label),raw:label});
    }
    if(!entries.length&&!issues.length)issues.push({raw:'Не найдены строки таблицы с остатками после времени усвоения'});
    return {entries,issues};
  }
  function tableRows(text,ingredients=[]){
    const lines=String(text).split(/\r?\n/),entries=[],issues=[];
    let columns=null,delimiter=null;
    function cells(line,separator){
      const result=separator==='\t'?line.split('\t'):line.trim().split(/(?<!\\)\|/);
      if(separator==='|'){
        if(result[0].trim()==='')result.shift();
        if(result.at(-1)?.trim()==='')result.pop();
      }
      return result.map(cleanCell);
    }
    for(const line of lines){
      const separator=line.includes('\t')?'\t':line.includes('|')?'|':null;
      if(!separator)continue;
      const row=cells(line,separator),headers=row.map(norm);
      const name=headers.indexOf('название'),quantity=headers.indexOf('у вас');
      if(name>=0&&quantity>=0){columns={name,quantity};delimiter=separator;continue;}
      if(!columns||separator!==delimiter||row.every(c=>!c||/^:?-+:?$/.test(c)))continue;
      const rawName=row[columns.name],amount=row[columns.quantity];
      if(!rawName||amount==null||!/^\d[\d ]*(?:\s*шт\.?)?$/.test(amount)){
        issues.push({raw:[rawName||'Строка таблицы',amount].filter(x=>x!=null).join(' — ')});continue;
      }
      const count=Number(amount.replace(/\s|шт\.?/g,''));
      if(!Number.isSafeInteger(count)||count<0){issues.push({raw:rawName+' — '+amount});continue;}
      entries.push({quantity:count,name:norm(rawName),raw:rawName});
    }
    if(!entries.length){const stacked=stackedTableRows(text,ingredients);if(stacked)return stacked;}
    return columns?{entries,issues}:null;
  }
  function parse(text,ingredients){
    const stock={},issues=[],duplicates=[],names=new Map(ingredients.map(i=>[norm(i.name),i]));
    if(String(text).length>30000)return {stock,issues:[{raw:'Слишком длинный текст: не более 30 000 символов.'}],duplicates};
    function add(part){
      const ingredient=names.get(part.name);
      if(!ingredient){issues.push({raw:part.raw,quantity:part.quantity,unknown:true});return;}
      const old=stock[ingredient.id]||0;
      if(!Number.isSafeInteger(old+part.quantity)){issues.push({raw:part.raw});return;}
      if(Object.hasOwn(stock,ingredient.id))duplicates.push(ingredient.name);
      stock[ingredient.id]=old+part.quantity;
    }
    const table=tableRows(text,ingredients);
    if(table){
      issues.push(...table.issues);table.entries.forEach(add);
      return {stock,issues,duplicates:[...new Set(duplicates)]};
    }
    const source=String(text).replace(/ингредиенты\s*:?/gi,'').split(/действия\s*:/i)[0];
    for(const raw of source.split(/\r?\n/)){
      const line=raw.trim();if(!line)continue;
      if(/^[+-]|\d[.,]\d|-\s*\d|\d[eE][+-]?\d/.test(line)){issues.push({raw:line});continue;}
      // Also accepts concatenated copies: 3Соцветия вербены2Соцветия папоротника.
      const pattern=/(\d[\d \u00a0\u202f]*)\s*(?:шт\.?\s*)?([^\d\r\n]+)/gy;
      let at=0,match,parts=[],valid=true;
      while(at<line.length){
        pattern.lastIndex=at;match=pattern.exec(line);
        if(!match){valid=false;break;}
        const quantity=Number(match[1].replace(/\s/g,'')),name=norm(match[2]);
        if(!Number.isSafeInteger(quantity)||quantity<0||!name){valid=false;break;}
        parts.push({quantity,name,raw:match[2].trim()});at=pattern.lastIndex;
      }
      if(!valid){issues.push({raw:line});continue;}
      parts.forEach(add);
    }
    return {stock,issues,duplicates:[...new Set(duplicates)]};
  }
  function summary(stock,ingredients){
    return [1,2,3].map(level=>{
      const row={level,common:0,seasonal:0,very_rare:0};
      for(const i of ingredients)if(i.level===level&&Object.hasOwn(row,i.rarity))row[i.rarity]+=stock[i.id]||0;
      return row;
    });
  }
  function recipeFinder(stock,actions,recipes){
    const known=new Set(recipes.map(r=>signature(r.sequence||[])));
    const ordinary=actions.filter(a=>a.kind==='action').map(a=>({type:'action',ref:a.id}));
    const moon=actions.find(a=>a.kind==='moon');
    return function find(candidate,groups){
      if(candidate.moon&&!moon)return null;
      const remaining=candidate.counts.slice(),available={...stock},sequence=[];
      function visit(left,usedMoon){
        if(left===0&&(!candidate.moon||usedMoon)&&!known.has(signature(sequence)))return sequence.map(x=>({...x}));
        // Brewing ends immediately on ingredient 11.
        if(left===0&&candidate.count===11)return null;
        const previous=sequence.at(-1);
        if(left>0&&!(left===1&&candidate.count===11&&candidate.moon&&!usedMoon)){
          for(let g=0;g<groups.length;g++)if(remaining[g]){
            for(const i of groups[g].ingredients)if(available[i.id]>0){
              remaining[g]--;available[i.id]--;sequence.push({type:'ingredient',ref:i.id});
              const result=visit(left-1,usedMoon);sequence.pop();available[i.id]++;remaining[g]++;
              if(result)return result;
            }
          }
        }
        if(previous&&previous.type!=='action')for(const action of ordinary){
          sequence.push(action);const result=visit(left,usedMoon);sequence.pop();if(result)return result;
        }
        if(candidate.moon&&!usedMoon){
          sequence.push({type:'moon',ref:moon.id});const result=visit(left,true);sequence.pop();if(result)return result;
        }
        return null;
      }
      return visit(candidate.count,false);
    };
  }
  function solve(planner,wanted,ingredients,actions,mechanics,potions,recipes,stock,filters={},limit=6){
    const selected=ingredients.filter(i=>(stock[i.id]||0)>0&&(filters.rarity!=='common'||i.rarity==='common')&&(filters.rarity!=='seasonal'||i.rarity!=='very_rare'));
    const capacities={};for(const i of selected){const key=i.level+'-'+i.rarity;capacities[key]=(capacities[key]||0)+Math.min(11,stock[i.id]);}
    const known=wanted.catalog(potions,recipes,ingredients,mechanics),find=recipeFinder(stock,actions,recipes),best=[];
    const compare=(a,b)=>b.probability-a.probability||a.rareN-b.rareN||a.seasonalN-b.seasonalN||a.count-b.count||a.level-b.level;
    const levels=filters.level&&filters.level!=='all'?[Number(filters.level)]:[1,2,3];
    for(const level of levels){
      const scenes=wanted.scenarios(mechanics,known,{level,duration:'all',type:'all'}),groups=planner.groups(selected,level);
      planner.eachComposition(level,selected,mechanics,c=>{
        const score=wanted.coverage(c,scenes);
        if(!score.unknown||score.probability<=0)return;
        const candidate={...c,counts:c.counts.slice(),level,groups,probability:score.probability};
        if(best.length===limit&&compare(candidate,best.at(-1))>=0)return;
        const sequence=find(candidate,groups);if(!sequence)return;
        candidate.sequence=sequence;candidate.outcomes=wanted.coverage(c,scenes,true).outcomes;
        let at=0;while(at<best.length&&compare(best[at],candidate)<=0)at++;
        best.splice(at,0,candidate);if(best.length>limit)best.pop();
      },{capacities,maxSeasonal:filters.maxSeasonal,moon:filters.moon==='with'?true:filters.moon==='without'?false:'all'});
    }
    return best;
  }
  const api={withSeasonalExtras,tableRows,parse,summary,signature,recipeFinder,solve};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.HpwfInventoryPlanner=api;
})(typeof globalThis!=='undefined'?globalThis:this);
