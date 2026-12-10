const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const site=path.dirname(__dirname);
if(!process.argv[2])throw new Error('Pass an external key JSON file as the first argument');
const access=JSON.parse(fs.readFileSync(process.argv[2])).key;
if(!/^[a-f0-9]{64}$/.test(access||''))throw new Error('Expected a 256-bit hexadecimal access key');
const original=fs.readFileSync(path.join(site,'_includes/application.html'),'utf8');
if(!original.includes('id="accessScreen"'))throw new Error('Expected the original application shell');
const session=`<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex,nofollow,noarchive">
<script>
(()=>{
  const access=new URLSearchParams(location.hash.slice(1)).get('access');
  const nativeFetch=window.fetch.bind(window);
  window.fetch=(input,options={})=>{
    const url=new URL(typeof input==='string'?input:input.url,location.href);
    if(url.origin==='https://hpwf-potions-editor-api-siidraen-3125.vercel.app'&&url.pathname.startsWith('/api')){
      const headers=new Headers(options.headers||(input instanceof Request?input.headers:undefined));
      headers.set('X-Owner-Key',access);
      return nativeFetch(input,{...options,headers});
    }
    return nativeFetch(input,options);
  };
  sessionStorage.setItem('hpwf-editor-password','owner-access');
  const logoutIds=new Set(['homeAuthAction','functionalAuthAction','footerAuthAction','databaseLogoutButton']);
  document.addEventListener('click',event=>{
    if(!logoutIds.has(event.target.closest('button')?.id))return;
    event.preventDefault();event.stopImmediatePropagation();
    sessionStorage.removeItem('hpwf-editor-password');
    sessionStorage.removeItem('hpwf-add-recipe-password');
    location.replace(location.pathname+location.search);
  },true);
})();
</script>`;
const html=original.replace('<head>','<head>\n'+session);
const iv=crypto.randomBytes(12);
const cipher=crypto.createCipheriv('aes-256-gcm',Buffer.from(access,'hex'),iv);
const encrypted=Buffer.concat([cipher.update(html,'utf8'),cipher.final(),cipher.getAuthTag()]);
const payload=JSON.stringify({iv:iv.toString('base64'),data:encrypted.toString('base64')});
const payloadName='owner-shell-'+crypto.createHash('sha256').update(payload).digest('hex').slice(0,16)+'.json';
fs.writeFileSync(path.join(site,payloadName),payload+'\n');
const loader=`<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title></title></head><body><script>
(async()=>{
  const access=new URLSearchParams(location.hash.slice(1)).get('access');
  if(!/^[a-f0-9]{64}$/.test(access||''))return;
  try{
    const response=await fetch('${payloadName}',{cache:'no-store',referrerPolicy:'no-referrer'});
    if(!response.ok)return;
    const payload=await response.json();
    const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
    const key=await crypto.subtle.importKey('raw',Uint8Array.from(access.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['decrypt']);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(payload.iv)},key,bytes(payload.data));
    const auth=await fetch('https://hpwf-potions-editor-api-siidraen-3125.vercel.app/api/auth',{method:'POST',headers:{'Content-Type':'application/json','X-Owner-Key':access},body:'{}',cache:'no-store',referrerPolicy:'no-referrer'});
    if(!auth.ok)return;
    document.open();document.write(new TextDecoder().decode(plain));document.close();
  }catch{}
})();
</script></body></html>
`;
fs.writeFileSync(path.join(site,'index.html'),loader);
console.log(JSON.stringify({payloadName,encryptedBytes:encrypted.length}));
