'use strict';
// Optional GitHub Pages build. No messages leave the visitor's browser.
const webModel=(()=>{
  const enabled=document.documentElement.dataset.webAi==='true';
  const name='Qwen3.5 · 0.8B';
  const version='bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517';
  const cacheName='lvjian-model-'+version.slice(0,12);
  const preference='lvjian.browser-ai.'+version.slice(0,12);
  const file=key=>new URL('./ai/'+key,document.baseURI).href;
  const supported=enabled && window.isSecureContext && typeof WebAssembly!=='undefined' && !!globalThis.crypto?.subtle && typeof Worker!=='undefined';
  let model=null;
  let saved=false;
  try {saved=supported && localStorage.getItem(preference)==='yes';} catch {}
  function remember(on) {
    saved=on;
    try {
      if(on) localStorage.setItem(preference,'yes');
      else localStorage.removeItem(preference);
    } catch {}
  }
  const hex=buffer=>Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,'0')).join('');
  const abortIfNeeded=signal=>{if(signal.aborted) throw new DOMException('已取消','AbortError');};
  async function checkedFetch(url,signal) {
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,120000);
    try {
      abortIfNeeded(signal);
      const response=await fetch(url,{signal:controller.signal,credentials:'omit',redirect:'error'});
      if(!response.ok) throw Error('HTTP '+response.status);
      return await response.arrayBuffer();
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
    }
  }
  // OPFS keeps each validated part as a real file. A cache eviction, a private
  // window or a failed write must not mark an incomplete download as ready.
  async function openCache(){
    try {
      const root=await navigator.storage.getDirectory();
      return await root.getDirectoryHandle(cacheName,{create:true});
    } catch {return null;}
  }
  async function verify(buffer,entry) {
    return buffer.byteLength===entry.bytes && hex(await crypto.subtle.digest('SHA-256',buffer))===entry.hash;
  }
  async function shard(entry,cache,signal,offline) {
    if(!/^[a-f0-9]{64}$/.test(entry.hash)) throw Error('文件校验信息不正确');
    const url=file(entry.hash+'.bin');
    if (cache) {
      try {
        const handle=await cache.getFileHandle(entry.hash);
        const blob=await handle.getFile();
        if(await verify(await blob.arrayBuffer(),entry))return {blob, cached:true};
      } catch {}
    }
    if (offline) throw Error('请重新启用模型以补全文件');
    for(let turn=0;turn<3;turn++){
      try{
        const bytes=await checkedFetch(url,signal);
        if(!await verify(bytes,entry)) throw Error('文件不完整');
        if(cache) {
          let writer;
          try {
            const handle=await cache.getFileHandle(entry.hash,{create:true});
            writer=await handle.createWritable();
            await writer.write(bytes);
            await writer.close();
            const file=await handle.getFile();
            if (file.size===entry.bytes) return {blob:file,cached:true};
          } catch {try {await writer?.abort();}catch{}}
        }
        return {blob:new Blob([bytes]),cached:false};
      }catch(error) {
        if(signal.aborted||turn===2) throw error;
        await new Promise(resolve=>setTimeout(resolve,600*(turn+1)));
      }
    }
  }
  async function weights(signal,onProgress,offline) {
    const cache=await openCache();
    const data=JSON.parse(new TextDecoder().decode(await checkedFetch(file('model.json'),signal)));
    if(data.sha256!==version || data.size!==532517120 || data.chunks.length!==32)
      throw Error('模型版本发生变化，请刷新网页');
    const chunks=[];
    let next=0,loaded=0,cached=!!cache;
    const load=async()=>{
      while(next<data.chunks.length) {
        abortIfNeeded(signal);
        const i=next++;
        const part=await shard(data.chunks[i],cache,signal,offline);
        chunks[i]=part.blob;
        cached=cached&&part.cached;
        loaded+=part.blob.size;
        onProgress(loaded,data.size);
      }
    };
    await Promise.all([load(),load(),load()]);
    const blob=new Blob(chunks,{type:'application/octet-stream'});
    if(blob.size!==data.size) throw Error('模型文件不完整');
    return {blob,cached};
  }
  async function start(signal,onProgress,{offline=false,cpu=false}={}) {
    if(model) return;
    if(!supported) throw Error('浏览器暂不支持');
    const {Wllama}=await import('./ai/runtime.js');
    const {blob,cached}=await weights(signal,onProgress,offline);
    abortIfNeeded(signal);
    onProgress(blob.size,blob.size,'正在加载模型');
    const gpu=!!navigator.gpu && !cpu && typeof WebAssembly.Suspending==='function';
    for(const accelerated of gpu?[true,false]:[false]) {
      abortIfNeeded(signal);
      const silent=()=>{};
      const engine=new Wllama({default:file('runtime.wasm')},{suppressNativeLog:true,
        logger:{log:silent,debug:silent,warn:silent,error:silent}});
      engine.setCompat({wasm:file('compat.wasm')});
      try {
        await engine.loadModel([blob],{n_ctx:3072,n_batch:128,n_ubatch:128,n_threads:1,n_gpu_layers:accelerated?99:0,warmup:false});
        abortIfNeeded(signal);
        model=engine;
        remember(cached);
        return;
      } catch(error) {
        try {await engine.exit();}catch{}
        if(!accelerated||signal.aborted)throw error;
        onProgress(blob.size,blob.size,'改用 CPU 加载');
      }
    }
  }
  async function unload(clear=false){
    remember(false);
    const old=model;
    model=null;
    if(old) try {await old.exit();}catch{}
    if(clear) {
      try {await (await navigator.storage.getDirectory()).removeEntry(cacheName,{recursive:true});}
      catch(err) {if(err.name!=='NotFoundError')throw err;}
    }
  }

  // Resolve explicit references to numbered choices before asking the small model to write a new passage.
  function chosenName(q,previous) {
    const index=q.match(/第([一二三四五六七八九1-9])(?:个|种|条|项|组|句|套)(?:名称|名字|方案|标题|建议|创意)?/);
    if(!index||!previous || !/名字|名称|起名|取名|命名|标题|起个|取个/.test(previous.q))return '';
    const i=Number(index[1])||'一二三四五六七八九'.indexOf(index[1])+1;
    const rows=Array.from(previous.a.matchAll(/(?:^|\n)\s*(\d+)[、.．)）]\s*([^：:（(，,。\n—]{1,35})/g));
    const numbered=rows.find(r=>Number(r[1])===i)?.[2];
    const quoted=Array.from(previous.a.matchAll(/[「“《【]([^」”》】\n]{1,25})[」”》】]/g),r=>r[1]);
    return (numbered||quoted[i-1]||'').replace(/[《》「」【】“”*"]/g,'').trim();
  }
  // Keep the current question separate from case notes. Do not prime the model with "not found" boilerplate.
  function messages({q,history,role,focus,reference,local,intent,brief}) {
    const system='你是绿建大师，友善的建筑设计助教。可以借鉴'+role+'的设计视角，关注'+focus+'。你不是本人。直接用简明中文回答最后一条消息。尊重用户已说的条件，追问时给出新解释。不要虚构数字、报价、引语和项目事实，不声称看过图片或网页。用户没要求长文时控制在150字以内。用纯文本。';
    const chosen=chosenName(q,history.at(-1));
    if(chosen) {
      const query=q.replace(/第[一二三四五六七八九1-9](?:个|种|条|项|组|句|套)(?:名称|名字|方案|标题|建议|创意)?/,'「'+chosen+'」');
      return [{role:'system',content:'根据要求写中文文案，仅输出正文。完整保留指定名称。'},
        {role:'user',content:query+'必须包含「'+chosen+'」。'}];
    }
    if(intent==='creative'&&/起名|名字|名称|取名|命名|起个|取个/.test(q)&&!/邀请|改成|换个|翻译/.test(q)){
      return [{role:'system',content:'你擅长中文命名。严格按数量提供候选名，每行一个，使用数字编号和句点，每个名字不超过八个字，根据要求简短解释。'},
        {role:'user',content:(brief?'背景：'+brief+'\n':'')+q}];
    }
    if(intent==='creative' && /诗|故事/.test(q)&&!/上面|刚才|前面|这个|接着|继续|改写|用它|同样/.test(q)) {
      return [{role:'system',content:'用中文直接写作品，按用户要求的行数换行，省略开头说明和标题。'},{role:'user',content:q}];
    }
    const list=[{role:'system',content:system}];
    let limit=900;
    const past=[];
    for (const turn of history.slice(-4).reverse()) {
      const ask=turn.q.slice(0,220), reply=turn.a.slice(0,280);
      if(limit<ask.length+reply.length) break;
      past.unshift({role:'user',content:ask},{role:'assistant',content:reply});
      limit-=ask.length+reply.length;
    }
    list.push(...past);
    const context=[];
    if(brief) context.push('用户已给出的项目条件：'+brief);
    if(reference.length && !['unmatched','creative'].includes(intent))
      context.push('资料摘录：'+reference.slice(0,2).map(r=>r.name+'，'+r.city+'。'+r.design+' '+r.strategy).join('\n').slice(0,400));
    if(intent==='review') context.push('按人工勾选得出的核查情况：'+local.slice(0,350));
    if(intent==='advice'||intent==='brief') context.push('可选建议：'+local.split('\n\n参考案例')[0].slice(0,240));
    const prompt=context.length?context.join('\n')+'\n\n请回答这个问题：'+q:q;
    list.push({role:'user',content:prompt});
    return list;
  }
  const clean=text=>text.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi,'').replace(/\*\*/g,'').replace(/^#{1,5}\s+/gm,'').trim();
  async function generate(payload,signal,onText) {
    if(!model) await start(signal,()=>{},{offline:true});
    abortIfNeeded(signal);
    let text='',last=0;
    await model.createChatCompletion({
      messages:messages(payload),stream:true,cache_prompt:true,abortSignal:signal,
      temperature:payload.intent==='creative'?0.75:0.35,top_p:0.86,repeat_penalty:1.08,
      max_tokens:payload.intent==='creative'?380:280,chat_template_kwargs:{enable_thinking:false},
      onData:chunk=>{
        if(signal.aborted) return;
        const next=chunk.choices?.[0]?.delta?.content;
        if(!next)return;
        text+=next;
        if(performance.now()-last>65){onText(clean(text));last=performance.now();}
      }
    });
    abortIfNeeded(signal);
    let answer=clean(text);
    const chosen=chosenName(payload.q,payload.history.at(-1));
    const limit=payload.q.match(/(?:不超过|限制在|最多|控制在)(\d{1,4}|二十|三十|四十|五十|一百)个?字/);
    const max=limit&&(Number(limit[1])||({二十:20,三十:30,四十:40,五十:50,一百:100})[limit[1]]);
    if(chosen && !answer.includes(chosen) && /文案|邀请|邀约|标题|宣传|口号/.test(payload.q))
      answer='「'+chosen+'」'+answer;
    if(max&&max>=10&&answer.length>max){
      const snippet=answer.slice(0,max-1);
      const stop=Math.max(...['，','。','！','、','：','？','\n'].map(c=>snippet.lastIndexOf(c)));
      answer=stop>max*0.5?snippet.slice(0,stop)+'。':snippet+'…';
    }
    const poem=payload.q.match(/([一二三四五六七八九十]|\d{1,2})行.{0,4}诗/);
    if(poem){
      const count=Number(poem[1])||'一二三四五六七八九十'.indexOf(poem[1])+1;
      const lines=answer.split('\n').map(s=>s.replace(/^\s*[-*]\s*/,'').trim()).filter(s=>s&&!/[：:]$/.test(s));
      if(lines.length>=count)answer=lines.slice(0,count).join('\n');
    }
    if(!answer)throw Error('未生成回答');
    return answer;
  }
  return {enabled,supported,name,start,unload,generate,remember,get saved(){return saved;},get ready(){return !!model;}};
})();
