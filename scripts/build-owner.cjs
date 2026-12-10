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
const loader=`<script>
let guestStarted=false;
function startGuest(){
  if(guestStarted)return;
  guestStarted=true;
  document.documentElement.style.visibility='';
  for(const placeholder of document.querySelectorAll('script[data-guest-src]')){
    const script=document.createElement('script');
    script.src=placeholder.dataset.guestSrc;
    script.async=false;
    placeholder.replaceWith(script);
  }
}
window.addEventListener('hashchange',()=>location.reload());
(async()=>{
  const access=new URLSearchParams(location.hash.slice(1)).get('access');
  if(!/^[a-f0-9]{64}$/.test(access||''))return startGuest();
  try{
    const response=await fetch('${payloadName}',{cache:'no-store',referrerPolicy:'no-referrer'});
    if(!response.ok)throw new Error('Unavailable');
    const payload=await response.json();
    const bytes=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
    const key=await crypto.subtle.importKey('raw',Uint8Array.from(access.match(/../g),x=>parseInt(x,16)),'AES-GCM',false,['decrypt']);
    const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(payload.iv)},key,bytes(payload.data));
    const auth=await fetch('https://hpwf-potions-editor-api-siidraen-3125.vercel.app/api/auth',{method:'POST',headers:{'Content-Type':'application/json','X-Owner-Key':access},body:'{}',cache:'no-store',referrerPolicy:'no-referrer'});
    if(!auth.ok)throw new Error('Unavailable');
    document.open();document.write(new TextDecoder().decode(plain));document.close();
  }catch{startGuest();}
})();
</script>
`;
const guest=original
  .replace(/<!-- owner-only:start -->[\s\S]*?<!-- owner-only:end -->\s*/g,'')
  .replace('<html lang="ru">','<html lang="ru" data-access="guest">')
  .replace('id="homeScreen" class="portal-screen" hidden','id="homeScreen" class="portal-screen"')
  .replace('Справочник и база зельеварения HPWF','Справочник и инструменты зельеварения HPWF')
  .replace('>Связаться со мной</a><span aria-hidden="true">·</span>','>Связаться со мной</a>')
  .replace(/<script src="([^"]+)" defer><\/script>/g,'<script type="application/x-hpwf-guest" data-guest-src="$1"></script>')
  .replace('<head>',`<head>
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex,nofollow,noarchive">
  <script>if(/^[a-f0-9]{64}$/.test(new URLSearchParams(location.hash.slice(1)).get('access')||''))document.documentElement.style.visibility='hidden';</script>`)
  .replace('</body>',loader+'</body>');
fs.writeFileSync(path.join(site,'index.html'),guest.trimEnd()+'\n');
console.log(JSON.stringify({payloadName,encryptedBytes:encrypted.length}));
