'use strict';

// Text retrieval runs entirely against the public documents already in the page.
// Never treat a low-ranked match as a project fact or silently fill a list with unrelated work.
function createArchive({index,byId,normalize,roles,designNotes,topics}) {
  const {guides,methods}=designNotes;
  const keys=Object.keys(roles);
  const total=(rows,group)=>rows.reduce((n,{p})=>n+(p[group]?.length||0),0);
  const size=rows=>['drawings','gallery','diagrams','maps'].map(group=>total(rows,group));
  const numbered=lines=>lines.map((line,i)=>(i+1)+'. '+line).join('\n');
  const unique=values=>[...new Set(values.filter(Boolean))];
  const short=key=>roles[key].name.split('·').at(-1);
  const response=(a,rows=[],suggestions=[],context={},intent='archive')=>({
    a,refs:rows.map(r=>r.p.id),images:[],suggestions,intent,
    context:{ids:rows.map(r=>r.p.id),topics:[],...context}
  });
  const fields={summary:'核心理念',principles:'设计原则',steps:'项目流程',scope:'适用边界',checks:'核验规则',core:'设计方法',dimensions:'方案比较',workflow:'工作步骤'};
  const guideRows=Object.fromEntries(keys.map(key=>{
    const rows=[];
    for(const [group,title] of Object.entries(fields)){
      const value=group==='steps'?methods[key]:guides[key][group];
      (Array.isArray(value)?value:[value]).forEach((item,i)=>{
        const body=group==='steps'?item.title+'。'+item.text+(item.outputs?'\n'+item.outputs:''):item;
        rows.push({key,group,i,title,body,heading:group==='steps'?item.title:body.split('：')[0]});
      });
    }
    return [key,rows];
  }));
  const source=({key,group,i})=>{
    const row=guideRows[key]?.find(r=>r.group===group&&r.i===i);
    if(!row)return null;
    const doc=group==='checks'?'来源与核验':/principles|summary|workflow/.test(group)?'设计原则与工作流':'设计方法与决策流程';
    return {name:roles[key].name+' · '+doc,section:row.title+(['steps','principles','checks','dimensions'].includes(group)?' '+(i+1):''),text:row.body};
  };

  // BM25 over Chinese character pairs and Latin words. Tokenization is deterministic across browsers.
  const skip=/请问|帮我|能否|告诉我|站内|有没有|可以|讲讲|说说|介绍|解释|设计师|建筑师|案例库|资料库|还有|一下|怎么|怎样|什么|设计|相关|建筑|哪些|哪座|哪个|有几|几座|多少|哪种|案例|项目|作品|这座|这个|方式|做法|方法|如何|原则|哪里|基于|为什么|采用|使用|运用|应用|一座|一个|适合|类似|最早|最新|能不能|推荐|资料|提供|或者|分别|主要|给我|展示|需要|做了|能用|关于|涉及|有哪|的|了|呢|吗|与|和|是|在|把|为|有|过|用|及|中|从|并|让|由|到/g;
  const tokenize=value=>{
    const out=[];
    for (const word of String(value).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().match(/[\u3400-\u9fff]+|[a-z0-9]{2,}/g)||[]) {
      if(/^[a-z0-9]/.test(word))out.push(word);
      else for(let i=1;i<word.length;i++)out.push(word.slice(i-1,i+1));
    }
    return out;
  };
  const concepts=[
    [/白蚁(?:丘|巢|窝)|蚁丘|蚁穴|蚁巢/,'白蚁丘'],
    [/保住树|绕开树|保留树|保留.*松树|不砍|不想砍|保树|保护树|树穿过/,'保留树木 松树'],
    [/顶棚|房顶|屋盖|铁皮|屋顶|屋面/,'屋顶 屋面'],
    [/热空气|排热|散热|闷热|烟囱效应|热压|热气/,'热空气 排热 热压'],
    [/不搬家|留在家|不搬迁|不用搬|无需搬|不迁出|不搬走|不用迁|留居/,'居民留居 在住改造 居住连续性'],
    [/不装空调|没有空调|不用空调|自然降温|不靠空调|吹进|穿堂风|通风|空气流通|换气/,'自然通风 气流'],
    [/循环利用|拆卸|回收|拆了再用|反复使用|重复利用|重复使用/,'拆装 复用 重复 可拆'],
    [/收集雨|回收雨|雨水|下雨|雨季|集水/,'雨水 集水 排水'],
    [/取光|自然光|采光|日光|天光|屋里亮/,'采光 天光 自然光'],
    [/防晒|挡住太阳|挡太阳|西晒|隔热|遮阳/,'遮阳 得热'],
    [/酷热|干燥炎热|又干又热/,'干热'],
    [/湿热|又湿又热|炎热潮湿/,'湿热'],
    [/村民|乡亲|居民参与|社区参与|村里人/,'村民 参与'],
    [/开销|花了|费用|花费|多少钱|预算|造价/,'造价 成本'],
    [/获奖|拿.*奖|得.*奖|奖项|荣誉/,'获奖 建筑奖'],
    [/年纪|岁数|多大年龄/,'年龄'],
    [/庭园|花园/,'庭园 花园'],
    [/会漏水|雨淋|防潮|怕水|防水|防雨/,'防雨 防潮 防水 排水'],
    [/长久|维修|坏了|谁修|谁来修/,'维护 耐久 修补'],
    [/噪音|太吵/,'噪声'],
    [/改建|改造|翻修|翻新|更新/,'改造 既有'],
    [/能量|耗电|省电/,'节能 能耗'],
    [/盖房|建房|小屋|房子|住所/,'住宅']
  ];
  const passages=[];
  const add=(row,field,body)=>{
    if(body)passages.push({row,field,body});
  };
  for(const row of index){
    const {p,notes}=row;
    for(const field of ['intro','design','strategy','concept','technical','site','green','action'])add(row,field,p[field]);
    for(const [field,body] of Object.entries(notes))if(field!=='设计问题')add(row,field,body);
  }
  const docs=[...passages,...Object.values(guideRows).flat()];
  const frequencies=new Map();
  let length=0;
  for(const d of docs){
    const words=tokenize(d.body);
    d.tf=new Map();
    for(const w of words)d.tf.set(w,(d.tf.get(w)||0)+1);
    d.n=words.length;length+=words.length;
    for(const w of d.tf.keys())frequencies.set(w,(frequencies.get(w)||0)+1);
  }
  const avg=length/docs.length;
  function search(text) {
    const tokens=new Map();
    const put=(word,weight)=>{
      const n=frequencies.get(word);
      if(n&&!tokens.has(word)&&tokens.size<48)tokens.set(word,weight*Math.log(1+(docs.length-n+0.5)/(n+0.5)));
    };
    for(const word of tokenize(text.replace(skip,' ')))put(word,1);
    for(const [rule,expansion] of concepts)if(rule.test(text))for(const w of tokenize(expansion))put(w,0.55);
    const score=d=>{
      let total=0;
      for(const [w,weight] of tokens){
        const n=d.tf.get(w)||0;
        if(n)total+=weight*n*2.2/(n+1.2*(0.25+0.75*d.n/avg));
      }
      return total;
    };
    const ranked=rows=>rows.map(doc=>({doc,score:score(doc)})).filter(hit=>hit.score>0).sort((a,b)=>b.score-a.score);
    return {ranked,score,tokens};
  }
  const ordinal=q=>{
    const marker=q.match(/第([一二三四五六七八九十\d]{1,2})(?:[位条步项点个座种栋所阶段]|呢|$)/)?.[1];
    if(!marker)return null;
    return (Number(marker)||'一二三四五六七八九十'.indexOf(marker)+1)-1;
  };
  const nameList=keys=>keys.map(short).join('和');
  const broad=/站内|网站|资料库|库里|库中|本库|案例库|全站|收录|总共|一共|总计|所有|整站|一览|总览|有哪些内容|你们有|这里有/;
  const artists=/建筑师|设计师|大师|人物|名家|角色|设计团队/;
  const collection=/项目|建筑(?!师)|案例|实例|作品|代表作|范例/;
  const sortYear=/按(?:照)?(?:年代|年份|时间|年限)|时间顺序|从早到晚|从晚到早|最早|最晚|最新|年代排序/;
  const imageKind=/图纸|平面图|总平|总图|剖面|剖透|立面图|实景|照片|图片|导览|示意图|节点图|详图|轴测|效果图/;
  const filterKind=[
    [/总平|总图/,/总平|总图|场地平面/],[/平面图?|户型图/,/平面|户型|楼层/],
    [/剖面|剖透/,/剖|断面/],[/立面图/,/立面/],[/节点|详图/,/节点|详图|连接/],[/轴测/,/轴测/]
  ];
  const typeRules=[
    [/学校|校园|教育建筑|校舍|教室|教学楼/,/教育建筑|学校建筑/],
    [/小学/,/小学/],[/中学/,/中学/],[/图书馆|阅览室/,/图书馆/],
    [/住宅|公寓|房子|住房|居住建筑|住家/,/住宅|公寓/],[/别墅|独栋/,/独立住宅/],
    [/医院|医疗|诊所/,/医院|医疗/],[/高层|摩天楼|塔楼/,/高层|塔楼/],
    [/办公|写字楼/,/办公/],[/美术馆|画廊/,/美术馆|收藏馆/],[/博物馆/,/博物馆/],
    [/展览|展馆|展厅|展陈/,/展馆|展陈|展亭|美术馆|博物馆/],
    [/机场|航站楼/,/机场|航站楼/],[/交通建筑/,/交通建筑/],[/社区中心|社区建筑/,/社区建筑/],
    [/文化建筑/,/文化建筑|文化更新/],[/临时建筑|展亭/,/展亭/],[/市场建筑|菜市场/,/市场/],
    [/乡村建筑|乡村公共|农村建筑/,/乡村|村|乡堂|茶青/]
  ];
  // Only count projects with a positive match in their own description or tags.
  const filters=[
    [/竹(?:子|材|结构|构|制|篷|木|建筑)|用.*竹(?:的|做|建|搭|$)|采用竹|竹做|竹为|竹搭|竹楼/,/竹篷|竹构|竹材|竹伞|竹结构|毛竹|竹拱|竹子|竹梁/,'竹材'],
    [/木结构|木构|木材|木造/,/木结构|木构|木材|木梁|木桁架/,'木构'],
    [/光伏|太阳能发电/,/光伏|太阳能发电/,'光伏'],
    [/绿(?:色)?屋顶|绿(?:色)?屋面|屋顶绿化|屋顶花园|屋顶种植/,/绿(?:色)?屋顶|绿(?:色)?屋面|植被屋顶|种植屋面|活屋顶|屋顶花园|屋顶绿化/,'绿屋顶'],
    [/雨水|集水|收集雨|回收雨/,/雨水|集水|汇水|雨洪/,'雨水'],
    [/雨水.{0,6}(?:回收|收集|回用|储存|再利用|灌溉)|(?:收集|回收|回用|利用).*雨水/,/雨水.{0,6}(?:回收|收集|回用|储存|灌溉|水池|汇水)|(?:收集|回收|回用).*雨水|汇水处/,'雨水收集'],
    [/农业|灌溉|浇水|浇花|浇灌/,/灌溉|浇灌/,'灌溉'],
    [/灰水|中水/,/灰水|中水/,'灰水'],
    [/双层屋顶|双屋顶|双层屋面|屋面.*天花.*分开|两层屋顶/,/双层屋顶|双屋顶|双层屋面|两层屋顶|抬离.*天花|上层屋面/,'双层屋面'],
    [/风塔|通风塔/,/风塔|通风塔/,'风塔'],
    [/通风|换气|不用空调|不靠空调|不装空调/,/自然通风|通风|换气|风塔|气流|热压|排热|烟囱效应|百叶补风/,'通风'],
    [/天光|采光|自然光|引光/,/天光|采光|自然光|日光|光井|引光/,'采光'],
    [/遮阳|挡太阳|防晒/,/遮阳|遮蔽|遮阴|挡光/,'遮阳'],
    [/夯土|土砖|生土|黏土|粘土|泥土/,/夯土|土砖|生土|黏土|粘土/,'土砖或黏土'],
    [/桉树|桉木/,/桉木|桉树/,'桉木'],
    [/不拆|不推倒|不拆除|不拆掉|不用拆|不拆房/,/保留.*(?:结构|楼板|厂房|原有|既有)|既有.*保留|没有被推倒/,'保留原有结构'],
    [/拆装|可拆卸|可拆解|可拆除/,/拆装|可拆|拆解|拆卸/,'拆装'],
    [/改造|改建|旧楼|旧建筑|既有建筑/,/改造|加建|既有.*更新|保留.*结构|文化更新/,'改造'],
    [/冬季花园/,/冬季花园/,'冬季花园'],
    [/村民参与|社区参与|村民共建|村民一起/,/村民.*参与|参与.*建造|社区参与|村民.*建造/,'社区参与'],
    [/空中(?:花园|庭园|庭院)/,/空中(?:花园|庭园|庭院)/,'空中花园'],
    [/热压|烟囱效应/,/热压|烟囱效应|拔风|热空气上浮/,'热压'],
    [/中庭/,/中庭/,'中庭'],[/庭院|院子/,/庭院|院落/,'庭院'],
    [/乡村|农村|村落/,/乡村|村民|村庄|农村|乡堂/,'乡村'],
    [/草帘|草编/,/草帘|草编/,'草帘'],
    [/防尘|风沙|沙尘/,/防尘|沙尘|风沙/,'防尘'],
    [/材料护照/,/材料护照|材料身份|物料护照/,'材料护照'],
    [/光井/,/光井/,'光井'],
    [/坡道/,/坡道/,'坡道'],
    [/挡住海风|海风/,/海风/,'海风'],
    [/外露.*设备|设备.*外露|把管道放在外面|管线外露/,/设备外露|外露设备|设备.*外置/,'设备外露'],
    [/冷吊顶|花瓣.*吊顶/,/冷吊顶/,'冷吊顶'],
    [/地下水池|地下.*储水/,/地下水池|地下蓄水|储存于地下/,'地下水池'],
    [/湿热|热带|炎热潮湿/,/湿热|热带|赤道/,'湿热气候'],
    [/摇篮|cradletocradle|c2c/,/摇篮|Cradle to Cradle/,'从摇篮到摇篮'],
    [/零碳|零能耗/,/零碳|零能耗/,'零碳或零能耗'],
    [/白蚁(?:丘|窝|巢)|蚁丘|蚁巢/,/白蚁丘|蚁丘/,'白蚁丘'],
    [/不砍|不想砍|保留.*树|绕开树|保护树|保住树|保树|树穿过/,/保留.*(?:树|松)|松树|绕开.*树/,'保留树木'],
    [/不搬家|不搬走|不搬迁|不用搬|留居|在住改造|留在家/,/不搬|居住中|在住改造|留居|居住连续性|留在家|不迁出/,'在住改造'],
    [/获过奖|获奖|得过奖/,/获.{0,60}奖|奖.{0,20}获奖/,'获奖']
  ];
  const placeParts=unique(index.flatMap(({p})=>p.city.split(/\s*[·，]\s*/))).sort((a,b)=>b.length-a.length);
  const areaVariants={'国内':'中国','中国大陆':'中国','日本大阪':'大阪','安徽':'安徽绩溪','福建':'福建宁德','河南':'河南长垣','河北':'河北高碑店','顺义':'北京顺义','高碑店':'河北高碑店','宁德':'福建宁德','长垣':'河南长垣','绩溪':'安徽绩溪','伦敦市':'伦敦','德国柏林':'柏林','海外':'国外'};
  const bodies=new Map(index.map(row=>[row,passages.filter(d=>d.row===row)]));
  const searchable=new Map(index.map(row=>[row,[row.p.name,row.p.type,row.p.tags,row.p.intro,row.p.strategy,row.p.design,row.p.green,row.p.technical,row.notes.方法线索,row.notes.设计动作,row.notes.情境与动作].join(' ')]));
  const paged=(rows,caption,offset=0,describe=false,ranking)=>{
    const page=rows.slice(offset,offset+6);
    const lines=page.map(({p,key},i)=>{
      const text=ranking?.get(page[i])||p.design;
      return (i+1)+'. '+p.name+'（'+short(key)+'，'+p.city.split(' · ').at(-1)+'，'+p.year+'）'+(describe?'\n'+text:'');
    });
    const more=offset+page.length<rows.length;
    const suggestions=[more?'下一批案例':null,page.length>1?'第二个有哪些图纸？':'有哪些图纸？',page.length>1?'对比前两个案例':'它的局限是什么？'].filter(Boolean).slice(0,2);
    return response(caption+(offset?'（第 '+(offset+1)+'–'+(offset+page.length)+' 项）':'')+'\n\n'+lines.join(describe?'\n\n':'\n'),page,suggestions,
      {kind:'catalogue',collection:rows.map(row=>row.p.id),caption,offset,author:unique(rows.map(r=>r.key)).length===1?rows[0].key:undefined});
  };
  function catalogue(q,who,context,state,pinned) {
    const {named,authors,subject,ordinal:choice,general}=state;
    const catalogueContext=context?.collection?.map(id=>byId[id]).filter(Boolean);
    const previous=context?.ids?.map(id=>byId[id]).filter(Boolean)||[];
    if(general||named.length)return null;
    if(catalogueContext?.length&&/^(?:请|再|看|看看|查看|显示|继续)?(?:下|上|换)(?:一)?(?:页|批|批案例|组|组项目|组案例)$/.test(q)){
      const start=(context.offset||0)+(/上/.test(q)?-6:6);
      if(start>=0&&start<catalogueContext.length)return paged(catalogueContext,context.caption,start);
      return response('这组案例已列完，可以换个条件再查。',previous,['列出全部案例'],context);
    }
    if(choice!==null||pinned||state.other&&previous.length)return null;
    const across=broad.test(q);
    const queryAll=across||/哪些|哪几个|多少|几(?:个|座|位|人|张|所)|哪[座个所位栋]建筑|有谁|都有谁|列出|列举|一览|查看全部|有哪些人|有哪[几位些]|总数|几例|总量|搜一下|查一下|搜索|查找|帮我搜|帮我查|查一查/.test(q);
    if(!authors.length&&((artists.test(q)&&queryAll&&!/谁设计|哪个项目|哪座|哪些项目|哪些作品|哪个建筑师|哪位建筑师|哪几位.*(?:通风|改造|采光)|擅长|关注|负责/.test(q))||/^(你们|这里|这儿)?(都有谁|都有哪几位|有哪几位|有哪些人|能和谁聊)$/.test(q))){
      const all=keys.map(key=>roles[key].name+' · '+roles[key].focus);
      return response('共收录 '+keys.length+' 组建筑师，每组 '+(index.length/keys.length)+' 个案例。\n\n'+numbered(all),[],['凯雷有哪些代表作？','站内有多少张图纸？'],{kind:'directory',directory:keys});
    }
    if(!authors.length&&/^(这个|该|本)?(网站|网页|资料库|案例库|数据库|站内|这里|你)(里|上|都)?(有|收录|提供|能查|包含|能找到|可以查到|有什么|能回答)(了|的)?(什么|哪些|多少)?(内容|资料|信息|数据|案例|项目|问题|功能)?(啊|呢|吗)?$/.test(q)){
      const [d,g,a,m]=size(index);
      return response('可以查 '+keys.length+' 组建筑师的设计原则和 '+index.length+' 个案例，包含 '+d+' 张图纸与分析图、'+g+' 张照片与效果图、'+a+' 张原理示意图和 '+m+' 张导览图。\n\n你可以描述一个线索，例如“哪座建筑借鉴了白蚁丘？”，找到后再追问“有剖面图吗？”',[],['有哪几位建筑师？','列出全部案例']);
    }
    const s=subject.trim().replace(/帮我搜一下|查一下|搜一下|帮我搜|查一查/g,'查询');
    const targeted=authors.length?authors:((/^(?:那|那么)?(?:他的|她的|他们的|这位|该建筑师)/.test(q)&&context?.author)?[context.author]:[]);
    const existing=(catalogueContext?.length||previous.length>1)&&/^(?:那么?|请|帮我|能|可以|再|把){0,4}(?:其中|这里面|里面|上述|这些|这几|它们|哪一个|哪个|哪座|哪几|前面|刚才|按|有图的|有剖面图的|最早|最新|有多少张|哪所|哪栋)/.test(q);
    const narrow=existing&&!targeted.length;
    const base=narrow?(catalogueContext||previous):index;
    const positions=unique([
      ...placeParts.filter(name=>s.includes(normalize(name))),
      ...Object.entries(areaVariants).filter(([place])=>s.includes(place)).map(pair=>pair[1])
    ]);
    const places=positions.filter(name=>!positions.some(other=>other!==name&&other.includes(name)));
    const foreign=/国外|海外/.test(s);
    const unbuilt=/未(?:曾)?建成|没有建成|没建成|未落地|没有落地|没建的|没建过|停留在(?:方案|设计)|纸上建筑|没建起来|尚未建|没盖|竞赛(?:原型|方案)/.test(s.replace(/有没有/g,'有'));
    const kind=typeRules.filter(([pattern])=>pattern.test(s)&&!(pattern.test('房子')&&/蚁窝|蚁丘|蚁巢/.test(s)));
    const themes=filters.filter(([pattern])=>pattern.test(s));
    const years=s.match(/(?:19|20)\d\d/g)?.map(Number)||[];
    const count=/多少|几(?:个|座|位|张|例|栋|所|套|项)|总数|总计|数量|总共|一共/.test(s);
    const order=sortYear.test(s);
    const pics=imageKind.test(s);
    const label=/实景|照片|效果图/.test(s)?'gallery':/导览/.test(s)?'maps':/示意/.test(s)?'diagrams':'drawings';
    const form=pics&&label==='drawings'?filterKind.find(([test])=>test.test(s))?.[1]:null;
    const available=p=>form?(p.drawings||[]).filter(a=>form.test(a.title)).length:(p[label]||[]).length;
    const topPic=pics&&/最多|最少/.test(s);
    const noPic=pics&&/没有|没收录|无图纸|缺少|没图纸|未收录|找不到|没找到/.test(s.replace(/有没有/g,'有'));
    const picSelection=pics&&(noPic||/哪些|哪几|哪一|哪所|哪个|哪座|哪栋|有图的|带有|能提供|找出|有没有.{0,8}的|带.{1,6}图的|有.{0,5}图的/.test(s));
    const quantity=s.match(/(?:推荐|举|挑|找|选|看|列|说|给|介绍)(?:出|一下|给我|来|举|个)?([一二两三四五六1-6])(?:个|座|所|栋|项|例)/)?.[1];
    const askFor=quantity?(Number(quantity)||'一二三四五六'.indexOf(quantity.replace('两','二'))+1):0;
    const explicit=collection.test(s)||askFor||/哪[座个所栋项一]|哪些|哪几|列举|找出|找一|我想找|找个|有没有|举例|有谁|有用|我想看|看一些|^(?:找|查询|查找|搜索|查一查)/.test(s);
    const placeSearch=places.length||foreign;
    const timeSearch=years.length>0||order;
    const isSelection=kind.length||themes.length||unbuilt||placeSearch||timeSearch||topPic||picSelection;
    const scope=across||narrow||targeted.length||placeSearch||timeSearch||topPic||unbuilt;
    const exclude=targeted.length&&/除了|除去|排除|不要|不包括/.test(q);
    if(!isSelection&&!count&&/代表作|作品集|哪些作品/.test(q))return null;
    if(!isSelection&&!targeted.length&&previous.length&&/图纸|局限|缺点|风险|优点|做法|特色|优势|特点|注意|哪些问题|哪些材料|启发/.test(q)&&!across)return null;
    if(!isSelection&&!targeted.length&&!narrow&&!pics&&queryAll&&collection.test(s)){
      const topic=s.replace(/帮我|你们|你能|我们|还有|包括|相关|多少|目前|请问|请|这些|情况|总共|一共|哪些|网站|案例库|资料库|项目库|库中|库里|这里|这个|全部|所有|建筑师|站内|收录|项目|案例|建筑|工程|作品|想看|介绍|列出|列举|推荐|数量|共计|具体|查查|绿色|放在|示例|总数|总计|名称|名字|几个|个|几|了|有|是|在|哪|些|的|中|吗|呢|呀|里|和|上|座|栋|所|看/g,'').replace(/^都$/,'');
      if(topic.length>=2){
        const exact=index.filter(r=>normalize(searchable.get(r)).includes(topic));
        if(exact.length)return paged(exact,'站内有 '+exact.length+' 个案例提到“'+topic+'”。',0,exact.length<=3);
        const best=search(topic).ranked(passages)[0];
        if(best?.score>=4)return paged([best.doc.row],'没有找到完整匹配。最接近的记录如下。',0,true,new Map([[best.doc.row,best.doc.body]]));
        return response('站内没有找到与“'+topic.slice(0,40)+'”相符的案例。你可以换个关键词，或按国家、建筑师、年份来找。',[],['哪些案例在中国？','站内有哪些建筑师？']);
      }
    }
    if(!scope&&!kind.length&&!themes.length&&!picSelection&&!(queryAll&&collection.test(s)))return null;
    if(!scope&&previous.length===1&&state.follow&&!/哪些|哪所|哪座|有没有.*项目|案例库|找一/.test(s))return null;
    if(!narrow&&!explicit&&!pics&&!unbuilt&&!order&&!(placeSearch&&(queryAll||/的呢|呢$/.test(q))))return null;
    if(!scope&&!queryAll&&!/有没有|哪座|哪[所栋]|哪一个|哪个|用了|找一|举例|举一|找个|找出|我想找|我想看|看一些/.test(s)&&!picSelection)return null;
    if(!scope&&/推荐|帮我找/.test(s)&&!picSelection&&!/竹|蚁|保留.*树|不砍/.test(s)&&!themes.length&&!kind.length)return null;
    if(!isSelection&&/代表作|作品集|哪些作品|设计方法|想法|设计原则|风格/.test(q)&&!count&&!across)return null;
    if(!isSelection&&(!queryAll||!collection.test(s)&&!pics))return null;
    if(!isSelection&&authors.length&&/理念|原则|怎么|如何|名言|擅长|特点|设计流程|策略|方法/.test(q))return null;
    if(!isSelection&&!targeted.length&&!narrow&&!across&&!count&&!/^(?:请|帮我)?(?:列出|介绍|查看)?(?:有)?(?:哪些|所有|全部)(?:项目|案例|建筑|作品)(?:呢|吗)?$/.test(s))return null;
    if(/怎么|如何|为什么|怎样|帮我设计|我的方案|我想做|我在做|我有|适用于|什么是/.test(s)&&!queryAll&&!topPic&&!unbuilt)return null;
    if(state.compare&&!/最早|最新|最多|最少/.test(s))return null;
    if(/哪些做法|哪些建议|哪些措施|哪些方法|哪些问题|哪些特点|哪些策略|什么局限/.test(q))return null;
    if(!explicit&&!scope&&pics&&!kind.length&&!themes.length)return null;
    if(previous.length===1&&pics&&!narrow&&!across&&!targeted.length&&!placeSearch&&!kind.length&&!topPic&&!unbuilt)return null;
    const textFor=r=>searchable.get(r);
    const year=r=>Number(String(r.p.year).match(/\d{4}/)?.[0]||0);
    let rows=base.filter(r=>{
      if(targeted.length&&(exclude?targeted.includes(r.key):!targeted.includes(r.key)))return false;
      if(unbuilt&&!/未建成/.test(textFor(r)))return false;
      if(foreign&&r.p.city.startsWith('中国'))return false;
      if(places.length&&!places.some(place=>place==='国外'?!r.p.city.startsWith('中国'):r.p.city.includes(place)))return false;
      if(years.length){
        const y=year(r);
        if(years.length>1?y<Math.min(...years)||y>Math.max(...years):/以前|之前|早于/.test(s)?y>=years[0]:/以后|之后|晚于/.test(s)?y<=years[0]:/年代/.test(s)?Math.floor(y/10)!==Math.floor(years[0]/10):y!==years[0])return false;
      }
      if(kind.length&&!kind.some(([,rule])=>rule.test(r.p.name+r.p.type)))return false;
      if(themes.length&&!(s.includes('或')?themes.some(([,rule])=>rule.test(textFor(r))):themes.every(([,rule])=>rule.test(textFor(r)))))return false;
      if(noPic&&available(r.p))return false;
      if(picSelection&&!noPic&&!available(r.p))return false;
      return true;
    });
    if(!rows.length){
      return response('现有 '+index.length+' 个案例中，没有找到同时满足这些条件的记录。可以去掉一个条件，或直接说项目名称。',[],['有哪些建筑师？','列出全部案例']);
    }
    if(order){
      const reverse=/从晚到早|倒序|最晚|最新|降序/.test(s);
      rows.sort((a,b)=>(year(a)-year(b))*(reverse?-1:1));
      if(/最早|最晚|最新/.test(s))rows=rows.filter(r=>year(r)===year(rows[0]));
    }
    if(topPic) {
      const n=(s.includes('最少')?Math.min:Math.max)(...rows.map(r=>available(r.p)));
      rows=rows.filter(r=>available(r.p)===n);
      return paged(rows,'按已收录的图版统计，'+(s.includes('最少')?'最少':'最多')+'的有 '+n+' 张。');
    }
    if(pics&&count&&!picSelection&&(!explicit||scope||kind.length)){
      const [d,g,a,m]=size(rows);
      const heading=(targeted.length?nameList(targeted)+'的':'')+rows.length+' 个案例共收录 ';
      const quantities=form?rows.reduce((n,r)=>n+available(r.p),0)+' 张标题匹配的图纸。':(d+g+a+m)+' 张图片。\n图纸与分析图 '+d+' 张，照片与效果图 '+g+' 张，原理示意图 '+a+' 张，导览图 '+m+' 张。';
      return response(heading+quantities,[],['哪个案例图纸最多？','哪些案例没有原始图纸？'],{kind:'catalogue',collection:rows.map(r=>r.p.id)});
    }
    const ranking=search(s);
    const descriptions=new Map();
    if(order||!themes.length){
      for(const row of rows)descriptions.set(row,row.p.design);
    }else{
      const matches=row=>bodies.get(row).filter(doc=>themes.some(([,r])=>r.test(doc.body)));
      const scores=new Map();
      for(const row of rows){
        const eligible=matches(row);
        const best=ranking.ranked(eligible)[0];
        scores.set(row,best?.score||0);
        const hit=best?.doc||eligible[0];
        let summary=hit?.body||row.p.design;
        if(row.p.id==='ky2'&&!summary.includes('未建成'))summary+=' 该竞赛项目未建成，数据为目标值。';
        descriptions.set(row,summary);
      }
      rows.sort((a,b)=>scores.get(b)-scores.get(a));
    }
    const caption=(narrow?'上轮结果中有 ':exclude?'排除'+nameList(targeted)+'后有 ':targeted.length?nameList(targeted)+'的档案中有 ':'站内检索到 ')+rows.length+' 个'+(unbuilt?'明确标注未建成的':'')+'案例。'+(/预算|造价|低成本/.test(s)?'只按建筑类型和做法匹配，实际成本需逐项核查。':'')+(order?'按资料库的项目年份排列。':'');
    if(askFor&&askFor<rows.length)return paged(rows.slice(0,askFor),caption+'先看这 '+askFor+' 个。',0,true,descriptions);
    return paged(rows,caption,0,rows.length<=3&&!noPic&&!order,descriptions);
  }

  function guide(q,who,context,state,pinned) {
    const {authors,named,subject,general}=state;
    if(pinned||named.length||general||imageKind.test(q))return null;
    if(!authors.length&&(/哪[个位些几].{0,3}(?:建筑师|设计师|大师)|谁(?:主要)?(?:擅长|研究|重视|关注|倡导)|(?:研究|擅长|重视|倡导|关注).{2,20}(?:谁|哪位)/.test(q))&&
      !/有哪[些几](?:个|位)?(?:建筑师|设计师|大师)(?:呢|呀|吗)?$/.test(q)){
      const query=search(subject.replace(/擅长|研究|哪位|请问|关注|主要|重视|谁|哪一位|倡导/g,' '));
      const matches=keys.map(owner=>{
        const top=query.ranked(guideRows[owner].filter(d=>['principles','core','steps','summary'].includes(d.group)))[0];
        const relevance=[...query.tokens].reduce((acc,[w,v])=>acc+(roles[owner].focus.includes(w)?v*2:0),0);
        return {owner,top,score:relevance+(top?.score||0)};
      }).sort((a,b)=>b.score-a.score);
      const first=matches[0];
      if(first.score>=2){
        const {owner,top}=first;
        const row=top?.doc||guideRows[owner][0];
        return {...response('可以先看'+roles[owner].name+'的做法，重点是'+roles[owner].focus+'。\n\n'+row.body,[],
          [short(owner)+'有哪些代表作？','设计流程有哪些？'],{kind:'guide',author:owner,group:row.group,position:row.i},'guide'),
          sources:[{key:owner,group:row.group,i:row.i}]};
      }
    }
    const active=context?.kind==='guide'||context?.kind==='profile';
    const directory=context?.directory;
    const n=ordinal(q);
    const fromDirectory=directory&&n!==null&&directory[n];
    const explicit=!!(fromDirectory||authors.length);
    const self=/你(?:们)?的|你会|你的方法|如果是你|你的设计/.test(q);
    if(context?.ids?.length&&!explicit&&!self&&state.follow)return null;
    const selected=authors.length?authors.slice(0,2):[fromDirectory||(active&&context.author)||who];
    const key=selected[0];
    if(/代表作|作品集|哪些作品|项目名|经典项目|哪些项目|哪些案例|有什么作品|有哪些建筑|介绍.*作品|哪几座|举个例子|举个案例/.test(q))return null;
    if(!active&&!explicit&&!self&&!/设计原则|设计流程|工作流程|工作流|适用边界|核验规则|方法论|设计理念/.test(q))return null;
    if(context?.kind==='guide'&&!explicit&&/^(?:它|这个项目|这座|该建筑|该案例)/.test(q))return null;
    const lookup=guideRows[key];
    let group;
    let focus=null;
    const grouping=/原则|流程|步骤|工作流|核验规则|对比维度|比较维度|设计方法|理念|适用|边界|适合|局限|限制|能力范围|擅长|思路|方法论|风格|主张|观点|评估维度|怎么做设计/.test(q);
    if(context?.kind==='guide'&&!explicit&&(n!==null||/下一条|上一步|下一步|再来一条|接下来呢|上一条|然后呢|再讲一个|这一步|这一条/.test(q))) {
      group=context.group;
      focus=n??(context.position??0)+(/上一步|上一条/.test(q)?-1:/这一步|这一条/.test(q)?0:1);
    } else if(/适用|边界|适合什么|不适合|限制|局限|适合哪些|什么条件下|能否照搬|还能用吗/.test(subject)){
      group='scope';
    } else if(/核验规则|如何核验|核验要求|判断依据|如何验证|证据要求|如何核实/.test(subject))group='checks';
    else if(/比较维度|对比维度|方案比较|评估维度|对比维度|比较框架/.test(subject))group='dimensions';
    else if(/步骤|流程|工作流|第.{1,2}步|分几步|第.{1,2}阶段|交付物/.test(subject))group='steps';
    else if(/原则|准则|主张/.test(subject))group='principles';
    else if(/方法内核|设计理念|核心思想|核心理念|方法论|设计思想|主要观点|一句话|理念/.test(subject))group='core';
    else if(/设计方法|设计思路|处理流程|设计策略|如何做设计/.test(subject))group='principles';
    const themed=state.topics.length>0||/热压|隐含能|霉变|干热|适用|核心筒|气候|全生命周期|技能|本土|低㶲|运维|社区|材料护照|摇篮|村民|生物多样性|空间增量/.test(subject);
    const listAll=group==='steps'||group==='principles'||group==='checks'||group==='dimensions';
    if(group&&listAll&&n!==null&&!directory)focus=n;
    if(!group&&!themed&&!fromDirectory&&!(explicit&&state.compare)&&!(explicit&&/怎么|为什么|怎么做|如何|看待|怎么看|理解|强调|什么叫|什么是|为什么要/.test(subject)))return null;
    if(!group&&!grouping&&/案例|建筑作品|代表项目|推荐|帮我找|有没有|哪个|哪一座|哪座|哪些建筑|哪所|用到的项目/.test(subject))return null;
    if(!group&&state.topics.some(t=>/^(school|library|house|office|traffic|exhibit|medical)$/.test(t))&&/案例|学校|哪些|作品|名字/.test(subject)&&!state.compare)return null;
    if(!group&&!explicit&&!self&&!active)return null;
    if(!group&&fromDirectory)group='summary';
    const docs=[],paragraphs=[];
    let current=group;
    const query=search(subject.replace(/设计思路|设计方法|工作流程|方法论|核验要求|适用边界|设计原则|设计流程|主要原则|设计理念|工作流|几条|有什么|有哪些|设计策略|交付物|思路|相同|异同|区别|有什么不同|做设计/g,' '));
    for(const owner of selected){
      const pool=guideRows[owner];
      const subset=pool.filter(d=>d.group===group);
      const label=roles[owner].name;
      if(focus!==null){
        const one=subset[focus];
        if(!one)return response('这份'+(fields[group]||'方法')+'共有 '+subset.length+' 项。可以问“第一条讲什么”。',[],['设计原则有哪些？','有哪些代表作？'],context);
        const article=group==='steps'?'步':'条';
        paragraphs.push(label+' · 第 '+(focus+1)+' '+article+'\n'+one.body);
        docs.push(one);
      } else if((group==='scope'||group==='summary')||(group==='core'&&!themed)) {
        const one=subset[0];docs.push(one);
        paragraphs.push(label+' · '+one.title+'\n'+one.body);
      } else if(listAll&&!themed&&selected.length===1&&(!/交付物/.test(q)||!query.tokens.size)){
        const values=subset.map(d=>/principles|steps/.test(group)?d.heading:d.body);
        paragraphs.push(label+'的'+fields[group]+'共 '+values.length+' 项。\n'+numbered(values));
        docs.push(...subset);
      } else {
        const ranked=query.ranked(pool.filter(d=>['principles','steps','checks','core','summary'].includes(d.group)&&
          (!group||!['steps','checks'].includes(group)||group===d.group)));
        const essentials=state.topics.filter(k=>topics[k]&&!/^(school|office|house|medical|tower|exhibit|traffic|library)$/.test(k)).map(k=>topics[k]);
        const hasTopic=doc=>essentials.some(t=>t.some(w=>doc.body.includes(w)));
        const weight=hit=>hit.score+Number(hasTopic(hit.doc))*6+
          (hit.doc.group==='principles'&&hasTopic({body:hit.doc.heading})?6:0)-
          (hit.doc.group==='core'||hit.doc.group==='summary'?3:0);
        if(!group&&essentials.length)ranked.sort((a,b)=>weight(b)-weight(a));
        const top=ranked[0]?.doc || pool.find(d=>d.group==='summary');
        current=top.group;
        docs.push(top);
        paragraphs.push(label+' · '+top.title+'\n'+top.body);
        if(selected.length===1&&themed&&ranked[1]?.score>=ranked[0].score*0.65&&!/scope|summary|core/.test(top.group)){
          const more=ranked.find(hit=>hit.doc!==top&&(hit.doc.group!==top.group||hasTopic(hit.doc)&&!hasTopic(top))&&hit.score>=ranked[0].score*0.6)?.doc;
          if(more){docs.push(more);paragraphs.push(more.body);}
        }
      }
    }
    const many=listAll&&focus===null&&!themed&&selected.length===1;
    const item=docs[0];
    const step=group==='steps'?'步':'条';
    const next=many?'展开第一'+step:focus!==null&&lookup.some(d=>d.group===group&&d.i===focus+1)?'下一'+step:
      selected.length===2?short(selected[0])+'有哪些代表作？':current==='scope'?'设计流程有哪些？':'这套方法适合什么项目？';
    return {...response(paragraphs.join('\n\n'),[],[next,'有哪些代表作？'],{kind:'guide',author:key,group:current,position:many?null:item.i},'guide'),
      sources:docs.map(({key,group,i})=>({key,group,i}))};
  }

  // Find an unnamed building from a remembered detail, even if the question has no project title.
  function identify(q,who,context,state,pinned) {
    const {named,subject,authors,general,ordinal:choice}=state;
    if(named.length||general||pinned||choice!==null||imageKind.test(q)||/我想(?!找)|我在|我有|我家|我们|我要|帮我设计|我的|如果|方案|怎么办|你是谁|预算|最热|怎么改|太热|不通风|太吵|思路|举个例子|设计任务/.test(q))return null;
    const look=/哪座|哪所|哪个|哪家|哪一[个栋座所]|哪栋|哪个项目|有没有|举个案例|有个项目|有一个项目|是什么项目|印象中|记得.*(?:建筑|项目|房子)|我想找|找出|找一[个栋座所]|案例库里|哪个案例|谁的作品|哪位.*设计/.test(q);
    const clue=search(subject);
    if(!look&&(context?.brief||state.topics.length>1||state.explicit||state.list||state.follow||/如何|怎么|为什么|建议|措施|预算|能否/.test(q)))return null;
    if(!clue.tokens.size)return null;
    const matches=clue.ranked(passages.filter(doc=>!authors.length||authors.includes(doc.row.key)));
    const first=matches[0];
    if(!first||first.score<(look?3.6:8.5))return null;
    const {row,body}=first.doc;
    const second=matches.find(hit=>hit.doc.row!==row);
    if(!look&&second?.score>=first.score*0.78)return null;
    const list=[row];
    if(look&&second?.score>=first.score*0.74&&/哪些|有哪些|哪几|举例|推荐/.test(q))list.push(second.doc.row);
    const details=new Map([[row,body]]);
    if(list.length>1)details.set(second.doc.row,second.doc.body);
    return paged(list,'从项目说明中找到以下线索。',0,true,details);
  }

  function specific(row,q) {
    const {p,key,notes}=row;
    if(/设计(?:理念|出发点|思路)|构思|核心思想|设计概念/.test(q))return p.concept;
    if(/设计难点|设计任务|设计问题|解决什么|设计挑战/.test(q)&&notes.设计问题)return notes.设计问题;
    if(/(?:什么|哪些|哪几种|用的|用了|使用的|主要|采用的)(?:建筑|当地|本地)?(?:材料|建材)|建材|材料(?:是什么|有哪些|来自|来源|呢)/.test(q)){
      const materials=/土砖|黏土|砖砌|红土石|石材|石料|压缩土|铝|玻璃|金属|钢|木|竹|水泥|混凝土|铁皮|聚碳酸酯|砂岩|桁架|铜|织物/;
      const bits=[notes.方法线索,p.technical,p.strategy,p.design,p.intro,notes.设计动作,notes.情境与动作].filter(s=>s&&materials.test(s));
      return bits[0]||'项目档案没有明确列出主要建材，可以在出处中核对材料表或构造详图。';
    }
    if(/绿色策略|绿建策略|绿色建筑技术|可持续(?:做法|策略)|节能措施/.test(q))return p.green;
    const where=/哪(?:个|些|座|一)?(?:国家|城市|地方|地区|省|市|国)|什么地方|什么城市|哪个国家|位于哪|坐落|位置在哪|地理位置|地址在哪|在哪里|在哪儿|在哪$|哪里建|建在哪|位于哪里|哪里$/.test(q);
    const when=/哪年|哪一年|什么时间|何时|什么时候|年份|年代|什么年代|建成时间|竣工时间|建于哪/.test(q);
    const designer=/谁(?:来)?设计|谁的作品|哪位(?:设计师|建筑师)|(?:建筑师|设计师|作者|设计团队)(?:是|有)?谁|哪个建筑师|出自谁|谁做的|谁建的/.test(q);
    if((where||when||designer)&&!/通风口|进风|开口|排水口|从哪|风从|风险|问题在哪|体现在哪|窗户|构件|放在哪|难点|亮点|优点|区别|不同|缺点|主要问题|是什么地方.*(?:通风|采光)/.test(q)){
      const location=unique(p.city.split(' · ')).join(' · ');
      return p.name+'位于'+location+'，项目年份为 '+p.year+'。\n资料库将其收录在'+roles[key].name+'的作品中。'+
        (designer&&notes.基本信息?.includes('合作')?notes.基本信息.split('。')[0]+'。':'')+(p.id==='ky2'?'该项目未建成。':'');
    }
    if(/英文名|英文怎么|英文是什么|英文叫|英文全称|英语怎么说/.test(q))return p.name+'的英文名为 '+p.en+'。';
    if(/拿过.*奖|获.*奖|什么奖|哪些奖|得过.*奖|奖项|荣誉/.test(q)){
      const awards=[notes.方法线索,notes.社会与评价背景,notes.设计动作,p.design,p.green,p.intro].filter(Boolean)
        .flatMap(v=>v.split(/[。；]/)).filter(s=>/获.{0,60}奖|奖.{0,25}获奖|奖项|奖短名单/.test(s));
      return awards.length?unique(awards).join('。')+'。':'这份项目档案没有列出可核对的获奖记录。可以打开下方出处查证。';
    }
    if(/年龄|多大年纪|年纪|多少岁|几岁|多少(?:位|名)?村民|几(?:位|名)村民|多少人参与|几个村民|多少位.*参与|参与人数/.test(q)){
      const people=[notes.方法线索,notes.设计动作,notes.基本信息,p.intro,p.design].filter(Boolean)
        .flatMap(v=>v.split(/[。；]/)).filter(s=>/\d+\s*(?:岁|(?:名|位|个)?村民|名工匠|人参与)/.test(s));
      return people.length?unique(people).join('。')+'。':'档案没有给出可确认的参与人数或年龄。';
    }
    if(/建成了吗|建成了没|是否建成|落地了吗|是真实的|有没有建成|建成了嘛|建成了么|建成没有|建好了吗|建没建|有实测数据吗/.test(q)){
      if(/未建成/.test(searchable.get(row)))return notes.核验要求||p.green;
      if(/竣工|建成/.test(p.year))return p.name+'的档案标注为 '+p.year+'。';
      return '档案中的项目年份是 '+p.year+'。建成状态和运行表现请以项目出处及实测记录为准。';
    }
    if(/解决(?:了)?什么问题|面对什么问题|设计问题|设计难题|面临.{0,3}挑战/.test(q))return notes.设计问题||p.concept;
    if(/可迁移|有什么启发|能学到什么|哪些经验|经验教训|能借鉴什么/.test(q))return notes.可迁移教训||p.action;
    if(/类型|什么建筑|用途|用来做什么|什么功能/.test(q))return p.name+'属于'+p.type+'。'+p.intro;
    if(/设计手法|设计亮点|设计特色|设计特点|核心做法|介绍一下|简单介绍|简要介绍|概括一下/.test(q))return p.design+(p.strategy===p.design?'':'\n'+p.strategy);
    return '';
  }
  function ask(q,who,context,state,pinned) {
    if(state.general||state.named.length)return null;
    return guide(q,who,context,state,pinned)||catalogue(q,who,context,state,pinned)||identify(q,who,context,state,pinned);
  }
  return {ask,specific,source};
}
