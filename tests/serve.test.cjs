'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {createServer}=require('../demo/serve.cjs');

async function listen(t,server) {
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.close(); server.closeAllConnections();});
  return 'http://127.0.0.1:'+server.address().port;
}
const post=(url,payload,origin=url)=>fetch(url+'/api/chat',{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)
});

test('默认页面只提供离线资源，模型需用户发起请求',async t=>{
  let calls=0;
  const stub=http.createServer((req,res)=>{calls++;res.writeHead(503);res.end();});
  const base=await listen(t,stub);
  const web=await listen(t,createServer({LVJIAN_BASE_URL:base+'/v1'}));
  for (const file of ['/','/notes.js','/archive.js','/dialogue.js','/images/architects/fk.jpg','/images/sample.svg']) {
    const r=await fetch(web+file);
    assert.equal(r.status,200,file);
    await r.arrayBuffer();
  }
  assert.equal(calls,0);
  assert.equal((await fetch(web+'/serve.cjs')).status,404);
  assert.equal((await fetch(web+'/api/model').then(r=>r.json())).model,null);
  assert.equal((await post(web,{})).status,409);
  assert.equal(calls,1);
});
test('兼容服务只接收已选择的模型、文字资料和最近四轮',async t=>{
  const requests=[];
  const stub=http.createServer(async(req,res)=>{
    if(req.url==='/v1/models') return res.end(JSON.stringify({data:[{id:'embed-local'},{id:'sample-chat'}]}));
    let body='';
    req.setEncoding('utf8');
    for await (const part of req) body+=part;
    requests.push({url:req.url,data:JSON.parse(body),authorization:req.headers.authorization});
    res.end(JSON.stringify({choices:[{message:{content:'测试返回'}}]}));
  });
  const base=await listen(t,stub);
  const web=await listen(t,createServer({LVJIAN_BASE_URL:base+'/v1',LVJIAN_API_KEY:'test-only'}));
  const model=await fetch(web+'/api/model').then(r=>r.json());
  assert.deepEqual(model,{model:'sample-chat',host:new URL(base).host});
  const payload={...model,q:'第二个的剖面呢？',role:'凯雷',reference:[{name:'甘多小学'}],drawing:'ignored',
    history:Array.from({length:6},(_,i)=>({q:'问'+i,a:'答'+i}))};
  assert.equal((await post(web,payload,'https://example.org')).status,403);
  assert.equal((await post(web,{...payload,model:'not-selected'})).status,409);
  assert.equal((await post(web,{...payload,host:'changed'})).status,409);
  assert.equal((await post(web,{...payload,q:'a'.repeat(1501)})).status,400);
  assert.equal(requests.length,0);
  const result=await post(web,payload);
  assert.deepEqual(await result.json(),{text:'测试返回'});
  const {url,data,authorization}=requests[0];
  assert.equal(url,'/v1/chat/completions');
  assert.equal(data.model,model.model);
  assert.equal(data.messages.length,10);
  assert.equal(data.messages[1].content,'问2');
  assert.match(data.messages.at(-1).content,/甘多小学/);
  assert.doesNotMatch(JSON.stringify(data),/ignored|test-only/);
  assert.equal(authorization,'Bearer test-only');
});
test('不允许非本机明文接口，上游错误不回传正文',async t=>{
  assert.throws(()=>createServer({LVJIAN_BASE_URL:'http://example.org/v1'}),/HTTPS/);
  const base=await listen(t,http.createServer((req,res)=>{res.writeHead(503);res.end('internal message');}));
  const web=await listen(t,createServer({LVJIAN_MODEL:'test',LVJIAN_BASE_URL:base+'/v1'}));
  const info=await fetch(web+'/api/model').then(r=>r.json());
  const result=await post(web,{...info,q:'如何调整通风？',history:[],reference:[]});
  assert.equal(result.status,502);
  assert.doesNotMatch(await result.text(),/internal message/);
});
