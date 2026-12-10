const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.dirname(__dirname);
test('public entry shows guest menu without password fields or private sections',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.match(html,/<html lang="ru" data-access="guest">/);
 assert.match(html,/id="homeScreen" class="portal-screen">/);
 assert.doesNotMatch(html,/type="password"|id="(?:accessScreen|potions|test-brew|add-recipe|wanted|inventory)"|data-auth-only|data-editor-only|AuthAction|Зайти через гостевой вход/);
 const home=html.match(/<div class="home-links"[\s\S]*?<\/div>/)[0];
 assert.equal((home.match(/<button\b/g)||[]).length,5);
 for(const label of ['Хочу сварить зелье с нужным эффектом','Каталог ингредиентов','Узнать, когда полнолуние','Калькулятор ценности','Советы и секреты'])assert.ok(home.includes(label));
 assert.match(html,/<nav[^>]*class="wrap tabs"/);
 assert.doesNotMatch(html,/data-guest-src="(?:admin|wanted-ui|editing|inventory-ui)\.js/);
});
test('ordinary and malformed links start only public scripts without API requests',async()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
 const source=scripts.at(-1)[1];
 for(const hash of ['','#access=leaked-password','#access=123']){
  let calls=0;
  const document={documentElement:{style:{visibility:'hidden'}},querySelectorAll(){return[];}};
  await vm.runInNewContext(source,{URLSearchParams,document,window:{addEventListener(){}},location:{hash},fetch(){calls++;throw new Error('Unexpected fetch')}});
  assert.equal(calls,0);
  assert.equal(document.documentElement.style.visibility,'');
 }
});
test('public navigation works with login and private DOM removed and refuses private tabs',()=>{
 const nodes=new Map(['homeScreen','functionalScreen','ingredients','mechanics','effect-planner'].map(id=>[id,{hidden:true,classList:{add(){},remove(){}}}]));
 const context={Intl,document:{documentElement:{dataset:{access:'guest'}},getElementById:id=>nodes.get(id)||null,querySelectorAll(){return[]},querySelector(){return null},dispatchEvent(){}},window:{scrollTo(){}},CustomEvent:function(type){this.type=type}};
 vm.createContext(context);
 const source=fs.readFileSync(root+'/app.js','utf8');
 vm.runInContext(source.slice(0,source.indexOf('function initTabs()')),context);
 vm.runInContext('showHome();',context);assert.equal(nodes.get('homeScreen').hidden,false);
 for(const tab of ['ingredients','mechanics','effect-planner']){
  vm.runInContext(`openFunctionalTab('${tab}')`,context);assert.equal(nodes.get('functionalScreen').hidden,false);
 }
 for(const tab of ['potions','wanted','test-brew','add-recipe','inventory']){
  vm.runInContext(`openFunctionalTab('${tab}')`,context);assert.equal(nodes.get('homeScreen').hidden,false);assert.equal(nodes.get('functionalScreen').hidden,true);
 }
});
test('application shell is encrypted and only the matching private key decrypts it',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'hpwf-owner-'));
 try{
  const site=path.join(temp,'site');fs.mkdirSync(site+'/scripts',{recursive:true});fs.mkdirSync(site+'/_includes');
  fs.copyFileSync(root+'/scripts/build-owner.cjs',site+'/scripts/build-owner.cjs');
  fs.copyFileSync(root+'/_includes/application.html',site+'/_includes/application.html');
  const key=crypto.randomBytes(32).toString('hex');fs.writeFileSync(temp+'/key.json',JSON.stringify({key}));
  execFileSync(process.execPath,[site+'/scripts/build-owner.cjs',temp+'/key.json']);
  const name=fs.readdirSync(site).find(x=>/^owner-shell-.*\.json$/.test(x));
  const payload=JSON.parse(fs.readFileSync(path.join(site,name),'utf8'));
  const encrypted=Buffer.from(payload.data,'base64');
  const decrypt=k=>{
   const decipher=crypto.createDecipheriv('aes-256-gcm',Buffer.from(k,'hex'),Buffer.from(payload.iv,'base64'));
   decipher.setAuthTag(encrypted.subarray(-16));
   return Buffer.concat([decipher.update(encrypted.subarray(0,-16)),decipher.final()]).toString();
  };
  assert.match(decrypt(key),/id="homeScreen"/);
  assert.throws(()=>decrypt('0'.repeat(64)));
  for(const file of ['index.html',name])assert.ok(!fs.readFileSync(path.join(site,file),'utf8').includes(key));
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
