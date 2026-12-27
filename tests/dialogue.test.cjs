'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');

const scripts=['data','roles','notes','dialogue'].map(name=>fs.readFileSync(path.join(__dirname,'../demo',name+'.js'),'utf8'));
const {projects,roles,criteria,dialogue,designNotes}=vm.runInNewContext(scripts.join('\n')+'\n;({projects,roles,criteria,dialogue,designNotes})');
const ask=(question,options={})=>dialogue.answer({who:'lv',question,...options});
const follow=(previous,question)=>ask(question,{previous});
const asset=({id,group,i})=>dialogue.lookup(id)[group][i];

test('全部中英文项目名可以直接提问，项目笔记没有错配',()=>{
  const all=Object.values(projects).flat();
  assert.equal(all.length,48);
  for (const p of all) {
    for (const name of [p.name,p.en]) {
      assert.equal(ask(name).refs.join(','),p.id,name);
    }
    const plan=ask(p.name+'有哪些图纸？');
    assert.ok(plan.images.length,p.name);
    assert.ok(plan.images.every(i=>i.id===p.id && asset(i).path));
    assert.ok(plan.a.includes(p.name));
  }
  assert.equal(Object.keys(designNotes.notes).length,47);
  assert.equal(designNotes.notes.lv3,undefined);
  assert.ok(Object.values(designNotes.methods).every(steps=>steps.length));
});
test('保留各角色原有问题，改写后可以问具体条件',()=>{
  for (const [who,role] of Object.entries(roles)) {
    for (const [,question,answer,i] of role.questions) {
      const r=ask(question,{who});
      assert.ok(r.a.startsWith(answer),question);
      assert.equal(r.refs[0],projects[who][i].id);
    }
  }
  const r=ask('广州一间西晒教室，预算有限，怎样改善通风和采光？');
  for(const keyword of ['西向','照度','换气','预算']) assert.ok(r.a.includes(keyword));
  assert.match(follow(r,'那如果不能开窗呢？').a,/机械新风/);
});
test('项目机制、地理信息、图种和追问',()=>{
  const roof=ask('甘多小学为什么要把屋顶抬高？');
  assert.match(roof.a,/空气层/);
  assert.match(roof.a,/热空气/);
  const rain=follow(roof,'下雨天怎么办？');
  assert.match(rain.a,/落水口/);
  const location=follow(rain,'它在哪里？');
  assert.match(location.a,/布基纳法索/);
  const drawing=follow(location,'有剖面图吗？');
  assert.ok(drawing.images.length);
  assert.ok(drawing.images.every(i=>i.id==='fk0' && /剖/.test(asset(i).title)));
  assert.equal(follow(drawing,'有实景照片吗？').images[0].group,'gallery');
  assert.match(follow(drawing,'能具体说说吗？').a,/甘多小学/);
});
test('比较、指代、类似案例和跨建筑师检索',()=>{
  const compare=ask('比较波尔多和普雷特的改造策略');
  assert.equal(compare.refs.join(','),'lv0,lv1');
  assert.equal(follow(compare,'第二个案例要注意什么？').refs.join(','),'lv1');
  assert.equal(follow(compare,'前者有哪些图纸？').refs.join(','),'lv0');
  assert.equal(follow(compare,'第三个呢？').refs.length,0);
  const schools=ask('帮我找两座可以做自然通风的学校');
  assert.equal(schools.refs.join(','),'fk0,fk2');
  assert.match(schools.a,/热空气/);
  assert.match(schools.a,/风塔/);
  const second=follow(schools,'第二个怎么通风？');
  assert.equal(second.refs.join(','),'fk2');
  assert.match(second.a,/风塔/);
  assert.notEqual(follow(second,'再推荐一个类似案例').refs[0],'fk2');
  assert.equal(ask('对比甘多小学和 Roof-Roof House 的屋顶').refs.join(','),'fk0,ky0');
  assert.equal(follow(ask('介绍一下杨经文'),'有哪些代表作？').refs.join(','),'ky0,ky1,ky2,ky3,ky4,ky5');
});
test('补充场地条件和建筑师代词时保留上文',()=>{
  const compare=ask('对比甘多小学和绍尔格中学');
  const local=follow(compare,'哪个更适合广州？');
  assert.equal(local.refs.join(','),'fk0,fk2');
  assert.match(local.a,/湿热/);
  const rain=follow(ask('甘多小学的通风设计'),'那下雨呢？');
  assert.equal(rain.refs.join(','),'fk0');
  assert.match(rain.a,/防雨百叶/);
  const profile=follow(ask('介绍一下凯雷'),'他擅长什么？');
  assert.match(profile.a,/凯雷/);
  assert.equal(follow(profile,'他的代表作有哪些？').refs.join(','),'fk0,fk1,fk2,fk3,fk4,fk5');
});
test('只在档案有依据时回答数值，区分照片、图纸与原理示意',()=>{
  assert.match(ask('波尔多改造花了多少钱？').a,/2,720 万欧元/);
  assert.match(ask('甘多小学的高度是多少米？').a,/没有足够信息/);
  const missing=ask('屋顶屋的剖面图');
  assert.match(missing.a,/无比例/);
  assert.equal(missing.images[0].group,'diagrams');
  assert.equal(ask('今天的天气如何？').refs.length,0);
  assert.equal(ask('介绍一下流水别墅').refs.length,0);
  assert.equal(follow(ask('甘多小学'),'那中国的经济怎么样呢？').refs.length,0);
});
test('案例解读支持指定项目和来源链接，陌生链接不声称已读',()=>{
  const r=ask('为什么要这样组织气流？',{mode:'study',url:projects.rp[2].url});
  assert.equal(r.refs[0],'rp2');
  assert.match(r.a,/跑道/);
  assert.match(ask('介绍一下这个项目',{mode:'study',url:'https://example.org/unknown'}).a,/未读取/);
  const library={mode:'study',projectId:'fk0'};
  assert.equal(ask('这个项目有哪些图纸？',library).refs[0],'fk0');
  assert.equal(ask('和屋顶屋对比呢？',library).refs.join(','),'fk0,ky0');
  const supplied=dialogue.evidenceFor(r);
  assert.equal(supplied[0].name,projects.rp[2].name);
  assert.equal(supplied[0].gallery,undefined);
});
test('评图只引用对应证据，勾选后能看到变化',()=>{
  const evidence=criteria.map(c=>c.evidence.map(()=>false));
  const options={mode:'review',evidence};
  const q='通风还缺哪些证据？';
  const air=criteria.findIndex(c=>c.key==='air');
  const r=ask(q,options);
  assert.ok(r.a.includes(criteria[air].evidence[0]));
  assert.doesNotMatch(r.a,/材料与维护/);
  evidence[air].fill(true);
  const complete=ask(q,options);
  assert.match(complete.a,/已勾选完整/);
  assert.match(complete.a,/未自动识别/);
});
test('问候、身份、解释分别回答，不把打招呼当成查作品',()=>{
  for(const who of Object.keys(roles)){
    const greet=ask('你好',{who});
    const self=ask('你是谁？',{who,previous:greet});
    const example=ask('怎么说',{who,previous:self});
    assert.match(greet.a,/你好/);
    assert.ok(!greet.a.includes(roles[who].bio));
    assert.ok(self.a.includes('绿建大师')&&self.a.includes(roles[who].name));
    assert.equal(example.intent,'explain-profile');
    assert.ok(!example.a.includes(roles[who].bio));
    assert.equal(new Set([greet.a,self.a,example.a]).size,3);
    for (const turn of [greet,self,example]){
      assert.equal(turn.refs.length+turn.images.length,0);
      assert.equal(turn.context.ids.length,0);
    }
    const caseTurn=ask('举个例子',{who,previous:example});
    assert.equal(caseTurn.refs[0],projects[who][0].id);
  }
});
test('不串入虚假的第一个案例，问候和感谢能保留已有对话',()=>{
  assert.equal(ask('怎么说').refs.length,0);
  assert.equal(ask('你好',{mode:'review'}).intent,'greeting');
  assert.equal(ask('你好，关西机场的剖面图').refs[0],'rp2');
  const first=ask('绍尔格中学的风塔');
  const thanks=follow(first,'谢谢你');
  assert.equal(thanks.refs.length,0);
  assert.equal(follow(thanks,'有剖面图吗').refs.join(','),'fk2');
  assert.equal(follow(follow(first,'新话题'),'有剖面图吗').refs.length,0);
  assert.equal(follow(first,'我说的不是这个意思').refs.length,0);
});
test('场地、人数、朝向和纠正能够在后续回合延续',()=>{
  const initial=ask('我想做一间教室');
  const site=follow(initial,'广州，40人');
  const west=follow(site,'西向');
  assert.match(west.a,/广州.*教室.*40人.*西向/);
  assert.match(west.a,/遮阳/);
  const revised=follow(west,'改为20人，朝北');
  const recall=follow(revised,'你还记得我的要求吗？');
  assert.match(recall.a,/广州.*教室.*20人.*朝北/);
  assert.doesNotMatch(recall.a,/40人|西向/);
  const open=ask('我还没想好');
  assert.match(follow(follow(open,'给附近的老人用'),'需要一间活动室').a,/活动室.*老人/);
});
test('创作、口头补充和案例搜索相互区分',()=>{
  const creative=ask('我想在乡下做个亲子图书馆，帮我想三个诗意的名字');
  assert.equal(creative.intent,'creative');
  assert.equal(creative.images.length,0);
  assert.ok(follow(creative,'用第二个名字写一句开馆邀请').a.includes(creative.options[1]));
  const caseTurn=ask('甘多小学为什么要抬高屋顶？');
  assert.equal(follow(caseTurn,'能讲简单点吗？').context.ids[0],'fk0');
  assert.equal(follow(caseTurn,'怎么说').images.length,0);
});
test('称呼和闲聊只保留在当前话题，问候不带无关资料',()=>{
  for(const [who,role] of Object.entries(roles)){
    for (const q of ['你好，'+role.name,role.name+'老师，您好']) {
      assert.equal(ask(q,{who}).intent,'greeting',q);
    }
  }
  for(const q of ['凯雷你好','我想跟你聊聊天','今天过得怎么样','我叫什么名字']) {
    const reply=ask(q,{who:'fk'});
    assert.equal(reply.refs.length,0);
    assert.notEqual(reply.intent,'unmatched');
  }
  const me=ask('你好，我叫小明');
  const design=follow(me,'甘多小学有什么图纸？');
  assert.match(follow(design,'你还记得我的名字吗').a,/小明/);
  assert.match(follow(follow(design,'叫我小陈吧'),'我叫什么').a,/小陈/);
  assert.doesNotMatch(follow(follow(design,'新话题'),'我叫什么名字').a,/小明|小陈/);
  assert.equal(ask('帮我写一段关于甘多小学的介绍').refs.join(','),'fk0');
});
test('推荐具体做法、其他话题和找多个案例分别处理',()=>{
  const caseTurn=ask('甘多小学的屋顶');
  for(const q of ['推荐三部电影','再推荐几本和图书馆有关的书','推荐两个游戏','推荐几个关于建筑的电影']){
    const reply=follow(caseTurn,q);
    assert.equal(reply.intent,'unmatched',q);
    assert.equal(reply.refs.length+reply.images.length,0,q);
  }
  for(const [q,expected] of [['推荐几个节能措施',/外遮阳.*\n.*保温.*\n.*照明/],['推荐几种遮阳做法',/外百叶/]]){
    const reply=follow(caseTurn,q);
    assert.equal(reply.intent,'advice');
    assert.equal(reply.refs.length,0);
    assert.match(reply.a,expected);
    assert.doesNotMatch(reply.a,/数值|不足以确认/);
  }
  assert.equal(ask('推荐两个有趣的建筑项目').refs.length,2);
  assert.equal(ask('推荐一个住宅案例').refs.length,1);
  assert.equal(ask('帮我找两座学校').refs.length,2);
});
test('简化上文并在临街噪声建议中保留不能开窗的限制',()=>{
  const design=ask('我在广州有间教室，西晒严重');
  const shorter=follow(design,'讲简单点');
  assert.ok(shorter.a.length<design.a.length);
  assert.match(shorter.a,/西窗/);
  const closed=follow(shorter,'窗户不能开');
  assert.match(closed.a,/机械新风/);
  const street=follow(closed,'而且靠马路有点吵');
  assert.match(street.a,/消声/);
  assert.doesNotMatch(street.a,/开窗和关窗/);
  assert.match(follow(street,'你还记得我的要求吗').a,/广州.*教室.*西晒.*不能开窗/);
});
