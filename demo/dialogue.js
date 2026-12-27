'use strict';

// Same engine for a file:// session and for the optional model's supporting evidence.
const dialogue = (() => {
  const normalize = value => String(value || '').normalize('NFKD').toLowerCase()
    .replace(/\p{M}/gu,'').replace(/[^\p{L}\d]/gu,'');
  const aliases = {
    lv0:'波尔多|大公园|530套|grand parc|bordeaux', lv1:'普雷特|100套公寓|Bois-le-Prêtre',
    lv2:'费雷角|Cap Ferret', lv3:'拉达匹|拉塔皮|Latapie', lv4:'东京宫|Palais de Tokyo', lv5:'北加莱|FRAC',
    gm0:'马格尼|马格尼之家|Magney',gm1:'玛丽卡|奥尔德顿|Marika',gm2:'博伊德|Boyd',gm3:'辛普森李|Simpson Lee',
    gm4:'玛丽肖特|Marie Short',gm5:'弗雷德里克斯|Fredericks',
    wm0:'刘易斯环境|Oberlin',wm1:'福特鲁日|Ford Rouge',wm2:'NASA|美国宇航局',wm3:'ICEhouse|循环展亭',
    wm4:'阿佩克斯|Apex Plaza',wm5:'Park 2020',rp0:'蓬皮杜|Pompidou',rp1:'梅尼尔|Menil',
    rp2:'关西机场|关西国际机场|关西航站楼|Kansai',rp3:'贝耶勒|Beyeler',rp4:'吉巴欧|Tjibaou',rp5:'加州科学院',
    syh0:'水禽馆',syh1:'旭辉零碳|旭辉零能耗',syh2:'尚村|竹篷乡堂|竹棚乡堂',syh3:'龙湖超低能耗|龙湖主题馆',
    syh4:'云寨',syh5:'寿宁竹|竹管垅|竹管垄|茶青市场',ky0:'roof roof|双屋顶住宅|双层屋顶住宅|杨经文自宅|屋顶屋',
    ky1:'Mesiniaga|梅纳拉|梅西尼亚加',ky2:'EDITT|生态塔原型',ky3:'新加坡图书馆|新加坡国家图书馆',
    ky4:'Solaris',ky5:'奥蒙德|Ormond',nf0:'Willis|威利斯',nf1:'Sainsbury|塞恩斯伯里|森斯伯里',
    nf2:'商业银行总部|法兰克福商业银行|德商银行|Commerzbank',nf3:'国会大厦|联邦议院|Reichstag',
    nf4:'小黄瓜|瑞士再保险|圣玛丽斧|Gherkin',nf5:'彭博|Bloomberg',fk0:'甘多小学|甘多村小学|Gando',
    fk1:'社会福利中心|拉翁戈',fk2:'绍尔格|Schorge',fk3:'蛇形展亭|蛇形画廊|Serpentine',
    fk4:'布基纳理工|Burkina Institute',fk5:'狮子创业|Lions Campus'
  };
  const architects = {lv:'拉卡顿|瓦萨尔|拉卡通|Lacaton|Vassal',gm:'马库特|穆尔卡特|Murcutt',wm:'麦克唐纳|麦克多诺|McDonough',
    rp:'皮亚诺|皮亚多|Piano',syh:'宋晔皓|宋晔浩|素朴建筑|SUP Atelier',ky:'杨经文|Yeang',nf:'福斯特|Foster',fk:'凯雷|克雷|Kéré'};
  const index = Object.entries(projects).flatMap(([key,list])=>list.map(p=>{
    const notes = designNotes.notes[p.id] || {};
    const names = [p.name,p.en,...(aliases[p.id]||'').split('|')].map(normalize).filter(Boolean);
    const main = normalize([p.type,p.tags,p.city,p.design,p.strategy,p.intro,notes.方法线索,notes.设计动作].join(' '));
    const detail = normalize([p.technical,p.concept,p.site,p.green,p.action,...Object.values(notes)].join(' '));
    return {p,key,notes,names,main,detail,primary:normalize(p.type+' '+p.tags)};
  }));
  const byId = Object.fromEntries(index.map(row=>[row.p.id,row]));
  // A social turn can preserve an existing subject, but cannot invent a project.
  const perspectives = {
    lv:'比如一套房子太小，我会先看看哪堵墙能打开，阳台能不能在不同季节兼作起居空间。保留哪些东西，要从住户每天怎么用来判断。',
    gm:'比如一间屋子夏天很闷，先看树荫落在哪里、风能不能穿过房间，再决定屋檐伸多远、窗扇往哪边开。',
    wm:'比如选一块墙板时，先想十年后怎么拆、谁来回收。如果整面墙都得跟着砸掉，就值得换一种连接方式。',
    rp:'比如画美术馆的屋顶，先想一束光从哪里来、碰到什么、最后落在哪里。屋面形状和结构间距可以顺着这条路线推敲。',
    syh:'比如村里要盖一间活动室，可以先跟村民走一圈，记下大家平时在哪儿乘凉、赶集、避雨，再决定屋檐和院子怎么围。',
    ky:'比如设计一座热带办公楼，可以先把午后最晒的一侧标出来，看看楼梯、电梯间和遮阳板能不能替办公室挡住热量。',
    nf:'比如给老楼加屋顶，先画清哪几处能传力、哪里能引光、热空气从哪排出，再把这些要求整合到同一张剖面里。',
    fk:'比如要给村里建一间教室，我会先问当地人，最热的时候大家喜欢在哪儿乘凉？再看附近有什么材料、谁会修屋顶。这样定下来的教室，建成后也有人能照料。'
  };
  const explain=/^(?:那|所以|能不能|可以|能|你|请|请你|帮我|能再|我还是|我|还是|再|具体|你能|能给我|不太|有点|没太|你可以){0,5}(?:怎么说|怎么讲|怎么理解|什么意思|啥意思|为什么|为啥|比如呢|举个例子|举例说明|举个例|说清楚|没听懂|没看懂|听不懂|没明白|不明白|不太懂|没懂|不懂|换个说法|说人话|说得简单|说简单|讲得通俗|说得通俗|通俗|讲简单|简单说|简单讲|简单点|能说简单点|简短|解释|解释下|解释解释|展开讲|展开说|展开|具体说说|详细说说|再说一遍|再讲一遍|再讲讲|继续|然后呢|接着说|还有呢|说说看|举例)(?:一?下|一下子|一点|点|一些|点儿|给我听|吗|呢|呀|吧|啊|呗|好不好|可以吗|嘛){0,4}$/;
  function chatTurn(q,who,previous,mode,pinned,raw) {
    const role=roles[who];
    const before=previous?.context||{};
    const project=byId[before.ids?.[0]]||pinned;
    const say=(a,suggestions,kind,context=before)=>({
      a,suggestions,refs:[],images:[],intent:kind,context:{ids:[],topics:[],...context}
    });
    const greeting=/^(?:(?:你|您|大家|老师|大师|同学)好|嗨|嗨喽|哈[喽啰罗]|哈[哈]+|嘿|hi|hello|hey|在不在|在吗|有人吗|早上好|早安|早|中午好|下午好|晚上好|晚安|好久不见|你好你好)(?:呀|啊|哇|呢|吗|哦|哈|老师|大师|朋友|在吗)*$/;
    const plain=q.replace(/^(?:你好|您好|哈喽|嗨|hello|hi|请问|老师|大师|我想问一下|我想知道){1,4}/,'');
    const askName=/^(?:(?:请|能|可以|能不能|麻烦|简单|先|请问|说说|告诉我|那|那么|你能|给我|你可以|你|您|到底|究竟|叫|能先|想知道|能否){0,5})(?:是谁|是哪位|是哪位建筑师|是哪个建筑师|是谁啊|是哪一位|名字|叫什么名字|叫什么|什么名字|怎么称呼|介绍一下自己|介绍下自己|介绍你自己|自我介绍|介绍一下你自己|是ai|是人工智能|是机器人|是真人|是本人|是做什么的|是干什么的|是谁呀)(?:你|自己|一下|下|呀|啊|呢|吗|吧|嘛|好么|可以吗){0,3}$/;
    const canDo=/^(?:你|您|那你|可以|能|现在|那|能否|能不能|请问|请|简单|介绍一下){0,5}(?:有啥用|能干啥|干什么|会啥|做什么|做些什么|帮我什么|帮我做什么|有哪些功能|有什么功能|有什么用|怎么使用|怎么用|能帮我吗|能做什么|能干什么|有什么能力|能做哪些事|会做什么|帮我做点什么|可以做什么|能做些啥|有啥功能|帮忙)(?:呢|吗|呀|啊|吧|嘛)*$/;
    const identity={author:who,kind:'profile',ids:[],topics:[]};
    const called=[role.name,role.en,...architects[who].split('|')].map(normalize)
      .some(name=>q.includes(name)&&greeting.test(q.replace(name,'').replace(/老师|大师/g,'')));
    const introduction=String(raw).trim().match(/^(?:(?:你好|您好|嗨|哈喽)[，,！!\s]*)?(?:我叫|你可以叫我|叫我|我的名字是|我的名字叫|请叫我|以后叫我|我改名叫)\s*([\p{L}\d·_-]{1,16}?)(?:吧|就好|就行)?[。.!！\s]*$/u);
    if (introduction&&!/什么|名字吗|什么名字|可以吗|怎么样|帮我|做什么|还是|你好/.test(introduction[1])) {
      const nickname=introduction[1];
      return say(nickname+'，你好！很高兴认识你。今天想聊点什么？',[],'personal',{...before,nickname});
    }
    if (/^(?:还|你|请问|能|那|记得|知道|还记得|还知道|告诉我|说说|刚才|我说){0,5}(?:我是谁|我叫什么(?:名字)?|我的名字(?:是什么)?|我的称呼)(?:吗|么|啊|呢|呀|嘛)?$/.test(plain)) {
      return say(before.nickname?'你刚才说可以叫你'+before.nickname+'。':'这个话题里还没听你说过名字。我该怎么称呼你？',[],'personal');
    }
    if (greeting.test(q)||called) {
      const message=/在吗|有人吗|在不在/.test(q)?'在的。你想聊什么？':
        previous?.intent==='greeting'?'我在听。随便说一句你的想法就行，没想好也没关系。':
        before.nickname?before.nickname+'，你好！今天想聊点什么？':
        mode==='review'?'你好！你想先讨论方案里的哪个地方？':
        mode==='study'?'你好！今天想看哪个项目？可以直接告诉我名字。':'你好！今天想聊点什么？';
      return say(message,['你是谁？','你能帮我做什么？'],'greeting');
    }
    if (/^(?:你|您|最近|今天|现在|这两天){0,3}(?:怎么样|过得怎么样|过得好吗|还好吗|忙吗|在干嘛|在做什么)(?:啊|呢|呀|嘛)?$/.test(plain)&&/你|您|今天|最近|过得|还好吗|在干嘛/.test(plain))
      return say('谢谢你问我！我在这儿陪你聊天。你今天过得怎么样？',[],'personal');
    if (/^(?:可以|想听|给我|请|能不能|聊聊|讲讲|讲一下|说说){1,4}你(?:自己)?的故事(?:吗|吧|呀)?$/.test(plain))
      return say('我是绿建大师，能陪你一起读图、讨论建筑。我没有自己的生活经历，不过可以从'+role.name+'的一座建筑讲起。想听听'+projects[who][0].name+'的故事吗？',['讲讲'+projects[who][0].name],'identity',identity);
    if (askName.test(plain) || /^(你|您)(是|就是)(凯雷|皮亚诺|马库特|福斯特|杨经文|宋晔皓|麦克唐纳|拉卡顿)(本人)?(吗|么|啊)?$/.test(plain)) {
      const self='我是绿建大师，一名建筑设计助手。我会借鉴'+role.name+'的思路来聊设计，回答属于模拟解读。';
      return say(self,['怎么说？','有哪些代表作？'],'identity',identity);
    }
    if ((canDo.test(plain) && !(project && /^(怎么用|怎么使用)$/.test(plain))) || /^(你|您)(会什么|会些什么|能做啥|能回答什么|能回答哪些问题|会干啥|能查什么)(吗|呢|啊)?$/.test(plain) || /^(?:你能|你可以|你会|可以|能不能|能|我想|我想要|跟你|和你|一起|陪我|我们|咱们|找你|随便){0,4}(聊聊天|聊聊|陪我聊聊|和我聊聊|随便聊聊|聊天|聊会儿?天|聊两句|陪我聊天)(吗|嘛|么|吧|啊)?$/.test(plain)) {
      const talk=/聊/.test(plain);
      return say(talk?'可以啊。最近有什么想聊的，或者有什么事让你卡住了？':'可以陪你推敲方案、比较建筑做法，也能帮你找图纸。比如你说“教室下午太热”，我会和你一起找原因，再想怎么改。你现在在做什么项目？',
        talk?['我还没想好','我想做一个设计']:['帮我梳理一下方案','我想看看代表作'],'help',{kind:'help',author:who});
    }
    if (/^(?:嗯|好|好的|好嘞|可以|行|知道了|懂了|原来如此|明白了|明白|谢谢|多谢|谢谢你|感谢|谢啦|辛苦了|收到|ok|thanks|thankyou|太好了|再见|拜拜|拜|下次见|不用了|不需要了|没问题){1,5}(?:你|啦|啊|哦|哈|呢|了|老师|大师)*$/.test(q)) {
      const end=/再见|拜拜|不用|下次见|不需要|^拜$/.test(q);
      const thanks=/谢|辛苦|thanks|thankyou/.test(q);
      return say(end?'好，回头见！':thanks?'不客气！有新想法随时来聊。':'好，我在。想接着聊哪一点？',
        end?[]:project?['看看剖面图','还有哪些局限？']:['我想做一个设计','有哪些代表作？'],'ack');
    }
    if (/^(?:换个话题|换一个话题|聊点别的|新话题|重新开始|不聊这个了|从头开始)$/.test(q))
      return say('好，前面的先放一边。接下来想聊什么？',['我想做一个设计','推荐两个有趣的项目'],'reset',{});
    if (/^(?:你|这|你这|我说的|我的意思|我想说的|怎么|完全|根本|好像|我|这次|又|还是|不是){0,5}(?:没听懂我的意思|答非所问|不是这个意思|你说错了|不对|说错了|没答到点上|搞错了|理解错了|没理解|答错了|没回答我的问题|不是这个|不是我要的|没法正常对话|只会重复|你没懂|别重复了|你在说什么|什么意思啊你|你说的啥)(?:了|啊|吧|呢|我的意思)*$/.test(q))
      return say('我刚才理解偏了。你想让我回答的重点是哪一句？用自己的话说就好，我会按你补充的意思来。',[],'repair',{...before,repair:true});
    if (/^(?:我|目前|还|现在|暂时|我还|感觉|我现在|完全){0,5}(?:没有思路|没想好|没思路|没有想法|不知道从哪开始|不知道怎么开始|不知道怎么做|想做一个设计|想做个方案|想做设计|想做一个方案|想做建筑设计|想做方案|想做毕业设计|在做毕业设计|想请教一下|能帮我做个方案吗|帮我梳理一下方案|帮我做个设计|没头绪|没灵感|有点迷茫|不知道聊什么|不知道)(?:呢|了|啊|呀|怎么办)?$/.test(q))
      return say('我们从一个人开始想。你希望谁来用这个地方？比如放学后的孩子、附近的老人，或者来这里看书的人。', ['给放学后的孩子用','给附近的老人用','想做个图书馆'],'brief',{kind:'brief',step:'people'});
    if (explain.test(plain)||/^(讲具体点|能说得通俗一点吗|可不可以再说得简单一点|说得再简单点|我不太理解|你能展开说说吗|说得通俗点|能举个例子吗|打个比方|那比如说呢|简单解释一下|能不能说人话|再解释一遍)$/.test(plain)) {
      if (before.kind==='profile'||previous?.intent==='identity') {
        const key=before.author||who;
        const first=projects[key][0];
        if(previous?.intent==='explain-profile'||/举例|举个例子/.test(plain)){
          return {...say('拿'+first.name+'来说，'+first.design,['有剖面图吗？','这个案例的局限是什么？'],'example',{ids:[first.id],topics:[],author:key}),refs:[first.id]};
        }
        return say(perspectives[key],['举个例子','看看'+first.name+'的图纸'],'explain-profile',before);
      }
      if(project && before.ids?.length && !before.brief && !/展开|继续|还有呢|然后/.test(plain)) {
        const p=project.p;
        const layer=previous?.intent==='plain-case'?p.action:p.design;
        const simple=before.ids.length>1?
          before.ids.slice(0,3).map((id,i)=>(i+1)+'. '+byId[id].p.name+'，'+byId[id].p.design).join('\n\n'):
          '说简单点，'+p.name+'的做法可以这样理解。'+layer;
        return say(simple,before.ids.length>1?['第一个有哪些图纸？','第二个有什么局限？']:['看看剖面图','有哪些局限？'],'plain-case');
      }
      if (!project&&!before.brief) {
        if (before.kind==='help'||previous?.intent==='greeting'||before.kind==='brief')
          return say('就像聊天一样。你可以先说“我想做一间教室”，我再问学生人数、场地和采光，咱们一步一步来。',['我想做一间教室','聊聊你的设计方法'],'help',{kind:'help'});
        if (!previous?.a || !before.ids?.length)
          return say('你想让我解释哪句话？贴出来或者说个关键词，我可以换个说法，举个例子。',['你能帮我做什么？','什么是自然通风？'],'clarify');
      }
    }
    return null;
  }
  const terms = {
    air: ['通风','风路','气流','换气','空气流','排热','导风','拔风','进风','出风','穿堂风','风向','风塔','风压','闷','透气','对流','开启窗','热空气','新风','通气','排风','ventilation','airflow'],
    sun: ['遮阳','遮阴','遮荫','西晒','暴晒','日晒','日照','过热','防晒','遮光','太阳','得热','隔热','shading'],
    light: ['采光','天光','自然光','日光','眩光','光线','照度','光井','太暗','变暗','阴天','daylight'],
    heat: ['降温','湿热','炎热','高温','热带','酷热','夏季','夏天','太热','热舒适','防暑','制冷','空调'],
    winter: ['保温','严寒','寒冷','冬天','冬季','采暖','供暖','防寒','热桥','结露','气密','太冷','北方'],
    resource:['旧楼','旧房','老楼','老房','老旧','老小区','改造','保留','既有','加建','外扩','拆除','翻新','更新','搬迁','留居','改建','拆建','拆迁','存量','renovation'],
    water:['雨水','排水','雨洪','雨季','雨天','雨淋','降雨','防水','防雨','下雨','暴雨','集水','汇水','灰水','中水','回用','水循环','水池','海绵','节水','积水'],
    material:['材料','建材','构件','建造','施工','连接','维护','运维','节点','构造','耐久','检修','结构','防腐','维修','更换'],
    cycle:['循环','再生','再利用','回收','复用','摇篮','拆装','可拆','拆解','护照','装配','预制','c2c'],
    cost:['成本','预算','造价','低价','便宜','省钱','经济性','经费','没钱','花费','投资','平价'],
    flex:['灵活','可变','多用','弹性','分时','多功能','布局','布置','活动空间','隔断','家具','适应性'],
    energy:['节能','省电','低能耗','耗能','能耗','用能','碳排','低碳','减碳','光伏','太阳能','风能','电耗','零碳','能源','发电','碳足迹','能效','实测'],
    site:['场地','景观','坡地','地形','选址','基地','树木','地势','地块','地基','路径','林地','河岸'],
    ecology:['绿化','种植','植被','绿屋顶','绿色屋面','生态','栖息地','生物多样性','空中花园','绿屋面'],
    community:['社区','村民','乡村','农村','村庄','居民','参与','本地','当地','住户'],
    roof:['屋顶','屋面','房顶','屋盖','天花','顶棚','屋檐','檐口','天窗','顶层'],
    skin:['幕墙','外墙','立面','表皮','围护','百叶','窗户','玻璃','开口','开窗','阳台','冬季花园'],
    safety:['消防','防火','安全','疏散','抗震','防震','风险','噪声','声学','隔音','抗风','防尘'],
    noise:['临街','靠马路','路噪','噪声','噪音','车流声','隔声','隔音','太吵','有点吵','很吵','消声'],
    timber:['木结构','木材','竹子','竹材','木构','竹构','竹结构','木梁','竹拱','木屋','竹篷'],
    earth:['土砖','生土','夯土','黏土','粘土','砖墙','红土','砖构'],
    airspace:['中庭','庭院','天井','院落','内院','院子','连廊','外廊','过渡空间','半室外'],
    school:['学校','小学','中学','校园','教室','幼儿园','教学楼','教育建筑','校舍','学院','school'],
    house:['住宅','居住','公寓','民居','民宿','自建房','别墅','宿舍','住房','家里','独栋','house'],
    library:['图书馆','阅览室','书屋','藏书','library'],
    office:['办公','写字楼','办公楼','总部','写字间','office'],
    tower:['高层','塔楼','摩天','超高层','高楼','tower'],
    exhibit:['美术馆','博物馆','收藏馆','展厅','展览','展馆','展陈','画廊','艺术馆','展品','museum'],
    medical:['医院','医疗','病房','门诊','卫生院','诊所','感染控制'],
    traffic:['机场','航站楼','车站','交通枢纽','大跨度','大跨','airport']
  };
  const topicsOf = text => Object.keys(terms).filter(k=>terms[k].some(word=>text.includes(word)));
  const archive=createArchive({index,byId,normalize,roles,designNotes,topics:terms});
  const typeKeys = new Set(['school','house','office','tower','exhibit','medical','traffic','library']);
  // Store only user-supplied constraints. Keep them distinct from reference project attributes.
  const useName=/亲子图书馆|乡村图书馆|图书馆|阅览室|书屋|幼儿园|教学楼|教室|小学|中学|学校|校园|民宿|住宅|小区|公寓|别墅|办公楼|办公室|活动室|社区中心|展厅|美术馆|博物馆|医院|公园|住宅楼|房子|客厅|卧室|咖啡馆|书店|食堂|工作室|宿舍|自建房|养老院|菜市场|幼儿活动室|亲子空间|房间/g;
  const cities=/广州|深圳|珠海|东莞|厦门|佛山|福州|杭州|南京|桂林|贵阳|南宁|海口|三亚|上海|北京|青岛|济南|长沙|武汉|西安|成都|重庆|天津|大连|沈阳|兰州|西宁|郑州|南昌|昆明|合肥|苏州|无锡|宁波|哈尔滨|香港|长春|太原|广东|海南|广西|福建|四川|云南|陕西|江苏|浙江|重庆|贵州|湖南|东北|南方|北方|农村|乡村|乡下/g;
  const lastMatch=(s,pattern)=>s.match(pattern)?.at(-1);
  const sealed=/不能开窗|不让开窗|无法开窗|不开窗|没有窗|无窗|窗(?:户|子)?(?:打?不开|不能开|无法打开|没法开|开不了|不能打开)/;
  const summary=b=>[b.city,b.use,b.people,b.seats,b.area,b.orientation,b.budget,b.closed].filter(Boolean).join(' · ');
  function readBrief(raw,old) {
    const s=String(raw).normalize('NFKC').replace(/\s+/g,'').replace(/不是[^，。；,]{1,12}[，,]?(?:而是|是)/,'');
    const use=lastMatch(s,useName);
    const b=use && old?.use && use!==old.use && /另一个|换成|改做|新方案|不做|不是/.test(s)?{}:{...old};
    const fields={
      use,city:lastMatch(s,cities),
      people:lastMatch(s,/老人|老年人|孩子|小朋友|学生|儿童|亲子|村民|居民|游客|年轻人|上班族/g),
      seats:lastMatch(s,/[\d一二两三四五六七八九十百千]+(?:个|名|位)?(?:人|学生|孩子|小朋友|座位|张床|户)/g),
      area:lastMatch(s,/\d+(?:\.\d+)?(?:平方米|平米|m2|平(?!面))/gi),
      orientation:lastMatch(s,/(?:朝|面向|向)(?:东南|西南|东北|西北|东|西|南|北)|(?:东南|西南|东北|西北|东|西|南|北)(?:向|晒|窗|侧开窗)/g),
      budget:lastMatch(s,/(?:预算|造价|经费)?(?:只有|大约|大概|不超过|约|是|为)?\d+(?:\.\d+)?(?:万元?|元)|预算有限|经费有限|低成本|预算很少|预算紧张/g),
      closed:sealed.test(s)?'不能开窗':/可以开窗|能开窗了|窗户能开|窗户可以开/.test(s)?'可以开窗':null
    };
    for(const [key,value] of Object.entries(fields)) if(value)b[key]=value;
    return {b,fields,added:Object.values(fields).some(Boolean)};
  }
  function designTurn(raw,q,previous,who,state) {
    const before=previous?.context||{};
    const {b,fields,added}=readBrief(raw,before.brief);
    const active=before.kind==='brief'||!!before.brief;
    const personal=/我|想做|准备|打算|帮忙|在做|毕业设计|课程设计|我的方案|新建|设计一|计划|需求|使用者|场地是/.test(q);
    const compactReply=(a,suggestions,intent='brief',topics=[])=>({
      a,refs:[],images:[],suggestions,intent,context:{brief:b,kind:'brief',summary:summary(b),topics,ids:[]}
    });
    if(state.named.length)return null;
    if (/起名|取名|命名|题目|名字|写一|写个|写[段首篇份封]|写[几两三四五十\d]+[个句段首篇份封行]|写点|写成|文案|起个|取个|编[一首个]|作诗|写诗|小诗|小故事|邀请|翻译|润色|列大纲|生成一|做一份|口号|标题|汇报稿|帮我写|帮我改写|设计说明怎么写|创意名|改成.{0,6}风格/.test(q)
        && !/你.{0,4}名字|叫什么名字|他的名字|这个项目的名字|项目名字|哪位|谁的名字/.test(q)) {
      const picks=/起名|取名|命名|标题|起个|取个|名字/.test(q)&&!/邀请|写一|写段|文案|翻译|润色/.test(q);
      if(picks&&b.use) {
        const noun=/图书馆|书屋|阅览/.test(b.use)?'书屋':/学校|教室|小学|教学楼/.test(b.use)?'学堂':'小筑';
        const names=['树下'+noun,'风过小院','向光而坐'];
        return {...compactReply('可以先试这三个名字\n\n'+names.map((n,i)=>(i+1)+'. '+n).join('\n')+'\n\n第一个点明用途，第二个突出风和院子，第三个强调人在空间里的感受。',[],'creative'),options:names};
      }
      if(previous?.options&&itemIndex(q)!==null&&previous.options[itemIndex(q)]&&/邀请/.test(q))
        return compactReply('欢迎来「'+previous.options[itemIndex(q)]+'」，和我们一起翻开第一本书。',[],'creative');
      return compactReply('这类创作更适合用 AI 对话。你可以告诉我希望写给谁看、篇幅多长，再一起推敲。',[],'creative');
    }
    if(state.general||state.authors.length||state.compare||state.list||graphic.test(q)||state.ordinal!==null||state.other)return null;
    if(!active&&!personal&&!fields.area&&!fields.seats&&!fields.budget)return null;
    if(!active&&!b.use&&!b.people)return null;
    const prior=before.topics||[];
    const topics=compact([...state.topics,...prior,...topicsOf((b.use||'')+(b.orientation||''))]);
    const focused=state.topics.some(t=>!typeKeys.has(t)&&!['cost','community'].includes(t));
    const asking=/怎么办|怎么做|如何|怎么改|怎么设计|能不能|能否|麻烦|怎么解决|怎么安排/.test(q);
    const recap=/还记得|目前的条件|刚才.{0,4}说|总结|整理一下|是多少人|几个条件/.test(q);
    if(active && recap && summary(b)) return compactReply('你目前给出的条件是「'+summary(b)+'」。还可以继续补充或直接修改其中一项。',[],'brief',topics);
    if(!added&&!focused&&!asking&&!explain.test(q)&&!/面积还没定/.test(q))return null;
    if(!active&&focused)return null;
    const lead=summary(b)?summary(b)+'\n\n':'';
    const kids=/孩子|小朋友|学生|儿童|亲子/.test(b.people||'');
    const school=/学校|教室|小学|中学|教学楼|幼儿园/.test(b.use||'');
    const reading=/书屋|书店|图书馆|阅览/.test(b.use||'');
    if(active&&explain.test(q)&&!/展开|继续|还有呢|然后|详细/.test(q)) {
      const simpler=prior.includes('noise')?'把安静的房间放在背街一侧，关窗后也要能换气。':
        b.closed==='不能开窗'?'窗户打不开，就要用新风设备把室外空气送进来，再把室内的污浊空气排出去。':
        /西/.test(b.orientation||'')?'先在西窗外挡住下午的阳光，再坐到房间最里面，看看那里还够不够亮。':
        prior.includes('air')?'画两支箭头，一支从室外指到座位，一支从座位指向出口。再看看中间有没有墙把风挡住。':
        reading?'入口可以热闹些，里面留给安静看书的人。':
        school?'先摆好桌椅，坐到最后一排看看黑板，再试试大家一起出门会不会挤。':
        '先想谁会来、在哪里停留，再画出从入口到那里的一条路。';
      return compactReply(simpler,[],'brief',topics);
    }
    const adviceText=[];
    if(b.closed==='不能开窗') adviceText.push('先安排机械新风和排风，保证新鲜空气能经过人坐的位置。普通空调和风扇只能循环室内空气。');
    if(/西/.test(b.orientation||''))adviceText.push('下午的阳光很低，单靠水平屋檐挡不住。可以先在西窗外试竖向遮阳或可调百叶，再检查室内深处的亮度。');
    if(humid.test(b.city)&&!adviceText.length)adviceText.push('当地湿热，先把直晒挡在窗外。下雨时也要留一条可以换气的路径，室外更潮时再考虑除湿。');
    if(state.topics.includes('noise')&&b.closed==='不能开窗') {
      adviceText.unshift('先在车流高峰关窗听一听，找出窗缝、墙体或通风口中漏声最明显的位置。新风进气口尽量远离车流，风管加消声措施，再核对实际风量。');
    } else if((focused||asking)&&!sealed.test(q)) {
      const checks=advice(q,topics,who,state.query);
      adviceText.unshift(...checks.slice(0,1));
    }
    if(/老人|老年人/.test(b.people||''))adviceText.push('先让一位老人从街边走到座位，检查台阶、转弯、遮雨、扶手和中途休息的位置。');
    else if(reading)adviceText.push(kids?'把亲子共读区放在入口看得见的位置，借书架隔开安静阅读区。家长坐下时也要能看见孩子。':'把借还书区放在入口附近，往里逐渐过渡到安静的阅读区，书架避开直晒。');
    else if(school)adviceText.push(b.seats?'先按'+b.seats+'排一版桌椅，从最后一排确认黑板视线和出口通道。满员时再看后排能不能换气。':'先把讲台、最后一排和门的位置画出来，看看学生进出时是否会穿过讲课区。');
    else if(kids)adviceText.push('放学时入口最拥挤，可以把等候和自由活动分开。让大人坐在阴影里，也能看见孩子在哪儿玩。');
    else if(b.budget)adviceText.push('把必须保障的安全、遮雨和基本舒适列在前面，再比较装饰和设备的费用。');
    else adviceText.push('先把最常用的位置和从入口到这里的路线画出来。拿一天里人最多的时段试走一次，看哪里会挤、哪里不够亮。');
    const ask=!b.use?['希望这里平时能做什么？',['想做个图书馆','需要一间活动室']]:
      !b.seats&&!b.city?['场地在哪座城市，大约多少人同时使用？',['广州，40 人','北京，20 人']]:
      !b.orientation&&!b.closed?['主要的窗朝哪边？',['朝西','南向','不能开窗']]:
      !b.area&&!/还没定/.test(q)?['可用面积大约有多大？',['约 80 平方米','面积还没定']]:
      ['想接着推敲哪一部分？',['怎么改善采光？','有哪些类似案例？']];
    const unique=compact(adviceText);
    const newAdvice=unique.filter(t=>!previous?.a?.includes(t));
    return compactReply(lead+(newAdvice.length?newAdvice:unique).slice(0,2).join('')+'\n\n'+ask[0],ask[1],'brief',topics);
  }
  const wordFreq = new Map();
  const fragments = text => [...new Set(Array.from(text.matchAll(/(?=([\u3400-\u9fff]{2}))/g),m=>m[1]))];
  for (const {main,detail} of index) {
    for (const word of fragments(main+detail)) wordFreq.set(word,(wordFreq.get(word)||0)+1);
  }
  function mentions(text, items, names) {
    return items.map(item=>({item,pos:Math.min(...names(item).map(n=>text.indexOf(n)).filter(pos=>pos>=0))}))
      .filter(x=>Number.isFinite(x.pos)).sort((a,b)=>a.pos-b.pos).map(x=>x.item);
  }
  function makeQuery(text, topics) {
    const cleaned=text.replace(/怎么|如何|什么|建筑师|建筑|项目|有哪|哪些|案例|比较|对比|设计|问题|绿色|推荐|可以|具体|分析|请问|为什么|帮我|建议|方案|这个|举例|介绍|实例|做法|关于|还有|需要|有没有|给我|讲讲|代表作|适合|技术|优势|缺点|策略|部分|原因|施工图|图纸|剖面|平面|立面图|效果图|现场图|照片/g,' ');
    const words=fragments(cleaned).filter(w=>wordFreq.has(w)&&!/[的了着是在我你它那这呢吗先]/.test(w)&&!['今天','明天','一点','时候','一下','具体','几个','有关','里面','有什','怎样','哪些','还有','可以','当地','不同','如何','对照'].includes(w)).slice(0,36);
    const scores=words.map(word=>[word,Math.log(1+index.length/wordFreq.get(word))]);
    const hit=(target)=>scores.reduce((v,[w,n])=>v+(target.includes(w)?n:0),0);
    const related=(target)=>topics.reduce((v,t)=>v+(terms[t].some(w=>target.includes(w))?(typeKeys.has(t)?4:1):0),0);
    const focus=topics.filter(t=>!typeKeys.has(t));
    const content=scores.filter(([word])=>!focus.length||!topics.some(t=>typeKeys.has(t)&&terms[t].includes(word)));
    const score=target=>content.reduce((v,[word,n])=>v+(target.includes(word)?n:0),0)
      +focus.reduce((v,k)=>v+(terms[k].some(w=>target.includes(w))?2:0),0);
    return {words, score, rank:row=>
      2.2*hit(row.primary)+1.8*hit(row.main)+0.45*hit(row.detail)+3*related(row.primary)+1.4*related(row.main)+0.3*related(row.detail)};
  }
  const compact = items => [...new Set(items.filter(Boolean))];
  const numberQuery = /多少|多高|多大|多宽|多长|几[米层个栋套年]|比例|百分比|耗电量|节能率|造价|实测值|具体数值/;
  const graphic = /图纸|原图|平面图?|剖面图?|立面图|剖透视|轴测|施工图|节点图|总图|详图|照片|实景|图片|效果图|外观图|导览|示意图|看图|配图|图解|有图吗|section|floorplan/;
  const nextTopics = /还有呢|再说|再讲|细说|继续|展开|详细点|详细一|追问|然后|具体点|为什么这么|为什么这样|如果|怎么办|怎么做|它|这个|这些|前者|后者|刚才|上面|这种|这样|刚刚|上述|换成|两者|分别|对比一下|举例|类似|怎么验证|缺点|局限|优点|风险|优劣|注意什么|什么材料|怎么用|来源|出处|哪年|谁设计|哪张|在哪里|哪座|多少钱|面积|多大|多少|几层|成本|预算|^(那|然后)?(为什么|怎么说|怎么办|如何|有吗|在哪|哪里|怎么回事|怎么理解|详细介绍)(呢|啊|一下)?$/;
  const ordinals = '一二三四五六';
  const humid=/广州|深圳|海口|海南|南宁|湿热|梅雨|潮湿|南方|回南天/;
  const change=/用在|用于|适合|换到|放在|下雨|阴天|要是|预算不够|预算很少|经费有限|做不到/;
  function itemIndex(text) {
    if (/前者/.test(text)) return 0;
    if (/后者/.test(text)) return 1;
    const n=text.match(/第([一二三四五六1-6])(?:个|座|所|栋|项|例|种|张)/)?.[1];
    if (!n) return null;
    return ordinals.includes(n)?ordinals.indexOf(n):Number(n)-1;
  }
  function resolveURL(url) {
    if (!url) return null;
    const same = index.filter(({p})=>[p.url,...[...p.gallery,...p.drawings].map(a=>a.url)].includes(url));
    return same.length===1?same[0]:null;
  }

  function findCases(q, who, context, pinned) {
    const named = mentions(q,index,row=>row.names);
    const authors = mentions(q,Object.keys(architects),k=>architects[k].split('|').map(normalize));
    if (!authors.length && !named.length && context?.author && /^(那|那么)?(他们|他|她|这位建筑师|这位大师)/.test(q)) authors.push(context.author);
    let subject = q;
    for(const row of named) for(const name of [...row.names].sort((a,b)=>b.length-a.length)) subject=subject.replaceAll(name,' ');
    for(const id of authors) for(const name of architects[id].split('|')) subject=subject.replaceAll(normalize(name),' ');
    const previous = (context?.ids||[]).map(id=>byId[id]).filter(Boolean);
    const general=/电影(?!院)|电视剧|游戏(?!室)|小说|音乐(?!厅)|歌曲|纪录片|书籍|[几一两二三四五\d]本.{0,12}书|读物|餐厅推荐|美食|旅游攻略|笑话|食谱|故事书/.test(subject);
    const wantsAdvice=/方法|做法|措施|建议|思路|方案|技巧|颜色|名字|策略|材料|办法|要点|理由/.test(subject);
    const cases=/项目|案例|作品|建筑(?!师|设计|材料)|实例|范例|代表作/.test(subject);
    const other=!general&&(!wantsAdvice||cases)&&/换个|另一个|换一|再推荐|还有什么案例|再举|其他案例|别的案例/.test(q)&&
      (cases||previous.length>0);
    const compare = /对比|比较|区别|异同|差异|哪[个座种一]更|怎么选|各自|优劣|相比|一样吗|不同之处|vs/.test(q);
    const ordinal=itemIndex(subject);
    let topics=topicsOf(subject);
    const wantsList=/推荐|哪些|哪几|有什么|代表作|[几两二三四五六2-6][个座所栋项]|列举|作品集|举例|找[一1]/.test(subject);
    const list=ordinal===null&&!graphic.test(q)&&!other&&!general&&wantsList&&!(previous.length&&compare&&/前[两二2]|这[两二2]|这几个/.test(subject))&&
      (/代表作|作品集|哪些作品|有哪些(?:项目|案例)|几个案例/.test(subject)||
       !wantsAdvice&&(cases||topics.some(t=>typeKeys.has(t))||authors.length>0));
    const more=ordinal!==null||compare||explain.test(subject)||change.test(subject)||humid.test(subject)||nextTopics.test(subject)||graphic.test(subject)||numberQuery.test(subject)||
      /设计理念|设计概念|设计任务|设计难点|设计问题|设计思路|建筑理念|核心思想|核心理念|概念呢|建筑类型|有何特色|什么特色|绿色策略|绿建策略|建材|哪年建成|用什么建|有什么特点|设计亮点|怎么建造|有何意义|项目地点|怎么设计的/.test(subject)||
      /哪个国家|哪国|什么地方|什么城市|哪一年|什么时间|年纪|年龄|奖项|什么奖|获奖|什么问题|材料是什么|怎么建的|设计手法|主要做法|什么气候|该建筑|这个建筑|地理位置|第一个|最后一个|英文名|叫什么|怎么称呼|建成了|作者是谁|设计师是谁|还有什么图/.test(subject)||
      /还有什么|具体说|详细说|能否再|再深入|再解释|讲清楚|谁建|谁是建筑师|哪一年|哪儿|这座|该项目|该案例|这个方案|用在我的/.test(subject);
    const follow = !!previous.length && !authors.length && !general && !(wantsList&&wantsAdvice&&!cases) && !/换个话题|重新开始|新问题/.test(q) &&
      (more || other || (subject.length<=12 && topics.length>0 && !topics.some(t=>typeKeys.has(t))));
    if ((follow || named.length && /呢|也一样|同样/.test(subject)) && (!topics.length||other||change.test(subject)||/如果|预算|换成/.test(subject))) {
      topics=compact([...topics,...(context?.topics||[])]).slice(0,6);
    }
    if (other && previous.length) {
      const ref=previous[0];
      const similar=topicsOf(normalize(ref.p.type+ref.p.tags));
      topics=compact([...topics,...similar.filter(k=>typeKeys.has(k)),...similar]).slice(0,6);
    }
    const query=makeQuery(other?subject.replace(/再推荐|类似案例|另一个|换一个/g,''):subject,topics);
    const ranked = index.map(row=>({row,score:query.rank(row)})).sort((a,b)=>
      (b.score+(b.row.key===who?2:0))-(a.score+(a.row.key===who?2:0)));
    const all=ranked.map(item=>item.row);
    let rows=named.slice(0,3);
    if (!rows.length && authors.length) {
      rows=authors.slice(0,3).map(key=>all.find(row=>row.key===key));
      if (authors.length===1 && list) rows=all.filter(row=>row.key===authors[0]);
    } else if (!rows.length && follow && !other && !list) {
      rows=ordinal===null?previous:[previous[ordinal]].filter(Boolean);
      if(/最后一个|最后一座|最后一所/.test(subject))rows=previous.slice(-1);
      if(/前[两二2]个|前两座|前两所/.test(subject))rows=previous.slice(0,2);
    } else if (!rows.length && list && /代表作|哪些作品|作品集/.test(subject) && !topics.length) {
      const owner=context?.author||who;
      rows=all.filter(row=>row.key===owner);
    } else if (!rows.length && pinned && !other && !list) {
      rows=[pinned];
    }
    if (compare && rows.length===1 && !authors.length) {
      const partner=[pinned,...previous].find(row=>row && !rows.includes(row));
      if (partner) rows=[partner,...rows];
    }
    const explicit = !!(named.length||authors.length||rows.length);
    // An incidental two-character match in the archive should not become a factual answer.
    const archiveTerm=query.words.some(w=>index.some(row=>row.primary.includes(w)));
    const canSearch = !general&&ordinal===null && (topics.length || archiveTerm || list ||
      /绿色建筑|可持续|被动式|节能|绿建|作品|典型案例|适老|无障碍|建筑设计.*入门/.test(subject) ||
      (query.words.length>=2 && /建筑|设计|空间|案例|项目|建造|房|楼|墙|窗|气候|场地|图纸|工程/.test(subject)));
    if (!rows.length && canSearch) {
      const pool=all.filter(row=>!other || !previous.includes(row));
      const count=compare?2:list?(/[一1][个座所栋项]/.test(subject)?1:/[两二2][个座所栋项]/.test(subject)?2:3):1;
      rows=pool.slice(0,count);
    }
    return {rows,authors,subject,query,topics,explicit,named,compare,list,follow,ordinal,other,general,wantsAdvice};
  }

  // Keep design advice separate from factual statements about a built project.
  const checks = {
    air:'沿人在室内停留的位置画一条从进风口到排风口的连续路线。把门关上再画一次，找出被隔断挡住的房间。',
    sun:'先画夏季最热时段的太阳剖面，标出直射光落在窗上的范围。再用冬季同一朝向的剖面，检查遮阳会挡掉多少有用日照。',
    light:'在同一剖面比较靠窗、中间和房间最深处的照度。把遮阳展开后再测一次，兼顾窗边眩光与后排采光。',
    heat:'先挡住屋面和玻璃上的直射日光，再检查热空气往哪里排。将室内最热时段和室外温湿度逐时对照，判断开窗能否带走热量。',
    winter:'在窗框、楼板边缘和檐口连续画出保温线与气密线。对中断处核查内表面温度、结露风险和冬季换气。',
    resource:'在原图上把保留、拆除和新增部分分色。先核查承重构件的安全和使用状况，再比较局部修缮与扩建所需的搬迁时间和材料量。',
    water:'从屋面最高点沿坡向画到落水口、蓄水设施和溢流口。假设一个落水口堵塞，检查水会不会倒灌到入口或室内。',
    material:'挑一处最容易受潮或磨损的节点画大样，写出材料层次、固定方式和拆换顺序，留出维护人员和工具的操作空间。',
    cycle:'把一个构件从安装倒推到拆卸，列明连接件、搬运路径、损耗和下次用途。没有接收方的材料先按去向未定记录。',
    cost:'按相同使用面积和寿命比较两版预算。先保留安全、防水和必要的热舒适措施，再分别估算装饰、设备与后期维护的费用。',
    flex:'用同一张平面分别摆出日常和满员两套家具，圈出不能移动的管井、卫生间和设备。逐项检查转换时需要几个人、多久以及收纳位置。',
    energy:'将改造前后的用电按同一面积、气候和使用时段折算，再把照明、空调和现场发电分开计量。缺少基准时只能给出验证方法。',
    site:'把等高线、保留树木、步行路线和场地径流画在同一张底图上。先避开汇水低点和根系保护区，再确定入口和基础位置。',
    ecology:'把每片绿化对应的土层、荷载、灌溉水源、排水和养护路径画在剖面上，再核实旱季还能保留哪些植物。',
    community:'按早晚和工作日、节假日记录谁在使用场地、谁负责开关和清洁。先拿高峰时段的活动路线检验入口和公共空间。',
    roof:'沿屋脊到檐口画出热空气、雨水和人员检修三条路径，逐一标出开口、收边和可能漏水的位置。',
    skin:'把内外两层界面分别画成开、关两种状态，在图上检查遮阳、通风、防雨和检修能否同时成立。',
    safety:'先把疏散通道和防火分区叠到平面上，逐一核对新增开口与构件。是否合规还要依据当地规范和专项复核。',
    timber:'把竹木构件和地面、防水层之间的连接画清楚，检查端部积水、通风干燥和单根更换条件。',
    earth:'先解决墙脚返潮、雨水溅湿和屋檐滴水，再结合当地土样做试块，核验耐水与强度。',
    airspace:'同时画出庭院在午后形成的阴影和两侧开口的位置。若开口都在背风区，天井可能积热，需复查高处排风。'
  };
  function advice(q,topics,who,query) {
    const has=k=>topics.includes(k);
    const out=[];
    if (/绿建|绿色建筑|可持续建筑/.test(q) && !topics.length)
      out.push('绿色建筑要在建造、使用和更新全过程中减少资源消耗与环境影响，同时提供健康舒适的空间。可以先选一项实际问题，例如夏季过热，记录现状，再用相同天气和使用人数比较改造前后的舒适度与能耗。');
    if (/建筑设计.*入门|设计从哪开始/.test(q))
      out.push('先选一间熟悉的房间，量出长宽、门窗和家具，画一张平面和一张剖面。记录一天中最不舒服的时段，提出两个改法，再用同一个指标比较。');
    if (has('noise'))
      out.push('临街一侧可以先放走廊、储藏或卫生间，把卧室、阅读区等安静空间放到背街面。分别在早晚高峰测量开窗和关窗时的噪声，再核对窗框密封和新风口消声。');
    if (sealed.test(q))
      return ['关窗后先确认室外新风从哪进入、污浊空气从哪排出。普通分体空调和循环风扇无法补充室外新风。','按最大使用人数核对机械新风量，把送风口和排风口分开布置，检查气流能否经过人员活动区。再核对过滤、消声和停机时的替代措施。'];
    if (has('energy')&&/措施|方法|做法|怎么做|怎么节能|推荐|省电|建议|策略/.test(q))
      out.push('可以先试三件事。\n1. 按朝向设置外遮阳，减少夏季空调负荷。\n2. 核查屋面保温和窗框密封，减少冷热损失，同时保留必要的新风。\n3. 靠窗照明分区控制，白天自然光够用时关掉这一排灯。');
    if (has('sun')&&/推荐|哪些|做法|方法|措施|几种/.test(q))
      out.push('南向高角度日照可以用水平挑檐，东西向低角度日晒可试竖向挡板，日照变化大时可以用可调外百叶。先选一天最晒的时刻，比较三种做法在窗上的投影。');
    if (/适老|无障碍|轮椅|老人|老年人/.test(q))out.push('先跟着一位行动不便的住户，从街道走到家门口，记录每处台阶、门槛、转弯、休息点和照明盲区。优先打通一条连续无障碍路径，再评估加装电梯对结构和疏散的影响。');
    if (/被动式设计|被动设计|被动策略|被动式建筑/.test(q))out.push('被动式设计利用朝向、体形、围护和自然光风来减少冷热和照明需求。先画一天里最难受的时段，找出热量从哪进入、从哪散失，再选遮阳、保温或通风措施。');
    if (/热压|烟囱效应|热空气|拔风/.test(q))out.push('空气受热后密度降低，浮力使它上升。高处有排风口、低处有补风口时，温差和开口高差才能形成持续的热压通风。室内外温差很小时，这股动力会减弱。');
    else if (has('air') && /什么是|什么叫|什么原理|原理是什么|怎么形成|如何实现|怎么通风|怎么换气|如何通风/.test(q))
      out.push('自然通风依靠风压或温差推动空气。迎风侧和背风侧的压力差能形成穿堂风，高低开口之间的温差和高差能帮助热空气上排。只开一扇窗时，房间深处可能仍然缺风。');
    if (/光伏|太阳能|风能/.test(q))out.push('先按月列出用电负荷。屋顶光伏要扣除遮挡、检修和消防通道占用的面积，再按当地辐照量估算发电量。若考虑风机，还要有轮毂高度的风速记录，并核查振动和噪声。');
    if (/零碳|碳中和/.test(q))out.push('先约定计算范围。若目标是运行零碳，就逐月列出购电、燃料和可再生能源，再按当地排放因子核算。若还包括材料和施工，需要另做全生命周期清单。');
    if (/冬季花园|封闭阳台/.test(q)) out.push('冬季花园靠可开合的内外两层界面调节温度。夏季先用外遮阳挡住直射，再打开高低通风口排出积热。冬季关闭外层形成缓冲，保留内层门窗的独立控制。');
    if (/玻璃|幕墙/.test(q)&&has('sun'))out.push('短波太阳辐射透过玻璃后被地面和家具吸收，室内持续蓄热。外遮阳能在热量进入前拦截直射光，再结合玻璃的太阳得热系数、窗墙比和排热能力比较方案。');
    if (/预算|成本|便宜|没钱|造价|省钱/.test(q) && (has('heat')||has('sun')||has('air')))
      out.push('预算紧时，选一间最热的房间先试外遮阳和开口调整。与相邻未改房间同步记录午后温度、照度和使用反馈，再决定是否扩大范围。');
    if (has('medical')&&has('air')) out.push('先区分候诊、诊疗和需要受控压差的房间。对有感染控制要求的区域，应由暖通专业核对过滤与气流方向，不能用开窗代替。');
    if (/西晒|西向|西窗|朝西|西面/.test(q)) out.push('下午西向阳光角度低，水平挑檐往往挡不住。可先比较外置可调百叶和竖向遮阳，在夏季下午把阴影投到窗面上，检查是否仍照到人的眼睛。');
    if (has('school') && (has('air')||has('heat'))) out.push('把教室按满员上课和课间两种状态画出来。重点看后排是否有风、关闭走廊门后还能否换气，并在上课时记录二氧化碳浓度和温湿度。'+(has('light')?'同时测量前后排桌面照度，检查遮阳后最后一排是否仍能看清书页。':''));
    if (has('library')) out.push('把借还书和交流区放在入口附近，让安静阅读区远离主要人流。先用一排书架和两张阅读桌试排，检查走道、座位处的眩光和书架下层的照度，避免阳光直晒藏书。');
    if (has('air') && has('water') && /雨/.test(q))
      out.push('把风向和斜雨方向叠在开口剖面上。用出檐或防雨百叶挡住直冲的雨水，窗台向外排水。暴雨时关掉迎风面开口，再检查背风侧和高处是否仍能换气。');
    if (has('light') && has('sun') && !has('school'))
      out.push('把遮阳分成上下两段比较。下段挡住眼睛高度的直射光，上段引入漫射光。分别在晴天和阴天测量靠窗与房间深处的照度，避免整面遮死。');
    if (humid.test(q))
      out.push('湿热时先比较室内外的温湿度和露点。室外空气更潮时，开窗可能增加除湿负担。将外遮阳、风扇和必要的除湿分开控制，雨天也要有可用的换气方式。');
    const specific=topics.filter(k=>checks[k]);
    if ((!specific.length || specific.every(k=>['cost','community'].includes(k))) && !out.length) {
      if (has('school')) out.push('先按年级和班额列出需要的教室及共享空间。把上下学、课间和送餐三条路线画在总图上，再检查教室朝向、后排采光和走廊噪声。你计划容纳多少学生，场地在哪个城市？');
      if (has('house')) out.push('先列出常住人数、朝向和不能改动的位置。按起居、休息、家务三组活动画动线，再用家具尺寸复核通道与采光。你最想改善的是哪一个房间？');
      if (has('office')) out.push('先统计高峰到岗人数、会议频率和安静工位需求，再核对靠窗工位的眩光与核心区的新风。把可调整的工位和固定的设备、疏散通道分开画。');
      if (has('exhibit')) out.push('先确认最敏感的展品允许接触多少光，再决定自然光进入哪些区域。将参观、布展和运输路线分别画出来，复核人流交叉和最大展件的转弯空间。');
    }
    if (specific.length) {
      if (out.length===0 && specific.length===1 && !/西晒|过热|天热/.test(q)) {
        const ranked=designNotes.methods[who].map(m=>({m,score:query.score(normalize(m.title))+query.score(normalize(m.text))}))
          .sort((a,b)=>b.score-a.score);
        if (ranked[0].score>6) out.push(ranked[0].m.text);
      }
      for(const key of specific) if(out.length<2) out.push(checks[key]);
    }
    return compact(out).slice(0,has('air')&&has('school')?3:2);
  }
  const formFilters = [
    [/总平|总图/,/总平|场地|区位|基地/],[/平面|户型|楼层|floorplan/,/平面|户型|楼层|布置/],
    [/剖面|剖透|section/,/剖|断面/],[/立面/,/立面/],[/节点|构造|详图/,/节点|构造|详图|连接/],
    [/轴测|分解/,/轴测|分解/],[/通风|气流/,/通风|气流|采光|排热/]
  ];
  function visuals(p,q,query) {
    const photo=/照片|实景|外观图|效果图|现场图/.test(q);
    const group=photo?'gallery':/导览/.test(q)?'maps':/示意图/.test(q)&&p.diagrams?.length?'diagrams':p.drawings.length?'drawings':'diagrams';
    const assets=p[group]||[];
    const filter=group==='drawings'&&graphic.test(q)?formFilters.find(([pattern])=>pattern.test(q))?.[1]:null;
    const section=/屋顶|屋盖|屋面|气流|通风|降温|采光|遮阳|西晒|排热|怎么画|层高/.test(q);
    const ranked=assets.map((asset,i)=>({id:p.id,group,i,score:query.score(normalize(asset.title))+(filter?.test(asset.title)?25:0)+(section&&/剖|通风|气流/.test(asset.title)?3:0)}))
      .sort((a,b)=>b.score-a.score);
    const matches=filter?ranked.filter(entry=>filter.test(assets[entry.i].title)):[];
    return {group,assets,ranked:matches.length?matches:ranked,missing:filter&&!matches.length};
  }
  function describeImages(p,v,q) {
    if(v.group==='gallery') return p.id==='ky2'?'这是未建成的竞赛方案，以下 '+v.assets.length+' 张为方案图，没有建成实景。':'图库有 '+v.assets.length+' 张项目照片或效果图。';
    if(v.group==='maps') return v.assets.length?'有 '+v.assets.length+' 张公开导览图，可点击放大。':'资料库里暂时没有这个项目的导览图。';
    if(!p.drawings.length) return '暂未收录可核实的原始图纸。下方为依据项目说明绘制的原理示意，无比例，不能据此量取尺寸。';
    if(v.group==='diagrams') return '下方为自绘原理示意，无比例。';
    const first=v.assets[v.ranked[0]?.i]?.title;
    const note=/施工图|全套/.test(q)?'目前只有公开图版，无法确认是全套施工图。':v.missing?'没有找到单独标注为该类型的图纸。':'';
    return note+'已收录 '+p.drawings.length+' 张图纸或分析图。'+(first?'可先看《'+first+'》。':'');
  }
  function fact(row,q,query) {
    const {p,key,notes}=row;
    const specific=archive.specific(row,q);
    if(specific)return specific;
    const who=/谁设计|设计师是谁|建筑师是谁|谁的作品|哪位建筑师|设计团队/.test(q);
    if(who||/哪[座个]城市|地点|位于|哪年|哪一年|何时|什么时候|年份|建[于成]时间|哪国|\d{4}年.*建成|(?:在哪里|在哪儿|在哪|哪里)(?:呢|啊|呀|建的|建成的)?$/.test(q)){
      return [p.name+'位于'+p.city+'，项目年份为 '+p.year+'。', '资料库将该项目收录在'+roles[key].name+'的作品中。',who&&notes.基本信息?.includes('合作')?notes.基本信息.split('。')[0]+'。':''].join('');
    }
    if(/来源|出处|链接|参考文献/.test(q))return '项目来源为 '+p.source+'。下方可打开资料页，单张图纸的出处见放大预览。';
    const area=/面积|平方|占地|^(它)?有?多大/.test(q);
    const cost=/造价|多少钱|花费|预算多少|投资额|成本/.test(q)&&!/控制|降低|优化|怎么省/.test(q);
    const energy=/节能率|年能耗|耗电量|节省多少|节能多少|节约多少|减碳多少|能耗多少/.test(q);
    const floors=/几层|多少层/.test(q);
    const height=/多高|高度/.test(q);
    if(area||cost||energy||height||numberQuery.test(q)){
      const unit=area?/平方米|㎡|m²|公顷|英亩/:cost?/万元|美元|欧元|造价约/:energy?/%|千瓦时|kWh|一半/:floors?/\d+\s*层/:height?/\d\s*(?:m|米)\s*高|高约?\s*\d+[\d.]*\s*(?:m|米)/:/\d+\s*(套|人|栋|间|个|座)/;
      const data=compact([notes.基本信息,notes.方法线索,notes.设计动作,p.intro,p.design,p.technical,p.green,p.strategy])
        .filter(s=>unit.test(s)&&/\d|一半/.test(s)).sort((a,b)=>query.score(normalize(b))-query.score(normalize(a)));
      if (data.length && (area||cost||energy||height||floors||query.words.some(w=>data[0].includes(w)))) {
        return data[0]+(energy&&notes.核验要求?'\n'+notes.核验要求:'');
      }
      if(!/如何|怎么|哪些|有什么|看图/.test(q))return '现有档案没有足够信息确认这个数值。'+(energy?'需要同一计量边界的基准数据和运行记录。':'可从下方项目来源核对原始记录，不能从无比例图估算。');
    }
    return '';
  }
  function bestText(row,q,query) {
    const {p,notes}=row;
    const risk=/缺点|局限|风险|不足|问题在哪|隐患|弊端|代价|限制|怎么验证|核验|实测|注意什么|有什么坑/.test(q);
    if(risk)return notes.核验要求||notes.不可直接外推||p.technical;
    if(/理念|出发点|核心思想/.test(q))return p.concept;
    if(/选址|场地|地形/.test(q))return p.site;
    if(/绿建|绿色策略|绿色建筑|可持续/.test(q)&&!query.words.length)return p.green;
    const parts=compact([notes.方法线索,notes.设计动作,notes.情境与动作,p.strategy,p.design,p.intro,p.concept,p.technical,p.site,p.green,notes.方法意义,notes.社会与评价背景,notes.可迁移教训]);
    const scored=parts.map((s,i)=>({s,weight:query.score(normalize(s))+(i===0?2:0)+
      (/为什么|为何|怎样|怎么|如何|原理|通风|排热|采光|遮阳|改造/.test(q)&&s===notes.方法线索?3:0)+
      (/改造/.test(q)&&s===notes.设计动作?4:0)+
      (/通风|透气|换气|风路|排热|闷/.test(q)&&/通风|换气|气流|导风|穿堂风|风塔|排热|热空气|开口|推拉门|进风/.test(s)?8:0)+
      (/结构|技术|构造|材料|节点|维护/.test(q)&&s===p.technical?2:0)}));
    return scored.sort((a,b)=>b.weight-a.weight)[0].s;
  }
  function review(q,evidence,topics) {
    const keys={resource:'resource',sun:'sun',light:'sun',heat:'sun',winter:'sun',air:'air',flex:'flex',cycle:'material',material:'material',timber:'material',earth:'material'};
    const ids=compact(topics.map(k=>keys[k]));
    const check=criteria.map((c,i)=>({c,left:c.evidence.filter((_,j)=>!evidence[i]?.[j])}));
    const picked=ids.length?check.filter(item=>ids.includes(item.c.key)):check.filter(item=>item.left.length).slice(0,2);
    const count=check.reduce((sum,item)=>sum+item.left.length,0);
    const notes=ids.length?[]:[count?'按当前勾选，还有 '+count+' 项证据待补。':'所有证据都已勾选，请结合原图复核实际位置和尺寸。'];
    for (const {c,left} of picked) notes.push(c.title+' · '+(left.length?'先'+left[0]+'。':'已勾选完整。')+'\n'+c.probe);
    return notes.join('\n\n')+'\n\n判断只依据文字说明和勾选记录，未自动识别图像。';
  }

  function answer(options) {
    const reply=respond(options);
    const nickname=options.previous?.context?.nickname;
    if(nickname&&reply.intent!=='reset'&&!reply.context.nickname)reply.context.nickname=nickname;
    return reply;
  }
  function respond({question,who,mode='idea',projectId,url='',previous,evidence=[]}) {
    const q=normalize(question);
    const role=roles[who];
    const pinned=byId[projectId]||resolveURL(url);
    const turn=chatTurn(q,who,previous,mode,pinned,question);
    if(turn)return turn;
    const state=findCases(q,who,previous?.context,pinned);
    if(previous?.context?.directory&&/第[一二三四五六七八1-8]位/.test(q)&&/代表作|哪些作品|项目|作品集/.test(q)) {
      const n=q.match(/第([一二三四五六七八1-8])位/)[1];
      const owner=previous.context.directory[(Number(n)||'一二三四五六七八'.indexOf(n)+1)-1];
      if(roles[owner])return respond({question:roles[owner].name+'的代表作有哪些？',who,mode,projectId,url,evidence});
    }
    let {rows,topics}=state;
    const {query,subject,authors,named,list,explicit,follow,ordinal,other}=state;
    const result={a:'',refs:[],images:[],context:{ids:[],topics:[]},suggestions:[]};
    const parts=[];
    const output=()=>{
      result.a=compact(parts).join('\n\n');
      result.context={author:authors.length===1?authors[0]:undefined,...result.context};
      result.context.ids=result.refs;
      result.context.topics=topics;
      return result;
    };
    const preset=mode==='idea'&&role.questions.find(r=>normalize(r[1])===q);
    if(!preset&&!url&&mode!=='review'){
      const found=archive.ask(q,who,previous?.context,state,pinned);
      if(found)return found;
    }
    if(!preset&&!pinned&&!url&&mode!=='review') {
      const brief=designTurn(question,q,previous,who,state);
      if(brief)return brief;
    }
    if(preset){
      rows=[byId[projects[who][preset[3]].id]];
      parts.push(preset[2]);
      result.intent='preset';
    }
    if (mode==='review') {
      parts.push(review(q,evidence,topics));
      if (!topics.length||/该先补|还缺|证据清单|已勾选/.test(q)) {
        rows=[];
        result.suggestions=['帮我检查通风路径','遮阳应该怎么画？'];
        return output();
      }
    }
    const personal = change.test(subject)||humid.test(subject)||sealed.test(q)||/我的|我要|我想(?!知道|了解|问|看|查)|我在|我有|我们|准备做|帮我设计|预算有限|没有预算|如何应用|如果|换成|怎么改(?!造)|如何改(?!造)|优化|借鉴|启发|推荐做法|建议|怎么验证|怎么办|推荐.*(?:措施|策略|办法|做法|方法)/.test(q);
    const method=/理念|设计方法|设计流程|怎么做方案|如何做方案|你的风格|擅长|设计思路|你是谁|介绍.{0,4}自己|你能做什么|你是做什么|个人简介|帮我.{0,4}方案/.test(q);
    if (mode!=='review'&&!preset&&!pinned&&!named.length&&!follow&&!topics.length &&
        (method || authors.length&&!list)) {
      for(const k of authors.length?authors:[who]){
        const r=roles[k];
        const steps=/方法|流程|思路|做方案/.test(q)?designNotes.methods[k].map(m=>m.title).join(' → '):'';
        parts.push(r.name+'关注'+r.focus+'。'+r.bio+(steps?'\n\n'+steps:'')+(/方法|流程|思路|理念|风格|做方案/.test(q)?'\n'+r.review:''));
      }
      result.context={kind:'profile',author:authors[0]||who};
      result.intent='profile';
      result.suggestions=['有哪些代表作？','举个例子'];
      return output();
    }
    if (url&&!pinned&&!named.length) parts.push('未读取外部网页。以下只依据你输入的文字和本地案例。');
    const unknownTitle=!named.length&&!authors.length&&!list&&!pinned&&
      /^(?:请|帮我|能否)?(?:介绍|分析|解读|讲讲|介绍一下|说说|看看)?[\p{L}]{2,10}(?:别墅|大厦|博物馆|美术馆|图书馆|小学|机场|大剧院|体育馆)(?:的)?(?:图纸|照片|平面图|剖面图|设计师|建筑师|在哪里|谁设计的|怎么样)?$/u.test(q)
      && !/如何|设计|怎么|想做|推荐|需要|帮我做|我的|乡村|低碳|绿色|通风|遮阳|采光|节能/.test(q);
    if (mode!=='review'&&!preset&&(!rows.length||unknownTitle)){
      result.intent='unmatched';
      if (ordinal!==null) parts.push('上轮没有对应的案例。可以直接输入项目名称，或先让我推荐几个选项。');
      else if (unknownTitle) parts.push('没有匹配到这个项目的档案。可以换用中英文全名，或贴出项目说明并指出你最想了解的做法。');
      else if(state.general)parts.push('这个问题超出了建筑案例库的范围。启用 AI 对话后，可以直接接着聊这个话题。');
      else if(graphic.test(q)) parts.push('想看哪座建筑的图纸？可以输入项目名和图纸种类，例如“关西机场的剖面图”。');
      else parts.push('我还不确定你想了解哪一部分。可以再说一句背景吗？');
      result.suggestions=['你能帮我做什么？','聊聊你的设计方法'];
      return output();
    }
    const showImages=graphic.test(subject);
    const justImages=showImages&&!/为什么|原理(?!示意图)|怎么|怎样|如何|解释|分析|不同|对比|有哪些特点/.test(subject);
    const compare=state.compare||named.length>1;
    result.intent=result.intent||(mode==='review'?'review':justImages?'pictures':compare?'compare':list?'list':explicit?'case':'advice');
    const detailed=follow&&/展开|详细|细说|继续|多讲|深入|还有呢|还有什么|具体说|具体一点|具体点|再说说/.test(q);
    const isAdvice=(personal||mode==='review'||(!explicit&&!list&&!compare&&!other))&&!justImages&&!preset;
    if (isAdvice&&!preset) {
      const {b}=readBrief(question,previous?.context?.brief);
      if (!explicit && b.use && (personal||b.seats||b.area||b.budget)) {
        result.context.brief=b;
        result.context.summary=summary(b);
      }
      const adviceText=advice(subject,topics,who,query);
      if (!adviceText.length && rows.length===1 && personal) adviceText.push(rows[0].p.action);
      if (compare && rows.length>1 && /更适合|怎么选/.test(subject))
        adviceText.unshift('从现有资料还无法判定哪一个在你的场地表现更好。建议用同一组天气、人数和使用时段来比较。');
      if(adviceText.length) {
        parts.push(adviceText.join('\n\n'));
        if(!explicit&&!list&&!other&&!compare&&!showImages&&mode!=='review'&&
            (state.wantsAdvice||personal)&&!/案例|参考|举例|项目|实例/.test(subject))rows=[];
      }
    }
    if (!explicit && !preset && rows.length===1 && !query.words.length && !topics.length && !list) rows=[];
    if (list&&rows.length>3&&!/代表作|作品集|所有|全部/.test(q))rows=rows.slice(0,3);
    for (const row of rows) {
      const {p,key,notes}=row;
      result.refs.push(p.id);
      const v=visuals(p,subject,query);
      const detail=(explicit&&!list&&!other&&!showImages&&!isAdvice&&!preset)?fact(row,subject,query):'';
      if (detail) result.intent='fact';
      let text=detail||bestText(row,subject,query);
      if (justImages) text=describeImages(p,v,subject);
      else if (compare && personal && previous?.a?.includes(text)) text=notes.核验要求||notes.可迁移教训||p.action;
      else if (!detail && (detailed || previous?.a?.includes(text)&&follow&&ordinal===null)) {
        const more=compact([p.technical,notes.可迁移教训,p.site,p.action,p.green]).filter(s=>!previous?.a?.includes(s));
        text=more.sort((a,b)=>query.score(normalize(b))-query.score(normalize(a))).slice(0,2).join('\n')||p.action;
      } else if (isAdvice&&!showImages&&!explicit && !query.score(normalize(text)) && !topics.includes('air')) text=p.design;
      if (p.id==='ky2'&&!justImages&&!text.includes('未建成')) text+=' 这是未建成的竞赛方案，数字是设计目标。';
      if (p.id==='nf2'&&text.includes('85%')&&!text.includes('独立实测')) text+=' 该比例缺少独立实测佐证。';
      if (other && previous?.refs?.length) {
        const peer=byId[previous.refs[0]];
        const shared=peer?.p.tags.split('、').filter(t=>row.main.includes(normalize(t)));
        if (shared?.length) parts.push('可以对照「'+peer.p.name+'」看看两者如何处理'+shared.slice(0,2).join('和')+'。');
      }
      const label=(rows.length>1?roles[key].name+' · ':isAdvice||preset||other?'参考案例 · ':'')+p.name;
      parts.push(text.startsWith(p.name)?text:label+'\n'+text);
      if (!detail && !justImages && !preset && !isAdvice && rows.length===1 && !detailed) {
        const extra=/风险|局限|缺点|注意|实测/.test(q)?p.action:
          (/如何|怎样|怎么|为什么|为何|原理|策略|影响|可行/.test(q)?(notes.核验要求||p.action):'');
        if(extra&&!text.includes(extra)&&!extra.includes(text))parts.push('核对时可以关注\n'+extra);
      }
      if (!detail&&(!list||rows.length<3)) {
        const max=rows.length>1?1:showImages?6:1;
        result.images.push(...v.ranked.slice(0,max).map(({id,group,i})=>({id,group,i})));
      }
    }
    if (compare&&rows.length>1&&!justImages) {
      const check=topics.map(t=>checks[t]).find(Boolean);
      const common=topicsOf(rows[0].main).filter(k=>rows.every(r=>topicsOf(r.main).includes(k)) && checks[k]);
      const axis=check||checks[common[0]];
      if(axis)parts.push('对照两套做法时，'+axis);
      else parts.push('可以并排核对两点\n'+rows.slice(0,2).map(row=>row.p.action).join('\n'));
    }
    if (rows.length) {
      const p=rows[0].p;
      const prompts=rows.length>1?['第一个案例有哪些图纸？','第二个案例要注意什么？']:
        [p.drawings?.length?'有哪些图纸可以看？':'能看原理示意图吗？','这个案例有什么局限？','用在我的方案里怎么验证？','再推荐一个类似案例'];
      result.suggestions=prompts.filter(t=>normalize(t)!==q&&!(showImages&&graphic.test(t))).slice(0,2);
    }
    if(!parts.length)parts.push(role.review);
    return output();
  }
  function evidenceFor(result) {
    return result.refs.slice(0,3).map(id=>{
      const {p,notes,key}=byId[id];
      return {name:p.name,architect:roles[key].name,year:p.year,city:p.city,design:p.design,strategy:p.strategy,green:p.green,
        site:p.site,technical:p.technical,notes,drawings:p.drawings.map(x=>x.title),source:p.url};
    });
  }
  return {answer,evidenceFor,source:archive.source,lookup:id=>byId[id]?.p};
})();
