'use strict';

// Build only the runtime files referenced by the upstream demo. Do not publish
// working directories, private settings, Git metadata, or local model files.
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {Script}=require('node:vm');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const demo=path.join(root,'demo');
const output=path.join(root,'_site');
const digest=data=>createHash('sha256').update(data).digest('hex');
const source=name=>fs.readFileSync(path.join(demo,name));
const write=(name,data)=>fs.writeFileSync(path.join(output,name),data);

function build() {
  if(fs.existsSync(output)&&fs.readdirSync(output).length)throw Error('Build into an empty _site directory.');
  fs.mkdirSync(output,{recursive:true});
  let html=source('index.html').toString();
  const shell=['index.html','images/desk-icon.svg','images/sample.svg'];
  const files=[...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(m=>m[1]);
  if(!files.includes('app.js')||!files.includes('meeting.js')||!files.includes('workspace.js')||
     !files.includes('markdown-it.min.js')||!files.includes('project.css'))throw Error('Missing V2 dependencies');
  for(const name of files){
    if(!/^[a-z0-9.-]+\.(?:js|css)$/i.test(name))throw Error('Unexpected dependency '+name);
    let data=source(name);
    if(name==='app.js'||name==='meeting.js'){
      // Only add srcset to small images. The zoom viewer and user files always
      // use the untouched full-resolution src. No changes to the demo tree.
      const previews=/src="(images\/architects\/[^"]+\.jpg|\$\{esc\((?:project\.photo|asset\.path)\)\})"/g;
      data=Buffer.from(data.toString().replace(previews,'$& srcset="previews/$1.webp"'));
    }
    if(name==='llm.js'){
      // GitHub Pages has no server-side /api/config. Keep custom model settings
      // and all model calls intact. Only skip discovery of the shared gateway.
      const guard="if(location.protocol==='https:'){";
      const text=data.toString();
      if(text.split(guard).length!==2||!text.includes("fetch('/api/config'"))throw Error('Check static hosting configuration for llm.js');
      data=Buffer.from(text.replace(guard,"if(location.protocol==='https:' && !location.hostname.endsWith('.github.io')){"));
    }
    if(name.endsWith('.js'))new Script(data.toString(),{filename:name});
    write(name,data);
    const tag=name+'?v='+digest(data).slice(0,12);
    html=html.replace('"'+name+'"','"'+tag+'"');
    shell.push(tag);
  }
  write('markdown-it.LICENSE',source('markdown-it.LICENSE'));
  // Only fetch the classroom handout when a reader asks to download it.
  write('architect-readings.pdf',source('architect-readings.pdf'));
  fs.cpSync(path.join(demo,'images'),path.join(output,'images'),{
    recursive:true,filter:file=>{
      const st=fs.lstatSync(file);
      return st.isDirectory()||(st.isFile()&&/\.(?:jpg|jpeg|png|webp|svg)$/i.test(file));
    }
  });
  write('images/desk-icon.svg',fs.readFileSync(path.join(__dirname,'desk-icon.svg')));
  execFileSync(process.platform==='win32'?'python':'python3',[path.join(__dirname,'previews.py')],{stdio:'inherit'});
  const avatars=fs.readdirSync(path.join(output,'images/architects')).filter(f=>/^[a-z]+\.jpg$/.test(f))
    .sort().map(f=>'previews/images/architects/'+f+'.webp');
  const registration=fs.readFileSync(path.join(__dirname,'register.js'));
  const registerName='register.js?v='+digest(registration).slice(0,12);
  new Script(registration.toString(),{filename:'register.js'});
  write('register.js',registration);
  shell.push(registerName);
  html=html.replace('  <title>',[
    '  <meta name="referrer" content="no-referrer">',
    '  <link rel="icon" type="image/svg+xml" href="images/desk-icon.svg">',
    '  <script defer src="'+registerName+'"></script>',
    '  <title>'
  ].join('\n'));
  if(!html.includes(registerName))throw Error('Cannot add Pages cache registration');
  write('index.html',html);
  const worker=fs.readFileSync(path.join(__dirname,'offline-worker.js'),'utf8');
  const version=createHash('sha256').update(html).update(worker).update(fs.readFileSync(path.join(__dirname,'previews.py')));
  for(const name of [...shell.filter(f=>f.startsWith('images/')),...avatars.map(f=>f.slice('previews/'.length,-'.webp'.length))]){
    version.update(name).update(digest(fs.readFileSync(path.join(output,name))));
  }
  const release=version.digest('hex').slice(0,16);
  const sw='const release='+JSON.stringify(release)+', shell='+JSON.stringify(shell)+', avatars='+JSON.stringify(avatars)+';\n'+worker;
  new Script(sw,{filename:'sw.js'});
  write('sw.js',sw);
  console.log('Built V2 '+release+' with '+files.length+' versioned dependencies and '+avatars.length+' portraits.');
}
build();
