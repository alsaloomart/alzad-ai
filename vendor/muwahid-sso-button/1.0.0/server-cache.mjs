/** Host-local server helper. Never import into a browser. No auth, tokens, cookies or telemetry.
 * Supply trusted bundled criticalCss and decorationCss. snapshot() is synchronous and stable:
 * a background refresh changes only snapshots returned for LATER page responses.
 */
import {createHash} from 'node:crypto';
const ORIGIN='https://muwahid-integration-docs.ahmadalshaya.chatgpt.site';
const MAX_BYTES=1048576;
const sha=text=>createHash('sha256').update(text).digest('hex');
function validDecoration(css){
  const body=css.replace(/^\/\*(?:(?!\*\/)[\s\S])*\*\/\s*/, '');
  return /^\.mw-signin-v1 \.mw-signin-v1__brand::after\{background-image:url\("data:image\/svg\+xml,[^"\r\n]+"\)\}\s*$/.test(body)
    && !/@import|@font-face|javascript:/i.test(css);
}
export function createMuwahidButtonKit({criticalCss,decorationCss,version='1.0.0',fetcher=globalThis.fetch,now=Date.now,ttlMs=300000,budgetMs=1500}){
  if(typeof criticalCss!=='string'||!validDecoration(decorationCss))throw new TypeError('INVALID_BUNDLED_KIT');
  const geometryHash=sha(criticalCss);
  const shape=css=>css.replace(/base64,[A-Za-z0-9+/=]+/g,'base64,IMAGE').replace(/%23[a-f0-9]{6}/gi,'%23COLOR').replace(/v1\.\d+\.\d+/g,'v1.VERSION');
  const approvedShape=shape(decorationCss);
  const bundled=criticalCss+'\n'+decorationCss;
  const assets=new Map([[sha(bundled),bundled]]);
  let current=Object.freeze({version,id:sha(bundled)});
  let checkedAt=-Infinity,inFlight=null;
  async function boundedText(url,signal){
    const response=await fetcher(url,{signal,redirect:'error',credentials:'omit',headers:{Accept:'text/plain, application/json'}});
    if(!response.ok)throw new Error('ASSET_UNAVAILABLE');
    const advertised=Number(response.headers?.get?.('content-length')||0);
    if(advertised>MAX_BYTES)throw new Error('ASSET_TOO_LARGE');
    if(!response.body?.getReader)throw new Error('STREAM_REQUIRED');
    const reader=response.body.getReader();const decoder=new TextDecoder();let bytes=0,text='';
    try{for(;;){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES)throw new Error('ASSET_TOO_LARGE');text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
    catch(error){void reader.cancel().catch(()=>{});throw error;}
    finally{reader.releaseLock();}
  }
  function refresh(){
    if(inFlight)return inFlight;
    checkedAt=now();
    inFlight=(async()=>{
      const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),budgetMs);
      try{
        const manifest=JSON.parse(await boundedText(ORIGIN+'/sso-button/v1/manifest.json',controller.signal));
        if(!/^1\.\d+\.\d+$/.test(manifest.version)||manifest.geometry_sha256!==geometryHash||!/^[a-f0-9]{64}$/.test(manifest.decoration_sha256))throw new Error('INCOMPATIBLE_KIT');
        const css=await boundedText(ORIGIN+'/sso-button/'+manifest.version+'/button.css',controller.signal);
        if(sha(css)!==manifest.decoration_sha256||!validDecoration(css)||shape(css)!==approvedShape)throw new Error('INVALID_DECORATION');
        const complete=criticalCss+'\n'+css,id=sha(complete);
        assets.set(id,complete);
        while(assets.size>8)assets.delete(assets.keys().next().value);
        current=Object.freeze({version:manifest.version,id});
        return {ok:true,version:current.version};
      }catch{return {ok:false,version:current.version};} // Keep the known-good local snapshot; never gate login.
      finally{controller.abort();clearTimeout(timer);inFlight=null;}
    })();return inFlight;
  }
  function snapshot(){
    const selected=current; // Capture BEFORE initiating a refresh; this page never changes mid-render.
    if(now()-checkedAt>=ttlMs)void refresh();
    return selected;
  }
  function asset(id){return /^[a-f0-9]{64}$/.test(id)?assets.get(id)??null:null;}
  return Object.freeze({snapshot,refresh,asset});
}
