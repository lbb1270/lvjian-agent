'use strict';
// Node 22+, no install step. Build only public browser assets, never conversation history or credentials.
const fs=require('node:fs');
const fsp=fs.promises;
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {pipeline}=require('node:stream/promises');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'_site');
const cache=path.join(root,'.pages-cache');
const version='4.1.0';
const model='https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/Qwen3.5-0.8B-Q4_K_M.gguf?download=true';
const modelHash='bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517';
const partBytes=16*1024*1024;
const publicFiles=['index.html','style.css','data.js','roles.js','notes.js','archive.js','dialogue.js','web-model.js','app.js'];

async function digest(file,algorithm='sha256') {
  const hash=createHash(algorithm);
  for await(const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest(algorithm==='sha512'?'base64':'hex');
}

async function download(file,url,expected,algorithm) {
  const dest=path.join(cache,file);
  if(fs.existsSync(dest) && await digest(dest,algorithm)===expected) return dest;
  for(let attempt=0;attempt<3;attempt++){
    try{
      console.log('Downloading '+file);
      const response=await fetch(url,{signal:AbortSignal.timeout(600000)});
      if(!response.ok) throw Error('HTTP '+response.status);
      const tmp=dest+'.part';
      await pipeline(response.body,fs.createWriteStream(tmp));
      if(await digest(tmp,algorithm)!==expected) throw Error('Unexpected checksum for '+file);
      await fsp.rename(tmp,dest);
      return dest;
    } catch(error) {
      if(attempt===2) throw error;
      console.warn(file+' download will retry',error.message);
      await new Promise(resolve=>setTimeout(resolve,2000*(attempt+1)));
    }
  }
}

async function wasm(dir) {
  const [runtime,compat,license,modelLicense]=await Promise.all([
    download('wllama.tgz','https://registry.npmjs.org/@wllama/wllama/-/wllama-'+version+'.tgz','xth8DsL5/pxqZXf48TiY7Y+kRz/mmpxe8DMwuxeid8Mbzj5NoymuLVk4NpAlHxg2R8eD3bcFJv/IIVqGlF8HxQ==','sha512'),
    download('compat.tgz','https://registry.npmjs.org/@wllama/wllama-compat/-/wllama-compat-'+version+'.tgz','GeFY0QcMf96UJowP1vXGGT5Les1ImEKfZLTvu8lqB5BXjckXxW1F4DmuG4iV7tERR+UZ257cHqCjnt13wvGIAw==','sha512'),
    download('llama-license.txt','https://raw.githubusercontent.com/ggml-org/llama.cpp/08c00f2/LICENSE','94f29bbed6a22c35b992c5c6ebf0e7c92f13b836b90f36f461c9cf2f0f1d010d'),
    download('model-license.txt','https://huggingface.co/Qwen/Qwen3.5-0.8B/raw/2fc06364715b967f1860aea9cf38778875588b17/LICENSE','bbedc3fda3305820b977265f01b8619d87570a6739de3a5582c3464840f1e57a')
  ]);
  const unpack=(file,item)=>execFileSync('tar',['-xOzf',file,'package/'+item],{maxBuffer:32*1024*1024});
  await fsp.writeFile(path.join(dir,'runtime.js'),unpack(runtime,'esm/index.min.js'));
  await fsp.writeFile(path.join(dir,'runtime.wasm'),unpack(runtime,'esm/wasm/wllama.wasm'));
  await fsp.writeFile(path.join(dir,'compat.wasm'),unpack(compat,'wasm/wllama.wasm'));
  await fsp.writeFile(path.join(dir,'licenses.txt'),[
    'Qwen3.5-0.8B by Alibaba Cloud. Apache-2.0. Q4_K_M quantization by Unsloth.',
    'Source: '+model,
    'Packaged as sequential parts without changing inference weights.',
    await fsp.readFile(modelLicense,'utf8'),
    '@wllama/wllama and @wllama/wllama-compat '+version,
    unpack(runtime,'LICENCE').toString('utf8'),
    'llama.cpp b13358-08c00f2',await fsp.readFile(license,'utf8')
  ].join('\n\n'));
}

async function parts(dir) {
  const source=await download('qwen35.gguf',model,modelHash);
  const file=await fsp.open(source,'r');
  const chunks=[];
  try{
    const size=(await file.stat()).size;
    const buffer=Buffer.alloc(partBytes);
    for(let offset=0;offset<size;offset+=partBytes) {
      const bytes=Math.min(partBytes,size-offset);
      const {bytesRead}=await file.read(buffer,0,bytes,offset);
      if(bytesRead!==bytes) throw Error('Truncated model');
      const slice=buffer.subarray(0,bytes);
      const hash=createHash('sha256').update(slice).digest('hex');
      const name=hash+'.bin';
      await fsp.writeFile(path.join(dir,name),slice);
      chunks.push({hash,bytes});
    }
    await fsp.writeFile(path.join(dir,'model.json'),JSON.stringify({model:'Qwen3.5-0.8B',sha256:modelHash,size,chunks}));
  } finally { await file.close(); }
}

async function build() {
  if(fs.existsSync(output) && (await fsp.readdir(output)).length)
    throw Error('Build into an empty _site directory. Move the previous build out first.');
  const dir=path.join(output,'ai');
  await fsp.mkdir(dir,{recursive:true});
  await fsp.mkdir(cache,{recursive:true});
  for(const name of publicFiles) await fsp.copyFile(path.join(root,'demo',name),path.join(output,name));
  await fsp.cp(path.join(root,'demo','images'),path.join(output,'images'),{
    recursive:true,filter:async src=>{
      const stat=await fsp.lstat(src);
      return stat.isDirectory() || (stat.isFile() && /\.(?:png|jpg|jpeg|webp|svg)$/i.test(src));
    }
  });
  await Promise.all([wasm(dir),parts(dir)]);
  const index=path.join(output,'index.html');
  let html=(await fsp.readFile(index,'utf8')).replace('<html lang="zh-CN">','<html lang="zh-CN" data-web-ai="true">');
  if(!html.includes('data-web-ai="true"')) throw Error('Missing website flag');
  const shell=['index.html','images/desk-icon.svg','images/sample.svg'];
  const portraits=await fsp.readdir(path.join(output,'images','architects'));
  for(const name of portraits.filter(f=>/^[a-z]+\.jpg$/.test(f)).sort())shell.push('images/architects/'+name);
  // Each HTML update must select the matching browser code, even on a cached visit.
  for (const name of publicFiles.filter(file=>/\.(?:js|css)$/.test(file))) {
    const tag=(await digest(path.join(output,name))).slice(0,12);
    if(!html.includes('"'+name+'"'))throw Error('Missing browser asset '+name);
    html=html.replace('"'+name+'"','"'+name+'?v='+tag+'"');
    shell.push(name+'?v='+tag);
  }
  await fsp.writeFile(index,html);
  const worker=await fsp.readFile(path.join(__dirname,'offline-worker.js'),'utf8');
  const versionHash=createHash('sha256').update(html).update(worker);
  for(const file of shell.filter(f=>f.startsWith('images/')))versionHash.update(await digest(path.join(output,file)));
  const release=versionHash.digest('hex').slice(0,16);
  await fsp.writeFile(path.join(output,'sw.js'),'const release='+JSON.stringify(release)+', shell='+JSON.stringify(shell)+';\n'+worker);
  console.log('Built _site with verified Qwen3.5-0.8B weights and runtime.');
}
build().catch(err=>{console.error(err.message);process.exitCode=1});
