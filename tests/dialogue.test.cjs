'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');

const scripts=['data','roles','notes','archive','dialogue'].map(name=>fs.readFileSync(path.join(__dirname,'../demo',name+'.js'),'utf8'));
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

test('无需联网或推理服务，直接按现有档案回答网站规模与图纸统计',()=>{
  const directory=ask('站内有哪些建筑师？');
  for(const role of Object.values(roles))assert.ok(directory.a.includes(role.name));
  const intro=follow(directory,'第二位的设计原则是什么');
  assert.match(intro.a,/马库特/);
  assert.equal(intro.sources.length,designNotes.guides.gm.principles.length);
  assert.match(ask('站内有几张图纸？').a,/48 个案例.*423 张图片[\s\S]+196 张.*214 张.*10 张.*3 张/);
  const missing=ask('哪些案例没有原始图纸？');
  assert.equal(missing.refs.length,6);
  assert.ok(missing.refs.every(id=>dialogue.lookup(id).drawings.length===0));
  assert.equal(ask('哪个案例的图纸最多？').refs.join(','),'syh3');
  assert.equal(ask('多少个案例？').context.collection.length,48);
});
test('8 组建筑师的每条设计原则和每个步骤都能继续展开，出处准确',()=>{
  let principles=0,steps=0;
  for(const [key,role] of Object.entries(roles)){
    for(const [name,label,source] of [['设计原则','条',designNotes.guides[key].principles],['设计流程','步',designNotes.methods[key]]]){
      const outline=ask(role.name+'的'+name+'有哪些？');
      assert.equal(outline.intent,'guide',role.name);
      assert.equal(outline.sources.length,source.length);
      source.forEach((row,i)=>{
        const focus=follow(outline,'展开第'+(i+1)+label);
        const evidence=dialogue.source(focus.sources[0]);
        assert.equal(focus.context.author,key);
        assert.ok(evidence.name.startsWith(role.name));
        assert.ok(focus.a.includes(evidence.text));
        assert.ok(evidence.text.includes(typeof row==='string'?row:row.title));
        if(label==='条')principles++;else steps++;
      });
    }
  }
  assert.equal(principles,77);assert.equal(steps,52);
});
test('支持跨建筑师检索设计适用条件、原则和核验依据',()=>{
  const method=ask('凯雷怎么用屋顶让教室凉快点？');
  assert.match(method.a,/屋面与天花.*空气层/);
  assert.match(follow(method,'这套方法适合什么项目？').a,/干热.*湿热/);
  const steps=ask('凯雷的设计流程');
  const fourth=follow(steps,'第四步需要交付什么');
  assert.match(fourth.a,/排热路径与开口面积计算/);
  assert.match(follow(fourth,'下一步').a,/材料性能与来源表/);
  assert.match(ask('杨经文的设计方法适用于什么气候').a,/湿热/);
  assert.match(ask('哪个建筑师关注生态高层').a,/杨经文/);
  assert.match(ask('福斯特有哪些核验规则').a,/实测/);
  const compare=ask('比较杨经文和福斯特对高层的设计思路');
  assert.ok(compare.a.includes('福斯特')&&compare.a.includes('杨经文'));
});
test('不必知道项目名也能按描述、材料及技术找到证据并接着追问',()=>{
  const clue=ask('哪座建筑借鉴了白蚁丘的通风原理？');
  assert.equal(clue.refs.join(','),'fk5');
  assert.match(clue.a,/烟囱效应/);
  const place=follow(clue,'它在哪个国家？');
  assert.match(place.a,/肯尼亚/);
  const plan=follow(place,'有剖面图吗？');
  assert.ok(plan.images.length&&plan.images.every(entry=>entry.id==='fk5'&&/剖/.test(asset(entry).title)));
  for(const [q,id] of [['哪座建筑用草帘遮阳','fk5'],['哪个项目把水族馆和天文馆放在一起','rp5'],['哪个项目使用了可以重复的模板','fk4'],['有没有一座不想砍树的房子？','lv2']]){
    assert.equal(ask(q).refs[0],id,q);
  }
  assert.match(ask('甘多小学拿过什么奖？').a,/2004 年获阿迦汗建筑奖/);
  assert.match(ask('尚村竹篷乡堂有多少位村民参与，平均多大年纪？').a,/19 位村民.*61 岁/);
});
test('目录支持分页和二次筛选，不在上轮结果外补足数目',()=>{
  let batch=ask('列出全部案例');
  const seen=new Set(batch.refs);
  for(let i=1;i<8;i++){
    batch=follow(batch,'下一批案例');
    assert.equal(batch.refs.length,6);
    for(const id of batch.refs)seen.add(id);
    assert.equal(follow(batch,'对比前两个案例').refs.join(','),batch.refs.slice(0,2).join(','));
  }
  assert.equal(seen.size,48);
  const china=ask('中国有哪些案例？');
  assert.equal(china.refs.length,6);
  const bamboo=follow(china,'其中哪几个是竹结构？');
  assert.equal(bamboo.refs.length,2);
  assert.equal(follow(bamboo,'请把这些按年代排序').refs.join(','),'syh2,syh5');
  assert.equal(follow(bamboo,'第二个谁设计的').refs.join(','),bamboo.refs[1]);
  assert.equal(ask('成都有哪些项目？').refs.length,0);
  assert.equal(ask('推荐两座中国的建筑').refs.length,2);
  assert.equal(ask('哪些项目没有建成').refs.join(','),'ky2');
  assert.match(follow(ask('哪些项目没有建成'),'有没有实景图').a,/未建成.*没有建成实景/);
  const uk=ask('英国案例有哪些');
  const london=follow(uk,'其中在伦敦的呢');
  assert.equal(london.refs.length,4);
  assert.equal(follow(london,'哪个最早').refs.join(','),'nf4');
  const filtered=follow(ask('哪些案例收集雨水'),'其中哪些在新加坡');
  assert.equal(filtered.refs.slice().sort().join(','),'ky2,ky4');
});
test('48 个案例的中英文提问都能连续追问地点、建筑师、图纸和设计理念',()=>{
  for(const [key,rows] of Object.entries(projects)) for(const p of rows)for(const name of [p.name,p.en]){
    const project=ask(name);
    const place=follow(project,'它在哪个国家？');
    const designer=follow(place,'谁设计的？');
    const plan=follow(designer,'它有哪些图纸？');
    const idea=follow(plan,'设计理念呢？');
    for(const turn of [place,designer,plan,idea])assert.equal(turn.refs.join(','),p.id,name);
    assert.ok(place.a.includes(p.city.split(' · ')[0]),name);
    assert.ok(designer.a.includes(roles[key].name),name);
    assert.ok(plan.images.length&&plan.images.every(item=>item.id===p.id),name);
    assert.ok(idea.a.includes(p.concept),name);
  }
});
