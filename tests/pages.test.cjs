'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.join(__dirname,'..');
const file=(name,dir='_site')=>fs.readFileSync(path.join(root,dir,name));
const text=(name,dir)=>file(name,dir).toString();
const index=text('index.html');
const scripts=html=>[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))(?:\?v=([a-f\d]+))?"/g)];
const run=(names,code,env={})=>vm.runInNewContext(names.map(name=>text(name)).join('\n')+'\n'+code,env,{timeout:5000});
const hash=data=>createHash('sha256').update(data).digest('hex').slice(0,12);
test('V2 loads every upstream JS and CSS dependency in order with a matching content hash',()=>{
  const upstream=scripts(text('index.html','demo')).map(m=>m[1]);
  const dependencies=scripts(index);
  assert.deepEqual(dependencies.map(m=>m[1]).filter(name=>name!=='register.js'),upstream);
  for(const [,name,version] of dependencies){
    assert.equal(hash(file(name)),version,name);
    if(name==='register.js')continue;
    if(name==='llm.js'){
      assert.equal(text(name).replace(" && !location.hostname.endsWith('.github.io')",''),text(name,'demo'));
    }else if(name==='app.js'||name==='meeting.js'){
      assert.match(text(name),/ srcset="previews\//);
      assert.equal(text(name).replace(/ srcset="previews\/[^"]+\.webp"/g,''),text(name,'demo'));
    }else assert.equal(text(name),text(name,'demo'));
  }
  assert.equal(text('markdown-it.LICENSE'),text('markdown-it.LICENSE','demo'));
  assert.doesNotMatch(index,/web-model\.js|archive\.js|dialogue\.js/);
  assert.match(text('app.js'),/会议模式/);
  for(const name of ['ai','.git','case-overrides.json','complete-cases.cjs','serve.cjs'])
    assert.ok(!fs.existsSync(path.join(root,'_site',name)));
});
test('The service worker installs the same V2 shell and excludes model endpoints',()=>{
  const manifest=vm.runInNewContext(text('sw.js').split('\n')[0]+';({release,shell,avatars})');
  assert.match(manifest.release,/^[0-9a-f]{16}$/);
  assert.equal(manifest.avatars.length,8);
  for(const asset of [...manifest.shell,...manifest.avatars]){
    assert.ok(file(asset.split('?')[0]).length>0,asset);
    assert.doesNotMatch(asset,/\/?api\/|\/?ai\/|https?:/);
  }
  for(const [,name,version] of scripts(index))assert.ok(manifest.shell.includes(name+'?v='+version));
});
test('All 48 cases, covers and referenced project images match the repository',()=>{
  const rows=run(['data.js'],'Object.values(projects).flat()');
  const assets=new Set();
  assert.equal(rows.length,48);
  for(const row of rows){
    assert.ok(row.name&&row.photo);
    assert.ok(row.gallery.some(a=>a.path===row.photo));
    for(const group of ['gallery','drawings','diagrams','maps'])for(const item of row[group]||[]){
      assert.match(item.path,/^images\/projects\//);
      assert.ok(file(item.path).equals(file(item.path,'demo')),item.path);
      assert.equal(file('previews/'+item.path+'.webp').subarray(8,12).toString(),'WEBP');
      assets.add(item.path);
    }
  }
  assert.equal(assets.size,423);
});
test('Scoring requires verified evidence, handles missing data and applies role-specific weights',()=>{
  const score=run(['knowledge.js','scoring.js'],'evaluateProject');
  const item={value:'80',confirmed:true,proof:'结构清单'};
  const empty=score([{...item,proof:''}],'lv');
  assert.equal(empty.covered,0);
  assert.equal(empty.score,'—');
  const some=score([item,{...item,value:'-2'}],'lv');
  assert.equal(some.items[0].grade,'A · 100');
  assert.equal(some.items[1].grade,'D · 0');
  assert.equal(some.items[0].weight,2);
  assert.ok(some.covered<some.possible);
  assert.equal(score(Array(5).fill({...item,value:'95'}),'fk').coverage,'100%');
});
test('Default Pages launch remains offline and user-configured model connections still work',async()=>{
  const requests=[];
  const ctx={location:{protocol:'https:',hostname:'lbb1270.github.io'},AbortSignal,AbortController,
    URL,setTimeout,clearTimeout,fetch:async (url,options)=>{
      requests.push({url,options});
      return {ok:true,json:async()=>({choices:[{message:{content:'OK'}}]})};
    }};
  const api=run(['llm.js'],'modelRecord=async()=>null;({restoreModel,modelConfig,callModel})',ctx);
  await api.restoreModel();
  assert.equal(api.modelConfig.online,false);
  assert.equal(requests.length,0);
  const answer=await api.callModel({base:'https://example.invalid/v1',model:'test'},'system',[],'test');
  assert.equal(answer,'OK');
  assert.equal(requests.length,1);
  assert.equal(requests[0].url,'https://example.invalid/v1/chat/completions');
  assert.equal(requests[0].options.credentials,'omit');
});
