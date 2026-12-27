'use strict';

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const paths = {
  talk:'M20 14a4 4 0 0 1-4 4H9l-5 3V7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4z M8 9h8 M8 13h5',
  library:'M3 4h4v16H3z M9 4h4v16H9z M15 5l3-1 4 15-3 1z',
  audit:'M6 5h12v16H6z M9 3h6v4H9z M9 13l2 2 4-4',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  arrow:'M4 12h16m-6-6 6 6-6 6', up:'M12 20V4m-7 7 7-7 7 7',
  plus:'M12 5v14M5 12h14', close:'M5 5l14 14M19 5 5 19',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  check:'M4 12l5 5L20 6', external:'M14 4h6v6M20 4 9 15M10 5H4v15h15v-6',
  upload:'M4 16v4h16v-4M12 16V4m-5 5 5-5 5 5',
  logo:'M3 21V10L12 3l9 7v11H3Zm5 0V10l4-3 4 3v11m-4 0V11',
  reset:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  spark:'m10 4 2.5 6.5L19 13l-6.5 2.5L10 22l-2.5-6.5L1 13l6.5-2.5L10 4Z M19 2v6M16 5h6',
  image:'M3 4h18v16H3zM3 16l6-6 5 5 3-3 4 4M16 8h.1'
};
const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[key] || paths.plus}"/></svg>`;
const navs = {talk:'对话台',library:'资料库',audit:'方案体检'};
const modes = {idea:'理念问答',review:'方案评图',study:'案例解读'};
const ids = Object.keys(roles);
const storeKey = 'green.v1.5';
try { if (!localStorage.getItem(storeKey)) { const previous = localStorage.getItem('green.v1.4') || localStorage.getItem('green.v1.1'); if (previous) localStorage.setItem(storeKey, previous); } } catch {}
const total = criteria.reduce((count, criterion) => count + criterion.evidence.length, 0);
let saved = {};
try { saved = JSON.parse(localStorage.getItem(storeKey) || '{}') || {}; } catch { saved = {}; }

const savedPage = saved.page === 'metrics' ? 'audit' : saved.page;
let page = ['talk','library','audit'].includes(savedPage) ? savedPage : 'talk';
let mode = ['idea','review','study'].includes(saved.mode) ? saved.mode : 'idea';
let who = ids.includes(saved.who) ? saved.who : 'lv';
const chosen = Object.fromEntries(ids.map(key => [key, projects[key][saved.chosen?.[key]] ? Number(saved.chosen[key]) : 0]));
let threads = saved.threads || {};
let drafts = saved.drafts || {};
let studyUrls = saved.studyUrls || {};
let studyUrl = studyUrls[who] || '';
let historyThread = '';
let selectedTurn = null;
let returnToTalk = null;
const starts = saved.starts || {};
let modelInfo = null;
let useModel = null;
let preparing = null;
// A cached writing model is never needed to start or resume a site lookup.
let webActive = false;
const engineLabel=()=>webActive?'AI 对话':useModel?'模型辅助':webModel.enabled?'站内问答':'本地检索';
const officialPage='https://lbb1270.github.io/lvjian-agent/';
let pending = null;
let evidence = criteria.map((criterion, index) => criterion.evidence.map((_, item) => Boolean(saved.evidence?.[index]?.[item])));
let drawing = '';
let filename = '';
let sample = false;
let timer;

const role = () => roles[who];
const work = () => projects[who][chosen[who]];
const kind = () => page === 'library' ? 'study' : mode;
const thread = () => `${who}:${kind()}:${kind() === 'study' ? (page === 'talk' ? studyUrl.trim() : work().id) : ''}`;
function messages(key=thread()) {
  const list = threads[key] || [];
  const end = selectedTurn !== null && historyThread === key ? selectedTurn+1 : list.length;
  const start = end <= (starts[key] || 0) && selectedTurn !== null ? 0 : (starts[key] || 0);
  const current = list.slice(start,end);
  let boundary=current.length-1;
  while (boundary>0&&!current[boundary].fresh) boundary--;
  return current.slice(Math.max(0,boundary,current.length-6));
}
const historyItems = () => {
  const prefix = `${who}:${kind()}:`;
  return Object.entries(threads).filter(([key,list]) => {
    if (!key.startsWith(prefix) || !list?.length) return false;
    return kind() !== 'study' || (page === 'talk' ? key === thread() : key === `${who}:study:${work().id}`);
  }).flatMap(([key,list]) => list.map((item,index) => ({key,index,...item}))).reverse();
};
const doneCount = list => list.filter(Boolean).length;
const evidenceCount = () => evidence.reduce((count, list) => count + doneCount(list), 0);
const criteriaDone = index => evidence[index].every(Boolean);
const missingItems = () => criteria.flatMap((criterion, index) => criterion.evidence
  .map((text, item) => evidence[index][item] ? null : {title:criterion.title, item:text})
  .filter(Boolean));

function migrateLegacy(){
  if (saved.migratedFromV1) return;
  let legacy = [];
  try { legacy = JSON.parse(localStorage.getItem('green.v1') || '[]') || []; } catch { legacy = []; }
  if (Array.isArray(legacy) && legacy.length) {
    const target = 'lv:idea:';
    threads[target] = threads[target] || [];
    legacy.slice().reverse().forEach(record => {
      if (record.q && record.a) threads[target].push({q:record.q, a:record.a, time:record.time || 'V1.0 记录'});
    });
  }
  saved.migratedFromV1 = true;
}
function persist(){
  studyUrls[who] = studyUrl;
  try { localStorage.setItem(storeKey, JSON.stringify({page,mode,who,chosen,threads,drafts,studyUrls,evidence,starts,migratedFromV1:true})); }
  catch { toast('本地存储不可用，请在关闭前导出对话。'); }
}
function toast(text){
  const notice = $('#notice');
  notice.textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { notice.textContent = ''; }, 2900);
}
function now(){ return new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date()); }
function act(key,text,cls='btn',extra=''){ return `<button class="${cls}" data-act="${esc(key)}" ${extra}>${text}</button>`; }
function out(url,name){ return `<a class="link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ${icon('external')}</a>`; }

function sidebar(){
  return `<div class="brand">${icon('logo')}<div class="brand-text"><b>绿建大师</b><small class="mono">DESIGN DESK</small></div></div>
  <nav>${Object.entries(navs).map(([key,label],index) => act(`page:${key}`,`${icon(key)}<span class="nav-label">${label}</span><span class="nav-index mono">0${index + 1}</span>`,`nav${page === key ? ' active' : ''}`,page === key ? 'aria-current="page"' : '')).join('')}</nav>
  <div class="foot"><span class="dot"></span><div><b>${webModel.enabled?'网页工作台':useModel?'模型辅助':'离线工作台'}</b><small class="mono">v1.7</small></div></div>`;
}
function whoCards(cls=''){
  return `<div class="who-grid ${cls}">${ids.map(key => `<button class="who-card" data-act="who:${key}" aria-pressed="${who === key}">
    <span class="who-photo"><img src="images/architects/${key}.jpg" alt="${esc(roles[key].name)}">${who === key ? `<span class="who-check">${icon('check')}</span>` : ''}</span>
    <span class="who-name">${esc(roles[key].name)}</span>
    <span class="who-focus">${esc(roles[key].focus)}</span>
  </button>`).join('')}</div>`;
}
function tags(project){ return `<div class="tagline">${project.tags.split('、').map(tag => `<span class="tag">${esc(tag)}</span>`).join('')}</div>`; }

function assetSection(project, group, heading) {
  const cards = (project[group] || []).map((asset, index) => {
    if (!asset.path || (group === 'gallery' && asset.path === project.photo)) return '';
    const title = esc(asset.title);
    const source = asset.url ? out(asset.url, asset.source || '来源') : esc(asset.source);
    return `<article class="asset-card">
      <button data-act="zoom-asset:${project.id}:${group}:${index}" class="asset-preview" aria-label="放大${title}">
        <img src="${esc(asset.path)}" alt="${title}" loading="lazy">
      </button>
      <strong>${title}</strong>
      <small>${asset.credit && asset.credit !== asset.source ? esc(asset.credit) + ' · ' : ''}${source}</small>
    </article>`;
  }).join('');
  if (!cards) return '';
  return `<section class="case-assets case-${group}"><h3>${esc(heading)}</h3><div class="asset-grid">${cards}</div></section>`;
}

function drawingSummary(project) {
  if (project.drawings?.length) return `图纸 ${project.drawings.length} 张`;
  return project.diagrams?.length ? '原理示意' : '';
}

function photo(project) {
  const main = project.gallery?.find(asset => asset.path === project.photo);
  const cover = project.photo
    ? act(`zoom:${project.id}`, `<img src="${esc(project.photo)}" alt="${esc(project.name)}"><span class="zoom">${icon('expand')} 放大</span>`, 'cover', 'aria-label="放大项目图片"')
    : out(project.url, '查看项目来源');
  const drawings = assetSection(project, 'drawings', project.drawingLabel || '项目图纸');
  const gap = drawings ? '' : `<p class="drawing-gap">原始图纸暂缺 · ${out(project.url, '查看项目档案')}</p>`;
  const jump = drawingSummary(project);
  return `<div class="asset-actions">
      ${returnToTalk?act('back-to-talk',icon('talk')+'返回对话','btn'):''}
      ${jump ? act('jump:' + (drawings ? 'drawings' : 'diagrams'), '查看' + jump + ' ↓', 'btn') : ''}
      ${act('jump:projects', '返回作品列表 ↑', 'link')}
    </div>
    ${cover}
    <div class="byline"><span>${esc(main?.credit || project.credit)}</span>${out(main?.url || project.url, main?.source || project.source)}</div>
    ${assetSection(project, 'gallery', '项目现场与效果图')}
    ${drawings}
    ${assetSection(project, 'maps', '参观导览')}
    ${assetSection(project, 'diagrams', '设计原理示意')}
    ${gap}`;
}

function gallery() {
  const cards = projects[who].map((project, index) => {
    const thumb = project.photo ? `<img src="${esc(project.photo)}" alt="">` : '<span class="missing-thumb">主图暂缺</span>';
    const summary = drawingSummary(project);
    const selected = chosen[who] === index;
    return act(`pick:${index}`, `<div class="project-image">${thumb}
      <span class="project-index mono">0${index + 1}</span>
      <span class="project-mark">${selected ? icon('check') : ''}</span>
      ${summary ? `<span class="asset-count">${summary}</span>` : ''}
    </div><strong>${esc(project.name)}</strong><small>${esc(project.city)} · ${esc(project.year)}</small>`, 'project', `aria-pressed="${selected}"`);
  }).join('');
  return `<div class="gallery">${cards}</div>`;
}

function jumpToCasePart(part) {
  const selectors = { projects: '.gallery', detail: '.detail', drawings: '.case-drawings', diagrams: '.case-diagrams' };
  const target = $(selectors[part]);
  if (!target) return;
  target.scrollIntoView({ block: 'start' });
  (target.querySelector('[aria-pressed="true"]') || target.querySelector('button'))?.focus({ preventScroll: true });
}

function detail(project,head=true){ const sections=[['设计说明',project.design||project.intro],['设计理念',project.concept],['绿建思维',project.green],['场地处理',project.site],['技术路径',project.technical]].filter(([,text])=>text); return `<article class="detail">${head ? `<div class="eyebrow">${esc(project.type)} · ${esc(project.city)} · ${esc(project.year)}</div><h2>${esc(project.name)}</h2>` : ''}${photo(project)}${tags(project)}<div class="case-depth">${sections.map(([title,text])=>`<section><h3>${esc(title)}</h3><p class="copy">${esc(text)}</p></section>`).join('')}<details><summary>设计策略与应用练习</summary><p class="copy"><b>策略</b> ${esc(project.strategy)}</p><p class="copy"><b>练习</b> ${esc(project.action)}</p></details></div><div class="source-box"><span>资料来源</span>${out(project.url,project.source)}</div></article>`; }

function planPanel(){
  return `<section class="plan-panel">
    <div class="plan-head"><div><span class="eyebrow">UPLOAD / PLAN</span><h2>方案图纸</h2></div>${drawing ? act('remove',icon('close')+'移除图纸','btn ghost') : ''}</div>
    <div class="plan">${drawing ? act('zoom:plan',`<img src="${esc(drawing)}" alt="放大方案图纸">`,'planView') : `<div class="plan-empty">${icon('upload')}<h3>添加一张平面图或剖面图</h3><p>JPG、PNG 或 WebP · 最大 12 MB</p></div>`}</div>
    <div class="plan-actions">${act('upload',icon('plus')+(drawing ? '更换图纸' : '选择图纸'),'btn')}${act('sample','使用示例方案','btn')}<span class="small file">${esc(filename)}</span></div>
    <p class="fine">图纸只在本机预览，不自动识图。下面的证据需要你在图上确认真实存在后再勾选。</p>
  </section>`;
}
function ledger(){
  return `<section class="ledger">
    <div class="ledger-head"><div><span class="eyebrow">CHECKLIST / 05</span><h2>证据台账</h2><p class="fine">每项都要能在图纸上指出具体位置，勾选的是“已经画出来”，不是“打算做”。</p></div><div class="ledger-count"><b>${evidenceCount()}</b><span>/ ${total} 项已标注</span></div></div>
    <div class="ledger-list">${criteria.map((criterion,index) => {
      const done = doneCount(evidence[index]);
      return `<article class="criterion${done === criterion.evidence.length ? ' done' : ''}">
        <header><span class="index mono">0${index + 1}</span><div class="criterion-title"><h3>${esc(criterion.title)}</h3><small>${esc(criterion.hint)}</small></div><span class="criterion-state">${done} / ${criterion.evidence.length}</span></header>
        <div class="checks">${criterion.evidence.map((item,itemIndex) => `<button class="check" role="checkbox" aria-checked="${evidence[index][itemIndex]}" data-act="check:${index}:${itemIndex}"><span class="box">${evidence[index][itemIndex] ? icon('check') : ''}</span><span>${esc(item)}</span></button>`).join('')}</div>
      </article>`;
    }).join('')}</div>
  </section>`;
}
function stateOf(index){
  const done = doneCount(evidence[index]);
  const size = criteria[index].evidence.length;
  if (done === size) return {cls:'ready', label:'已齐备'};
  if (done) return {cls:'part', label:`待补 ${size - done} 项`};
  return {cls:'none', label:'未标注'};
}
function probeList(){
  const list = criteria.map((criterion,index) => evidence[index].some(value => !value) ? criterion : null).filter(Boolean);
  return (list.length ? list : [{title:'复核', probe:role().review}]).slice(0,2);
}
function auditStatus(){
  return `<section class="audit audit-status">
    <div class="audit-head"><div><span class="eyebrow">AUDIT / RESULT</span><h2>核查结果</h2></div><div class="audit-count"><b>${evidenceCount()}</b><span>/ ${total} 项证据已标注</span></div></div>
    <div class="status-grid">${criteria.map((criterion,index) => { const state = stateOf(index); return `<div class="status ${state.cls}"><span class="mono">0${index + 1}</span><strong>${esc(criterion.title)}</strong><small>${state.label}</small></div>`; }).join('')}</div>
  </section>`;
}
function auditActions(){
  const missing = missingItems();
  return `<section class="audit audit-actions">
    <div class="audit-cols">
      <div class="tasks">
        <h3>下一步动作</h3>
        ${missing.length ? `<ol>${missing.slice(0,6).map(item => `<li><span class="mono">${esc(item.title)}</span><p>${esc(item.item)}</p></li>`).join('')}</ol>${missing.length > 6 ? `<p class="fine">还有 ${missing.length - 6} 项，在上方台账中继续核对。</p>` : ''}` : `<p>五项证据都有对应标注。接下来把关键构造画到 1:20，标注材料、连接方式与更换顺序，再核对实际工况。</p><p class="fine">已完成不代表通过审查，仍需结构、节能与消防专业复核。</p>`}
      </div>
      <div class="probes">
        <h3>${esc(role().name)}会追问</h3>
        ${probeList().map(probe => `<blockquote class="probe"><span class="mono">${esc(probe.title)}</span><p>${esc(probe.probe)}</p></blockquote>`).join('')}
        <p class="probe-role"><b>检查角度</b>${esc(role().review)}</p>
      </div>
    </div>
    <p class="fine">仅用于设计讨论与课堂自评，不代表能耗模拟、规范审查或绿色建筑认证。</p>
  </section>`;
}
function promptList(){
  if (kind()==='review') return ['我该先补哪一项证据？','怎样在平面图上标出保留结构？','夏季通风还缺哪些证据？'];
  if (page==='library') return ['这个案例的绿色策略是什么？','这个案例有哪些图纸？','哪些做法适合用在我的方案里？'];
  if (mode==='study') return ['比较波尔多与普雷特的扩建做法','关西机场的弧形屋顶如何引导气流？','甘多小学的剖面图'];
  return [role().name+'的设计原则有哪些？','哪座建筑借鉴了白蚁丘的通风原理？','比较甘多小学和绍尔格中学的降温做法'];
}
function emptyChat(){
  return `<section class="empty-chat">
    <div class="empty-head"><img class="empty-photo" src="images/architects/${who}.jpg" alt="${esc(role().name)}"><div class="empty-text"><span class="eyebrow">READY / ${esc(role().en)}</span><h2>${esc(role().name)}已就位</h2><p>${esc(role().bio)}</p></div></div>
    <div class="suggestions">${promptList().map(question => act(`ask:${question}`,`<span>${esc(question)}</span>${icon('arrow')}`,'suggest')).join('')}</div>
  </section>`;
}
function historyPanel(){
  const items = historyItems();
  return `<section class="history-panel"><div class="section"><div><span class="eyebrow">CONVERSATION HISTORY</span><h2>历史问答</h2></div></div>${items.length ? `<div class="history-list">${items.map(item => act(`history:${encodeURIComponent(item.key)}:${item.index}`,`<span>${esc(item.q)}</span><small>${esc(item.time || '')}</small>`,'history-item',historyThread === item.key && selectedTurn === item.index ? 'aria-current="true"' : '')).join('')}</div>` : '<p class="fine">当前还没有历史问答。</p>'}</section>`;
}
function noteSources(item){
  return (item.sources||[]).map(dialogue.source).filter(Boolean);
}
function answerAuthor(item){
  if(item.engine!=='站内问答')return who;
  const references=new Set([...(item.sources||[]).map(s=>s.key),...(item.refs||[]).map(id=>ids.find(k=>projects[k].some(p=>p.id===id)))].filter(key=>roles[key]));
  if(references.size===1)return [...references][0];
  if(references.size>1||item.intent==='archive'||item.intent==='guide')return null;
  return roles[item.context?.author]?item.context.author:who;
}
function replyLinks(item) {
  const excerpts=noteSources(item);
  const notes=excerpts.length?`<details class="excerpt"><summary>查阅站内依据 · ${excerpts.length} 条</summary>${excerpts.map(row=>
    `<section><strong>${esc(row.name)} / ${esc(row.section)}</strong><p>${esc(row.text)}</p></section>`).join('')}</details>`:'';
  const sources=(item.refs || []).map(id=>{
    const project=dialogue.lookup(id);
    if (!project) return '';
    return `<div class="citation">${act('case:'+id,icon('library')+esc(project.name),'case-link')}${out(project.url,'出处')}</div>`;
  }).join('');
  const images=(item.images || []).map(({id,group,i})=>{
    const asset=dialogue.lookup(id)?.[group]?.[i];
    if (!asset?.path) return '';
    const title=(group==='diagrams'?'原理示意 · ':'')+asset.title;
    return act(`zoom-asset:${id}:${group}:${i}`,`<img loading="lazy" src="${esc(asset.path)}" alt=""><span>${esc(title)}</span>${icon('expand')}`,'chat-figure');
  }).join('');
  return notes+(images?`<div class="chat-figures">${images}</div>`:'')+(sources?`<div class="citations">${sources}</div>`:'');
}
function chatLog() {
  const list=messages();
  const waiting=pending?.key===thread();
  if (!list.length&&!waiting) return emptyChat();
  const last=list.at(-1);
  const turns=list.map(item=>{
    const author=answerAuthor(item);
    const picture=author?'images/architects/'+author+'.jpg':'images/desk-icon.svg';
    return `<article class="message">
    <div class="question">${esc(item.q)}</div>
    <div class="reply"><img class="reply-photo" src="${picture}" alt="">
      <div class="reply-body"><span class="reply-label">${esc(author?roles[author].name:'绿建大师')} · ${esc(item.engine||'本地资料')}</span>
      <p>${esc(item.a)}</p>${replyLinks(item)}<small>${esc(item.time)}</small></div>
    </div></article>`;
  }).join('');
  const retry=webModel.supported&&!webActive&&last?.intent==='creative';
  const next=waiting?`<article class="message"><div class="question">${esc(pending.q)}</div>
      <div class="reply"><img class="reply-photo" src="images/architects/${who}.jpg" alt=""><div class="reply-body">
      <span class="reply-label">${esc(role().name)} · ${esc(engineLabel())}</span>
      <p class="stream" role="status">${esc(pending.text||'正在思考…')}</p>
      <div class="pending">${act('stop','停止生成','link')}</div></div></div></article>`:
    `<div class="follow-ups">${retry?act('retry-ai',icon('spark')+'用 AI 回答这句','follow-up ai-retry'):''}${(last?.suggestions||[]).map(q=>act('ask:'+q,esc(q)+icon('arrow'),'follow-up')).join('')}</div>`;
  return `<section class="turn-panel" aria-label="当前对话"><div class="turn-heading">
    <small>${selectedTurn===null?'最近对话':'正在回看，可接着这条提问'}</small>
    ${selectedTurn!==null?act('latest','返回最新对话','link'):page==='library'&&!waiting?act('new-topic',icon('plus')+'新话题','link'):''}
    </div>${turns}${next}</section>`;
}
function composer(){
  const activeMode = kind();
  const placeholder = activeMode === 'review' ? '描述你的方案，或问一项具体的核查问题…' :
    page==='library' ? '向我提问，或输入另一个项目名进行对照…' :
    messages().length?'继续追问，或输入另一个项目名…':'输入项目、设计难题或场地条件，可自由提问…';
  return `<form class="composer" data-form="chat"><img class="composer-photo" src="images/architects/${who}.jpg" alt=""><div class="composer-main">
    <textarea maxlength="1500" aria-label="输入问题" placeholder="${esc(placeholder)}">${esc(drafts[thread()] || '')}</textarea>
    <div class="composer-bottom"><button class="engine-control" type="button" data-act="engine" aria-label="设置回答方式" ${pending?'disabled':''}>${engineLabel()} ⌄</button><small>Enter 发送　Shift + Enter 换行</small>
    <button class="send" type="submit" ${pending?'disabled':''}>发送 ${icon('arrow')}</button></div></div></form>`;
}
function dock(){ return `<div class="dock">${composer()}<p class="dock-note">${useModel?'模型回答请核对出处 · 不会上传图纸':webActive?'AI 在浏览器中运行 · 重要信息请核对出处':navigator.onLine?'站内问答无需下载模型 · 对话保存在当前浏览器':'离线问答可用 · 仅可查看已缓存的图片'}</p></div>`; }
function topbar(title,sub,tools=''){ return `<header class="bar"><div><h1>${esc(title)}</h1><small>${esc(sub)}</small></div><div class="tools">${tools}</div></header>`; }
function ideaView(){
  const all=Object.values(projects).flat();
  const prompts=[
    ['站内有哪些建筑师？',ids.length+' 组建筑师'],
    ['列出全部案例',all.length+' 个案例'],
    ['站内有几张图纸？',all.reduce((n,p)=>n+p.drawings.length,0)+' 张图纸与分析图']
  ];
  const stats=`<div class="archive-stats" aria-label="浏览站内资料">${prompts.map(([q,s])=>act('ask:'+q,esc(s)+icon('arrow'),'stat')).join('')}</div>`;
  return `<div class="body">${messages().length||pending?.key===thread()?'':`<section class="hero"><div class="eyebrow">${esc(role().focus)}</div><h1>想了解哪座建筑？</h1><p class="lead">可以直接问项目名，也可以描述记得的细节。找到案例后，接着问做法、看图纸，或聊聊你的方案。</p>${stats}</section>`}${chatLog()}</div>`;
}
function studyView(){
  return `<div class="body"><section class="hero compact"><div class="eyebrow">CASE / ${esc(role().en)}</div><h1>解读建筑案例</h1><p class="lead">直接输入项目名或粘贴设计说明，也可以用资料库中的来源网址定位案例。</p></section>
    <form class="url-reader" data-form="study-url"><label for="study-url">案例网址（选填）</label><div class="url-row"><input id="study-url" type="url" placeholder="https://example.com/project" value="${esc(studyUrl)}"><button class="btn" type="submit">${studyUrl?'更新网址':'使用网址'}</button></div>
    <small>不会自动读取外部网页。清空网址并更新，可返回不带网址的讨论。</small></form>${chatLog()}</div>`;
}
function reviewView(){ return `<div class="body"><section class="hero"><div class="eyebrow">EVIDENCE / 05</div><h1>让图纸上的判断逐条成立</h1><p class="lead">上传方案后，逐项勾出你已经在图上标出的证据。这里不打分：只整理还缺什么、下一步画什么，以及 ${esc(role().name)} 会怎么追问。</p></section>${planPanel()}${auditStatus()}${ledger()}${auditActions()}${chatLog()}</div>`; }
function talkDesk(){
  const content = mode === 'idea' ? ideaView() : mode === 'review' ? reviewView() : studyView();
  const fresh=messages().length&&!pending?act('new-topic',icon('plus')+'新话题','btn ghost'):'';
  const picker=act('select-architect',icon('talk')+'换建筑师','btn ghost mobile-picker');
  return `${topbar('对话台','与建筑师一起读图、提问、拆解案例',picker+fresh+act('export',icon('save')+'导出对话','btn ghost'))}
  <div class="modes">${Object.entries(modes).map(([key,label]) => act(`mode:${key}`,`${icon(key === 'idea' ? 'talk' : key === 'review' ? 'image' : 'library')}${label}`,`mode-tab${mode === key ? ' active' : ''}`,mode === key ? 'aria-current="page"' : '')).join('')}</div>
  <div class="flow scroll">${content}</div>${dock()}`;
}
function libraryDesk(){
  return `${topbar('资料库','浏览本地整理的建筑案例',act('select-architect','换建筑师','btn ghost mobile-picker')+out('https://www.gooood.cn/','谷德设计网'))}
  <div class="flow scroll"><div class="body wide">
    <section class="library-intro"><div class="eyebrow">ARCHIVE</div><h1>从作品进入对话</h1><p class="lead">在中央浏览案例详情；建筑师统一在右侧选择。选中作品后，可在下方继续讨论。</p></section>
    <div class="section"><div><h2>${esc(role().name)} · 代表作品</h2><small>点击卡片查看详情</small></div></div>
    ${gallery()}
    <div class="detail-wrap">${detail(work())}</div>
    ${chatLog()}
  </div></div>${dock()}`;
}
function auditDesk(){
  return `${topbar('方案体检','逐项核对图纸证据 · 不打分',act('reset',icon('reset')+'清空勾选','btn ghost'))}
  <div class="flow scroll"><div class="body">
    <section class="hero compact"><div class="eyebrow">SCHEME CHECK / ${esc(role().name)}</div><h1>方案体检档案</h1><p class="lead">勾选你能在图纸上指出位置的证据。结果只列出待补项和建筑师追问，不生成分数、不比较前后得分。</p></section>
    ${planPanel()}${auditStatus()}${ledger()}${auditActions()}
    <div class="audit-cta"><div><strong>带着待补项继续交流</strong><p>回到对话台后，回答会引用当前核查结果。</p></div>${act('mode:review','去对话台追问 '+icon('arrow'),'btn primary')}</div>
  </div></div>`;
}
function contextCard(){
  if (page === 'library') return `<article class="context-card case-card"><span class="eyebrow">正在查看</span>${work().photo ? `<img src="${esc(work().photo)}" alt="">` : `<div class="missing-thumb">\u4e3b\u56fe\u5f85\u6536\u5f55</div>`}<strong>${esc(work().name)}</strong><small>${esc(work().city)} · ${esc(work().year)}</small></article>`;
  if (page === 'audit') return `<article class="context-card"><span class="eyebrow">当前任务</span><strong>方案体检</strong><small>已标注 ${evidenceCount()} / ${total} 项证据</small><p>在中间工作区勾选证据，待补项会列在核查结果里。</p></article>`;
  const hints = {idea:'可以跨建筑师比较案例，也能追问图纸、构造和适用条件。',review:'先勾选图纸证据，再让建筑师追问缺失的部分。',study:'围绕当前案例提问，回答会引用案例策略与可迁移的设计动作。'};
  return `<article class="context-card"><span class="eyebrow">当前模式</span><strong>${esc(modes[mode])}</strong><p>${esc(hints[mode])}</p></article>`;
}
function context(){
  return `<header class="bar"><div><h1 class="bar-title">请选择你要交流的建筑师</h1><small>切换右侧建筑师后，中央内容会同步更新</small></div></header>
  <div class="context-scroll">${whoCards()}
    <article class="context-card profile">
      <img class="profile-photo" src="images/architects/${who}.jpg" alt="${esc(role().name)}">
      <div class="profile-info"><strong>${esc(role().name)}</strong><span class="mono">${esc(role().en)}</span><small>${esc(role().focus)}</small></div>
      <p>${esc(role().bio)}</p>
      ${out(role().url,role().source)}
      <span class="role-tag">模拟角色 · ${engineLabel()}</span>
    </article>
    ${contextCard()}
    ${historyPanel()}
  </div>`;
}
function render(keepScroll=false){
  const current = $('#desk .flow');
  const top = keepScroll && current ? current.scrollTop : 0;
  $('#sidebar').innerHTML = sidebar();
  $('#desk').innerHTML = page === 'talk' ? talkDesk() : page === 'library' ? libraryDesk() : auditDesk();
  $('#context').innerHTML = context();
  const next = $('#desk .flow');
  if (next) next.scrollTop = top;
}
let retryQuestion='';
function webSettings(notice=''){
  const dialog=$('#engine');
  const close=act('close-engine',icon('close'),'viewer-close','aria-label="关闭"');
  const enable=webActive?'已启用':webModel.ready?'切换到 AI 对话':webModel.saved?'使用缓存的 AI':'下载并启用 AI';
  const tip=webModel.supported?
    '首次下载约 550 MB，建议使用 Wi-Fi。文件可缓存在此浏览器中。模型在你的设备上运行，不上传问题或图纸。':
    '此浏览器不支持网页模型。可以继续使用站内问答，或在较新的 Chrome、Edge、Safari 中打开本页。';
  dialog.innerHTML=close+`<h2>回答方式</h2>
    <h3>站内问答${!webActive?' · 当前':''}</h3><p>直接从案例和建筑师笔记中检索答案、核对图纸，支持连续追问。无需下载模型，无每日次数限制。网页缓存完成后可离线查文字和已看过的图片。</p>
    <h3>AI 对话 · 可选${webActive?' · 当前':''}</h3><p>自由创作时可手动启用，重新打开网页会回到站内问答。使用 ${esc(webModel.name)}，回答可能有误，项目数据请核对来源。</p>
    <p>${tip}</p>
    ${notice?'<p role="status" class="engine-warning">'+esc(notice)+'</p>':''}
    <div class="plan-actions">${webActive?act('use-local','切换至站内问答','btn'):act('close-engine','继续站内问答','btn')}
      ${webModel.supported&&!webActive?act('use-web',enable,'btn primary'):''}</div>
    <div class="model-links">${out('ai/licenses.txt','模型与开源许可')}${webModel.supported?act('clear-model','移除模型缓存','link'):''}</div>`;
  if(!dialog.open)dialog.showModal();
}
async function prepareWeb(){
  if(preparing||pending)return;
  const dialog=$('#engine');
  const controller=new AbortController();
  preparing=controller;
  const {signal}=controller;
  dialog.innerHTML=`<h2>准备 AI 对话</h2><p id="web-progress" role="status">检查浏览器缓存…</p>
    <progress max="100" value="0" aria-label="模型下载进度"></progress>
    <p>保持此页面打开。已经缓存的部分下次可以接着下载。</p>
    <div class="plan-actions">${act('cancel-download','取消下载','btn')}</div>`;
  const cancel=()=>controller.abort();
  dialog.addEventListener('cancel',cancel,{once:true});
  try {
    const cachedOnly=webModel.saved;
    await webModel.start(signal,(done,total,status)=>{
      if(signal.aborted||!dialog.open)return;
      $('#engine progress').value=100*done/total;
      $('#web-progress').textContent=status||'已准备 '+Math.round(done/1e6)+' / '+Math.round(total/1e6)+' MB';
    },{offline:cachedOnly});
    if(signal.aborted)return;
    webActive=true;
    dialog.close();
    render(true);
    toast(webModel.saved?'AI 对话已启用。':'AI 已启用。浏览器未能保存全部文件，刷新后可能需要重新加载。');
    const retry=retryQuestion;
    retryQuestion='';
    if(retry)send(retry,true);
    else $('#desk textarea')?.focus({preventScroll:true});
  } catch {
    const cancelled=signal.aborted;
    controller.abort();
    webActive=false;
    webModel.remember(false);
    if(!cancelled)webSettings('未能载入完整模型。站内问答仍可使用。如需重新下载，请检查网络、存储和可用内存。');
  } finally {
    dialog.removeEventListener('cancel',cancel);
    preparing=null;
  }
}
async function settings() {
  const dialog=$('#engine');
  if(webModel.enabled){webSettings();return;}
  const served=location.hostname==='127.0.0.1' || location.hostname==='localhost';
  const close=act('close-engine',icon('close'),'viewer-close','aria-label="关闭"');
  dialog.innerHTML=close+'<h2>回答方式</h2><p>检查可用模型…</p>';
  dialog.showModal();
  modelInfo=null;
  if (served) {
    try {
      const response=await fetch('/api/model',{signal:AbortSignal.timeout(4000)});
      if (response.ok) modelInfo=await response.json();
    } catch {}
  }
  if (!dialog.open) return;
  dialog.innerHTML=close+`<h2>回答方式</h2>
    <h3>本地检索</h3><p>在案例、图纸和建筑师笔记中查找资料，按问题整理要点。离线可用，不发送对话。</p>
    <h3>模型辅助</h3>${modelInfo?.model?
      `<p>${esc(modelInfo.model)} · ${esc(modelInfo.host)}</p><p>启用后会将本次问题、当前话题最近 4 轮文字和相关案例资料发给上述模型服务。评图时包含勾选情况，不含图片。仅本次打开有效。</p>`:
      `<p>${served?'没有连接到模型。请启动本机 Ollama 并准备一个对话模型，或按 README 配置兼容服务。':'可直接打开网页版使用 AI 对话。使用本机服务时，在项目根目录运行下方命令。'}</p>${out(officialPage,'打开网页版')}<code>node demo/serve.cjs</code>`}
    <div class="plan-actions">${act('use-local','用本地检索','btn')}${modelInfo?.model?act('use-model','启用模型辅助','btn primary'):''}</div>`;
}
function showLast() {
  const last=$('#desk .message:last-of-type');
  if(!last)return;
  if (matchMedia('(max-width:820px)').matches) {
    const desk=$('#desk');
    const remaining=desk.getBoundingClientRect().bottom-last.getBoundingClientRect().top;
    const available=innerHeight-$('#sidebar').offsetHeight-12;
    // Keep the composer at the bottom and earlier turns in view for short replies.
    if(remaining<=available)desk.scrollIntoView({block:'end'});
    else last.scrollIntoView({block:'start'});
  } else last.scrollIntoView({block:'start'});
}
async function send(question,retry=false) {
  const q=String(question||'').trim();
  if (!q) { toast('先输入一个问题或补充说明。'); return; }
  if (pending) { toast('请等当前回答完成，或先停止生成。'); return; }
  const key=thread();
  const history=retry?messages().slice(0,-1):messages();
  const local=dialogue.answer({question:q,who,mode:kind(),previous:history.at(-1),evidence,
    projectId:page==='library'?work().id:null,url:mode==='study'&&page==='talk'?studyUrl:''});
  const item={q,...local,time:now(),engine:'站内问答',fresh:!history.length||selectedTurn!==null||local.intent==='reset'};
  const model=useModel?.model;
  const controller=new AbortController();
  const direct=['greeting','identity','personal','ack','help','reset','profile','explain-profile','pictures','fact','list','review','preset','archive','guide'];
  const browserAI=webActive && (retry||!direct.includes(local.intent));
  if (model || browserAI) {
    const payload={q,model,host:useModel?.host,role:role().name,focus:role().focus,mode:kind(),history:history.slice(-4).map(({q,a})=>({q,a})),
      intent:local.intent,brief:local.context?.summary,
      reference:dialogue.evidenceFor(local),local:local.a};
    pending={key,q,controller,text:browserAI&&!webModel.ready?'正在载入缓存的 AI 模型…':''};
    if(drafts[key]?.trim()===q) drafts[key]='';
    render();
    showLast();
    const timer=setTimeout(()=>controller.abort(),browserAI?150000:60000);
    try {
      if(browserAI){
        item.a=await webModel.generate(payload,controller.signal,text=>{
          if(controller.signal.aborted||pending?.controller!==controller)return;
          pending.text=text;
          const output=$('#desk .stream');
          if(output)output.textContent=text;
        });
        item.engine=webModel.name;
        if(local.intent==='unmatched'||local.intent==='creative'){
          item.suggestions=[];
          item.context={...history.at(-1)?.context,...local.context,kind:'conversation',ids:[],topics:[]};
          delete item.options;
        }
      }else{
        const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(payload),signal:controller.signal});
        if (!response.ok) throw Error('Model unavailable');
        const data=await response.json();
        if (!data.text?.trim()) throw Error('Empty answer');
        item.a=data.text.trim();
        item.engine=model;
      }
    } catch {
      toast(controller.signal.aborted?'已停止生成，显示站内回答。':'模型暂不可用，已切换为站内问答。');
      if(browserAI&&!controller.signal.aborted){
        webActive=false;
        await webModel.unload();
      }
      if(!browserAI)useModel=null;
    } finally {
      clearTimeout(timer);
      pending=null;
    }
  }
  if(retry&&selectedTurn===null&&threads[key]?.at(-1)?.q===q)threads[key][threads[key].length-1]=item;
  else threads[key]=[...(threads[key]||[]),item];
  if (!drafts[key]||drafts[key].trim()===q) drafts[key]='';
  const current=page!=='audit' && thread()===key;
  if (current) { historyThread=''; selectedTurn=null; }
  persist();
  render(!current);
  if (current) {
    showLast();
    $('#desk textarea')?.focus({preventScroll:true});
  }
}
function clearDrawing(){ if (drawing.startsWith('blob:')) URL.revokeObjectURL(drawing); drawing = ''; filename = ''; sample = false; }
function resetEvidence(){ evidence = criteria.map(criterion => criterion.evidence.map(() => false)); }
function openViewer(source, title, asset) {
  const viewer = $('#viewer');
  const caption = esc(title || '图片预览');
  viewer.innerHTML = `<button class="viewer-close" data-act="close-viewer" aria-label="关闭">${icon('close')}</button>
    <div class="viewer-scroll"><button data-act="zoom-detail" aria-label="放大细节" aria-pressed="false"><img src="${esc(source)}" alt="${caption}"></button></div>
    <p>${caption} ${asset?.url ? out(asset.url, asset.source || '查看出处') : ''}</p>`;
  if (typeof viewer.showModal === 'function') viewer.showModal();
  else viewer.setAttribute('open','');
}

function downloadMarkdown(){
  const format = item => {
    const guideSources=noteSources(item).map(row=>row.name+' / '+row.section).join('、');
    const sources=(item.refs||[]).map(id=>dialogue.lookup(id)).filter(Boolean)
      .map(p=>`[${p.name}](${p.url})`).join('、');
    return `### 提问 · ${item.time||''}\n\n${item.q}\n\n**回答 · ${item.engine||'本地资料'}**\n\n${item.a}`+
      (sources?`\n\n参考案例　${sources}`:'')+(guideSources?'\n\n站内依据　'+guideSources:'');
  };
  const sections = Object.entries(threads).filter(([,items]) => items?.length)
    .map(([key,items]) => `## ${key}\n\n${items.map(format).join('\n\n')}`).join('\n\n');
  if (!sections) { toast('暂无对话可导出。'); return; }
  const audit = `## 方案证据核查\n\n${criteria.map((criterion,index) => `- ${criterion.title}（${doneCount(evidence[index])}/${criterion.evidence.length}）${criterion.evidence.filter((_,item) => !evidence[index][item]).join('；') || '已齐备'}`).join('\n')}`;
  const text = `# 绿建大师智能体 · V1.5\n\n${sections}\n\n${audit}\n\n## 使用边界\n\n回答来自本地资料整理或可选模型辅助解读，不代表建筑师本人原话。证据核查为手动课堂自评，不代表能耗模拟、规范审查或绿建认证。`;
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}));
  anchor.download = '绿建大师智能体-V1.5-对话记录.md';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href),1000);
  toast('已导出 Markdown 对话。');
}

document.addEventListener('click',event => {
  const button = event.target.closest('[data-act]'); if (!button) return;
  const action = button.dataset.act || ''; const [type,...rest] = action.split(':'); const value = rest.join(':');

  if (['page','mode','who','history','pick','case','back-to-talk','engine'].includes(type)) pending?.controller.abort();
  if (type==='engine'||type==='retry-ai') {
    retryQuestion=type==='retry-ai'?messages().at(-1)?.q:'';
    settings(); return;
  }
  if(type==='use-web'){prepareWeb();return;}
  if(type==='cancel-download'){preparing?.abort();$('#engine').close();return;}
  if(type==='clear-model'){
    webActive=false;
    webModel.unload(true).then(()=>webSettings('模型缓存已移除，对话记录仍保留。'))
      .catch(()=>webSettings('此浏览器不允许管理缓存，请在网站设置中检查存储空间。'));
    render(true);return;
  }
  if (type==='use-local'||type==='use-model'||type==='close-engine') {
    if(type==='use-local'&&webActive){webActive=false;webModel.unload();}
    if (type!=='close-engine') useModel=type==='use-model'?modelInfo:null;
    $('#engine').close();
    render(true);
    return;
  }
  if (type==='stop') { pending?.controller.abort(); return; }
  if (type==='new-topic'||type==='latest') {
    if (type==='new-topic') starts[thread()]=(threads[thread()]||[]).length;
    selectedTurn=null; historyThread=''; persist(); render();
    if (type==='latest') showLast();
    else $('#desk textarea')?.focus({preventScroll:true});
    return;
  }
  if (type==='back-to-talk' && returnToTalk) {
    ({who,mode,historyThread,selectedTurn}=returnToTalk);
    studyUrl=studyUrls[who]||'';
    returnToTalk=null;
    page='talk'; persist(); render(); showLast(); return;
  }
  if (type==='case') {
    const key=ids.find(k=>projects[k].some(p=>p.id===value));
    if (!key) return;
    if (page==='talk') returnToTalk={who,mode,historyThread,selectedTurn};
    who=key; studyUrl=studyUrls[who]||'';
    chosen[who]=projects[who].findIndex(p=>p.id===value);
    historyThread=''; selectedTurn=null;
    page='library'; persist(); render(); jumpToCasePart('detail'); return;
  }
  if (type==='select-architect') {$('#context').scrollIntoView({block:'start'});return;}
  if (['page','mode','who'].includes(type)) {
    if(type==='page'){page=value;returnToTalk=null;}
    if(type==='mode'){mode=value;page='talk';}
    if(type==='who'){
      if(!ids.includes(value))return;
      who=value;studyUrl=studyUrls[who]||'';
    }
    historyThread='';selectedTurn=null;persist();render();
    if(matchMedia('(max-width:820px)').matches)$('#desk').scrollIntoView({block:'start'});
    return;
  }
  if (type === 'history') { const index = Number(rest.pop()); historyThread = decodeURIComponent(rest.join(':')); selectedTurn = index; render(); showLast(); return; }
  if (type === 'pick') {
    historyThread=''; selectedTurn=null;
    chosen[who] = Number(value);
    persist();
    render();
    jumpToCasePart('detail');
    return;
  }
  if (type === 'jump') { jumpToCasePart(value); return; }
  if (type === 'ask') { send(value); return; }
  if (type === 'check') { const [group,item] = rest.map(Number); if (!evidence[group] || item >= evidence[group].length) return; evidence[group][item] = !evidence[group][item]; persist(); render(true); return; }
  if (type === 'zoom') {
    if (value === 'plan' && drawing) openViewer(drawing, filename || '方案图纸');
    else {
      const project = projects[who].find(item => item.id === value);
      if (project?.photo) openViewer(project.photo, project.name, project.gallery?.find(item => item.path === project.photo) || project);
    }
    return;
  }
  if (type === 'zoom-asset') {
    const [projectId, group, index] = rest;
    const project = dialogue.lookup(projectId);
    const asset = project?.[group]?.[index];
    if (asset?.path) openViewer(asset.path, asset.title, asset);
    return;
  }
  if (type === 'zoom-detail') {
    const enlarged = button.getAttribute('aria-pressed') !== 'true';
    const viewport = button.parentElement;
    const point = button.getBoundingClientRect();
    const x = event.detail ? (event.clientX - point.left) / point.width : 0.5;
    const y = event.detail ? (event.clientY - point.top) / point.height : 0.5;
    button.setAttribute('aria-pressed', String(enlarged));
    button.setAttribute('aria-label', enlarged ? '适应窗口' : '放大细节');
    viewport.scrollLeft = x * button.offsetWidth - viewport.clientWidth / 2;
    viewport.scrollTop = y * button.offsetHeight - viewport.clientHeight / 2;
    return;
  }

  if (type === 'upload') { $('#upload').click(); return; }
  if (type === 'sample') { clearDrawing(); drawing='images/sample.svg'; filename='庭院住宅示例.svg'; sample=true; evidence=[[true,true,false],[true,false,false],[true,true,true],[true,false,false],[false,false,false]]; persist(); toast('已载入示例方案，勾选栏已按示例填写。'); render(); return; }
  if (type === 'remove') { clearDrawing(); resetEvidence(); persist(); render(); return; }
  if (type === 'reset') { resetEvidence(); persist(); toast('已清空证据勾选，图纸保留。'); render(true); return; }
  if (type === 'export') { downloadMarkdown(); return; }
  if (type === 'close-viewer') { $('#viewer').close?.(); $('#viewer').removeAttribute('open'); return; }
});
document.addEventListener('submit',event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  if (form.dataset.form === 'study-url') {
    pending?.controller.abort();
    const input = form.querySelector('input[type="url"]');
    if (!input.checkValidity()) { input.reportValidity(); return; }
    studyUrl = input.value.trim();
    studyUrls[who] = studyUrl;
    historyThread = '';
    selectedTurn = null;
    persist();
    render();
    return;
  }
  send(form.querySelector('textarea').value);
});
document.addEventListener('change',event => {
  if (!event.target.matches('[data-case-picker]')) return;
  const index = Number(event.target.value);
  if (!projects[who][index]) return;
  chosen[who] = index;
  persist();
  render();
  $('[data-case-picker]')?.focus();
});
document.addEventListener('input',event => { const textarea = event.target.closest('textarea'); if (!textarea) return; drafts[thread()] = textarea.value; persist(); });
document.addEventListener('keydown',event => { if (!(event.target instanceof HTMLTextAreaElement) || event.key !== 'Enter' || event.shiftKey || event.isComposing) return; event.preventDefault(); send(event.target.value); });
$('#upload').addEventListener('change',async event => { const file=event.target.files?.[0]; event.target.value=''; if (!file) return; if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 12*1024*1024) { toast('请选择 12 MB 以内的 JPG、PNG 或 WebP 图片。'); return; } const url=URL.createObjectURL(file); const image=new Image(); image.src=url; try { await image.decode(); clearDrawing(); drawing=url; filename=file.name; sample=false; resetEvidence(); persist(); toast(`已载入 ${file.name}。`); render(); } catch { URL.revokeObjectURL(url); toast('无法读取这张图，请更换图片。'); } });
$('#viewer').addEventListener('click',event => { if (event.target === $('#viewer')) { $('#viewer').close?.(); $('#viewer').removeAttribute('open'); } });

migrateLegacy();
persist();
render();
if(webModel.enabled&&'serviceWorker' in navigator&&location.protocol!=='file:'){
  navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{});
}
function updateConnection(){
  const note=$('.dock-note');
  if(note&&!webActive&&!useModel)note.textContent=navigator.onLine?'站内问答无需下载模型 · 对话保存在当前浏览器':'离线问答可用 · 仅可查看已缓存的图片';
}
window.addEventListener('online',updateConnection);
window.addEventListener('offline',updateConnection);
