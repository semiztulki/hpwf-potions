const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.dirname(__dirname);
test('public and malformed links leave a blank page and never fetch data',async()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 assert.doesNotMatch(html,/<(?:input|button|nav|a)\b/i);
 const source=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 for(const hash of ['','#access=leaked-password','#access=123']){
  let calls=0;
  await vm.runInNewContext(source,{URLSearchParams,location:{hash},fetch(){calls++;throw new Error('Unexpected fetch')}});
  assert.equal(calls,0);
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
