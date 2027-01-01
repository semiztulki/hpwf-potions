const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {test}=require('node:test');
const key='a'.repeat(64); // Synthetic fixture, not a real access key.
const app=fs.readFileSync(require.resolve('../app.js'),'utf8');
const admin=fs.readFileSync(require.resolve('../admin.js'),'utf8');
test('opening inventory adds a private fragment deep link without reload or exposing access in query',()=>{
  const changes=[],location={pathname:'/hpwf-potions/',search:'',hash:'#access='+key};
  const context={location,URLSearchParams,history:{state:null,replaceState(...args){changes.push(args);}}};
  vm.createContext(context);
  vm.runInContext(app.slice(app.indexOf('function rememberInventoryLink()'),app.indexOf('function openFunctionalTab(id)')),context);
  vm.runInContext('rememberInventoryLink()',context);
  assert.deepEqual(changes,[[null,'','/hpwf-potions/#access='+key+'&tab=inventory']]);
  for(const hash of ['','#access=bad','#access='+key+'&tab=inventory']){
    location.hash=hash;vm.runInContext('rememberInventoryLink()',context);
  }
  assert.equal(changes.length,1);
});
function fixture(hash='#access='+key+'&tab=inventory'){
  const opened=[],status={textContent:''},removed=[],calls=[],context={
    location:{hash},URLSearchParams,adminState:{password:'reader',writePassword:''},accessMode:'authenticated',
    a$:()=>status,openFunctionalTab:id=>opened.push(id),
    adminApiCall:async path=>{calls.push(path);},sessionStorage:{removeItem:name=>removed.push(name)},adminRenderAuth(){}
  };
  vm.createContext(context);
  vm.runInContext(admin.slice(admin.indexOf('let adminInventoryLinkPending='),admin.indexOf('async function adminAuthenticate')),context);
  const run=s=>vm.runInContext(s,context);
  run('adminInventoryLinkPending=adminRequestedInventory()');
  return {context,run,opened,status,removed,calls};
}
test('direct link cannot bypass editor login and opens pantry automatically after login',()=>{
  const {context,run,opened,status}=fixture();
  run('adminRouteInventoryLink()');
  assert.deepEqual(opened,['add-recipe']);
  assert.match(status.textContent,/пароль редактора/);
  context.adminState.writePassword='editor';
  run('adminRouteInventoryLink()');run('adminRouteInventoryLink()');
  assert.deepEqual(opened,['add-recipe','inventory']);
});
test('existing saved editor session is verified and stale password prompts for login',async()=>{
  for(const valid of [true,false]){
    const {context,run,opened,removed,calls}=fixture();
    context.adminState.writePassword='editor';
    context.adminApiCall=async path=>{calls.push(path);if(!valid)throw Error('expired');};
    await run('adminResumeInventoryLink("reader")');
    assert.deepEqual(calls,['/add-auth']);
    assert.deepEqual(opened,[valid?'inventory':'add-recipe']);
    assert.deepEqual(removed,valid?[]:['hpwf-add-recipe-password']);
    assert.equal(context.adminState.writePassword,valid?'editor':'');
  }
});
test('ordinary or malformed links and unauthenticated users do not activate the private section',()=>{
  for(const hash of ['','#tab=inventory','#access=bad&tab=inventory','#access='+key]){
    const {run,context,opened}=fixture(hash);context.adminState.writePassword='editor';run('adminRouteInventoryLink()');assert.deepEqual(opened,[]);
  }
  const {run,context,opened}=fixture();context.accessMode='guest';context.adminState.writePassword='editor';run('adminRouteInventoryLink()');assert.deepEqual(opened,[]);
});
