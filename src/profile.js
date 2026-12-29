// Local extraction. Do not infer achievements, or copy the original file into the output.
(function(g){
  'use strict';
  const rx = {
    tech:/后端|前端|全栈|模型开发|大语言模型|技术研发|开发了|开发工程|研发工程|软件工程|测试工程|运维工程|算法|深度学习|数据工程|大模型|编程|程序员|架构师|机器学习|多模态|智能体|人工智能|爬虫|[a-z]+开发|代码|数据库|接口(?:开发|延迟|响应|耗时|性能|压测)|压测|QPS|P9[59]|高并发|(?:^|[^a-z])(?:langchain|llms?|rag|javascript|typescript|python|java|software|developer|programmer|machine learning|data (?:engineer|scientist)|apis?|backend|frontend|back-end|front-end|full[ -]?stack|devops|sql|kubernetes|microservices?|latency)\b/i,
    product:/产品经理|产品设计|需求分析|产品助理|产品负责人|原型|产品规划|用户研究|竞品分析|需求评审|产品迭代|\b(?:prd|product (?:manager|management|designer|owner|lead)|user research|prototype|usability|roadmap|ux design)\b/i,
    operations:/会员|活动策划|运营|增长|留存|复购|新媒体|用户召回|私域|社群|投放|拉新|电商|转化率|获客|\b(?:growth|operations|retention|activation|conversion|marketing|campaigns?|social media|e-commerce|acquisition)\b/i,
    sales:/大客户|销售|商务拓展|渠道经理|客户经理|售前|拜访|签约|商机|回款|续约|客户成功|\b(?:sales|account (?:executive|manager)|business development|prospecting|customer success|renewals?|leads?|sales pipeline|closed \d+ deals?|prospects?)\b/i
  };
  const job = /求职意向|目标职位|意向岗位|应聘岗位|求职岗位|目标岗位|意向职位|求职方向|目标方向|应聘职位|意向职务|期望岗位|期望职位|应聘方向|求职目标|\b(?:target|desired|preferred)\s+(?:position|role|job)|\b(?:career objective|job objective|applying for)\b/i;
  const action = /负责|主导|设计|实现|开发|提出|分析|参与|产出|交付|改进|优化|协作|搭建|统筹|组织|独立|完成|推进|实施|带领|建立|处理|策划|解决|维护|编写|验证|发现|使用|制定|执行|推动|牵头|管理了|对接|跟进|整理|复盘|协调|调研|落地|上线|研发了|担任|协助|规划了|构建|\b(?:led|built|improved|managed|developed|designed|implemented|raised|drove|increased|reduced|decreased|optimized|shipped|launched|organized|coordinated|collaborated|delivered|created|wrote|closed|grew|analy[sz]ed|supported|maintained|worked|achieved|automated|deployed|tested|helped|negotiated|ran|contributed|conducted|owned|responsible for)\b/i;
  const sample = '求职意向：会员运营\n项目经历\n参与会员召回活动，复购率从 20% 提升至 25%。\n负责整理三家门店的会员名单，按最近购买时间分组，给门店提供分组回访清单。\n发现重复登记会造成重复触达，和门店核对后按会员编号去重，每周复盘退订反馈。\n使用电子表格跟踪各组到店情况，在例会上讨论下一轮改进方向。';
  const labels = {tech:'软件与算法',product:'产品经理',operations:'增长与运营',sales:'销售与商务',general:'通用与应届'};
  const section = /(?:工作经历|工作内容|工作经验|工作职责|主要职责|项目经历|项目经验|项目描述|项目职责|实习经历|校园经历|个人经历|专业技能|教育背景|个人简介|自我评价|教育经历|\b(?:work experience|experience|employment history|professional summary|projects?|education|skills)\b)[ \t]*[：:]/i;
  const meta = /个人信息|基本信息|联系方式|联系电话|联系邮箱|联系地址|现居地址|家庭地址|通讯地址|现居地|现居住地|现居|住宅地址|住址|地址|姓名|手机号?|身份证(?:号码?)?|身份证明|证件编号|证件(?:号码?)?|护照(?:号码?)?|电话|邮箱|电子邮件|性别|年龄|户籍|籍贯|居住地|生日|出生(?:日期|年月)?|政治面貌|婚姻状况|民族|微信(?:号)?|邮编|QQ(?:号码?)?|\b(?:full name|name|e-?mail|mobile|telephone|phone|address|postal code|birthday|location|date of birth|dob|nationality|resident address|gender|age|contact|passport|wechat|linkedin|github|national id|id number)\b/i;
  const markers = /\[(?:电话|邮箱|证件|姓名|地址|联系方式|链接|个人信息|机构)\]/g;
  const header = /^(?:简历|个人简历|个人资料|个人信息|基本信息|教育背景|教育经历|工作经历|工作经验|工作职责|主要职责|项目名称|项目经历|项目经验|实习经历|个人简介|校园经历|获奖经历|自我评价|专业技能|个人技能|职业技能|职业目标|联系方式|个人总结|(?:professional |work |employment )?(?:experience|skills|history|summary)|education|projects?|curriculum vitae|resume|résumé|achievements|contact information)[：:]?$/i;
  const word = /[A-Za-z\u3400-\u9fff]{2}/;

  // High-recall heuristic for recognisable institution names. Also available independently.
  function maskOrganizations(value){
    return String(value ?? '')
      .replace(/(?:[\u3400-\u9fffA-Za-z0-9·&（）()]{1,45}?)(?:股份有限公司|有限责任公司|有限公司|公司|集团|事务所|研究院|研究所|大学(?!生|习)|学院|学校|中学|医院|银行|工作室)/g, value=>{
        // Preserve an action prefix, but never the words forming the identifiable organisation.
        const prefix=value.match(/^(?:(?:曾经?|任职|工作|实习|就职|毕业|就读|服务|供职|受聘|兼职|入职|加入|协助|支持|负责|参与|目前|现|我|本人)?(?:于|在|为|与|向|给|从|加入|对接|负责|参与|推动|联系|协调|服务|支持|协助))(?=.{3})/);
        return (prefix?.[0]||'')+'[机构]';
      })
      .replace(/\b(?:University|College|Institute)\s+of\s+(?:[A-Z][A-Za-z&.'-]{0,32}\s+){0,3}[A-Z][A-Za-z&'-]{0,32}\b/g,'[机构]')
      .replace(/\b(?:[A-Z][\w&.'-]{0,32}[ \t]+){1,6}(?:Co\.?,? +Ltd|Inc|Corporation|Corp|Company|LLC|Ltd|Limited|University|College|Institute|School|Group|GmbH|Labs|Technologies)\b/g,'[机构]')
      .replace(/\b(?:Employer|Company|School|University)[ \t]*[:：][ \t]*[^\n,，|｜;；。\t.]+/gi,'[机构]')
      .replace(/(?:公司名称|所在公司|就职单位|工作单位|毕业院校|学校名称|学校|院校|公司)[ \t]*[:：][ \t]*[^\n丨|｜，,。；;、\t ]{1,60}/gi,'[机构]')
      .replace(/(?:\[机构\]){2,}/g,'[机构]');
  }

  // Replace direct identifiers before any text is scored, even for role and focus fields.
  function clean(value){
    return String(value ?? '').replace(/\r\n?/g,'\n')
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'')
      .replace(/[０-９＠＋]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
      .replace(/[A-Z0-9_.+-]{1,100}[ \t]{0,4}@[ \t]{0,4}[A-Z0-9.-]{1,100}\.[A-Z]{2,}/gi,'[邮箱]')
      .replace(/(?:https?:\/\/|www\.|(?:github|linkedin)\.com\/)[^\s|｜，。；、！？]+/gi,'[链接]')
      .replace(/(?<!\d)\d{6}[ -]?\d{8}[ -]?\d{3}[\dxX](?!\d)|(?<!\d)\d{15}(?!\d)/g,'[证件]')
      .replace(/(?<!\d)(?:\+?86[ -]?)?1[3-9]\d[ -]?(?:\d{4}|[*＊]{4})[ -]?\d{4}(?!\d)/g,'[电话]')
      .replace(/(?<!\d)(?:\+?\d{1,3}[ .-]?)?(?:\(\d{2,4}\)|（\d{2,4}）|0\d{2,3}|\d{3})[ .-]?\d{3,4}[ .-]?\d{4}(?!\d)/g,'[电话]')
      .replace(/(?:\+|00)\d{1,3}(?:[ -]?\d){7,12}(?!\d)/g,'[电话]')
      .replace(/(?:微信(?:号)?|QQ(?:号)?|WeChat|Telegram|WhatsApp)[ \t]*[：:]?[ \t]*[-\w.@+]{3,64}/gi,'[联系方式]')
      .replace(/(?:本人姓名|姓[ \t]*名|我叫|我的名字是|(?:full )?name[ \t]*[:：]|my name is)[ \t]*[：:]?[ \t]*(?:[\u3400-\u9fff·]{2,5}|[a-z'-]+(?:[ \t]+[a-z'-]+){0,3})/gi,'[姓名]')
      .replace(/(?:[\u3400-\u9fff]{1,12}(?:省|市|区|县|镇|乡|街道|路|街|巷)){2,7}[\u3400-\u9fff\d\-号楼栋室单元]{0,20}/g,'[地址]')
      .replace(/\b\d{1,6}\s+(?:[A-Za-z.]+ +){1,5}(?:Street|St|Rd|Road|Lane|Ln|Avenue|Ave|Drive|Dr|Blvd|Boulevard)\b[^\n|｜;；。.]*/gi,'[地址]')
      .trim();
  }

  function inferRole(text){
    // The requested job outweighs the tools used in past positions.
    if(/产品经理|产品负责人|产品助理|产品设计|product (?:manager|owner|lead|designer)/i.test(text))return 'product';
    if(/客户经理|销售|商务拓展|售前|account (?:executive|manager)|sales|business development/i.test(text))return 'sales';
    if(/运营|增长|growth|marketing|operations/i.test(text))return 'operations';
    return Object.keys(rx).find(k=>rx[k].test(text));
  }
  const splitTitle=new RegExp('(?='+job.source+'|'+section.source+')','i');
  const metaStart=new RegExp('^(?:'+meta.source+')(?=[ \\t:：]|[\\d\\[])','i');
  const metaLabel=new RegExp('(?:'+meta.source+')[ \\t]*[:：]|(?:生日|出生(?:日期|年月)?|年龄|籍贯|户籍|现居地|住址|地址|证件号码|身份证号|性别|联系电话|联系方式|\\b(?:date of birth|birthday|dob|address|national id)\\b)[ \\t]+','i');
  const remainingAction=/(?:我(?:曾|主要)?|主要|独立)?(?:负责|主导|参与|参加|担任|推动|带领|协助|开发了|设计了|实现了|(?<=[，, ])(?:设计|整理|优化|提升|组织|搭建|使用|编写|开发|实现|完成))|\b(?:I\s+)?(?:led|built|managed|designed|created|developed|reduced|improved|launched|worked|delivered|implemented)\b/i;

  function parseResume(input,role='',track='',focus='',options={}){
    if(String(input??'').length>60000)throw Error('请将简历精简至 6 万字以内，优先保留项目和职责。');
    const scrub=value=>options?.maskOrganizations===false?clean(value):maskOrganizations(clean(value));
    const raw=scrub(input);
    if(!raw || (raw.match(/�/g)||[]).length>raw.length/10)throw Error('暂时读不到可用的简历文字。请复制正文，或先对扫描件做文字识别。');
    const field=value=>scrub(value).split(metaLabel)[0].replace(markers,' ').replace(/\s+/g,' ').trim();
    role=field(role).slice(0,50);
    focus=field(focus).slice(0,120);
    const terms=[...new Set(focus.toLowerCase().split(/[，、,\s/]+/).filter(Boolean))];
    const rows=[],seen=new Set();
    const sectionStart=new RegExp('^'+section.source,'i');
    let inferred='',titleHint='';
    const split=/\n|[●▪•◆丨|｜；;]|(?<=[。！？!?])|(?<=\.)\s+(?=[A-Z\u3400-\u9fff])/;
    for(const line of raw.split(split)){
      for(let text of line.split(splitTitle)){
        text=text.trim().replace(/^(?:[-*◦·#]+\s*|\d{1,2}[、.)）]\s+)/,'').replace(/\s+/g,' ');
        if(!text || header.test(text))continue;
        const target=text.match(job);
        if(target){
          const rest=text.slice(target.index+target[0].length).replace(/^[ ：:-]+/,'');
          const boundary=rest.search(remainingAction);
          const candidate=(boundary<0?rest:rest.slice(0,boundary)).split(/[、,，。！；\t\[]|[ ]{2,}/)[0];
          const name=field(candidate).replace(/[.:：。]+$/,'').trim();
          if(!inferred && name.length>=2 && name.length<=50)inferred=name;
          if(boundary<0)continue;
          text=rest.slice(boundary);
        }
        text=text.replace(sectionStart,'').trim();
        // A pasted PDF row can mix name, contact and work. Recover the work after the header.
        if(!text)continue;
        text=text.replace(/^(?:我是|本人是)[\u3400-\u9fff·]{2,5}(?=[，, ])/,'[姓名]');
        text=text.replace(/^(?:i am|i['’]m|my name is) +[A-Z][a-z'-]+(?: +[A-Z][a-z'-]+){1,3}(?=$|[,，. ])/i,'[姓名]');
        const secret=text.search(metaLabel);
        const maskAt=text.search(/\[(?:姓名|电话|邮箱|证件|链接|联系方式|地址)\]/);
        const firstMeta=Math.min(...[secret,maskAt,metaStart.test(text)?0:-1].filter(i=>i>=0));
        if(firstMeta<Infinity){
          const work=text.search(remainingAction);
          if(work>=firstMeta)text=text.slice(work);
          else if(work>=0 || action.test(text.slice(0,firstMeta)))text=text.slice(0,firstMeta);
          else continue;
          text=text.split(metaLabel)[0].split(/\[(?:电话|邮箱|证件|姓名|地址|联系方式|链接)\]/)[0].replace(markers,' ').trim().replace(/(?:联系方式|我的邮箱|邮箱|电话|微信|住址|地址|年龄)(?:为|是)?$/,'').replace(/[,，:：\s]+$/,'');
        }
        // Strip common contactless header forms, preserving occupational labels and facts.
        text=text.replace(/^(?:[\u3400-\u9fff·]{2,4}|[A-Z][a-z'-]+(?: [A-Z][a-z'-]+){1,3})[，, ]+(?=(?:男|女|[1-9]\d岁|负责|主导|参与|曾在|工作经历|Led\b|Built\b|Managed\b|Developed\b))/,'');
        if(/^(?:男|女|\d{2}岁|[12]\d{3}[./年-]\d{1,2}月?)(?:[，, ]|$)/.test(text)){
          const at=text.search(remainingAction);
          if(at<0)continue;
          text=text.slice(at);
        }
        if(header.test(text)||!text)continue;
        if(text.length<42 && !action.test(text) && !/[，。,！？；%％]/.test(text) && inferRole(text) && !titleHint)titleHint=text;
        const chunks=text.length>175?text.split(/(?<=[，,])\s*(?!\d)/):[text];
        for(let s of chunks){
          s=s.trim();
          if(s.length>360)throw Error('有一段经历超过 360 字且没有清楚分句。请把它按项目或动作分行后重试。');
          const meaningful=s.replace(markers,'').trim();
          if(meaningful.length<5 || seen.has(s)||!word.test(meaningful)||header.test(meaningful))continue;
          if(/^(?:[A-Za-z][a-zA-Z'-]+ ){1,3}[A-Za-z][a-zA-Z'-]+\.?$/.test(meaningful) && !inferRole(s) && !action.test(s))continue;
          const tags=Object.keys(rx).filter(k=>rx[k].test(s));
          const metrics=s.match(/\d+(?:[,，]\d{3})*(?:\.\d+)?\s*(?:[%％]|个百分点|小时|万元|分钟|万次|万人|毫秒|倍|人|天|家|元|次|秒|个|笔|条|单|台|份|套|页|deals?\b|leads?\b|ms\b|seconds?\b|minutes?\b|hours?\b|days?\b|users?\b|clients?\b|customers?\b|orders?\b|requests?\b|percent(?:age points?)?\b)/gi)||[];
          if(!action.test(s) && !metrics.length && !tags.length && meaningful.length<8)continue;
          seen.add(s);
          const lower=s.toLowerCase();
          const relevance=terms.filter(t=>lower.includes(t)).length;
          const score=relevance*10 + (metrics.length?3:0)+ (action.test(s)?4:0) + (meaningful.length>=20?2:0) + (tags.length?1:0);
          rows.push({text:s,metrics,tags,score});
        }
      }
    }
    role=role || inferred;
    if(!Object.hasOwn(labels,track)){
      const order=Object.keys(rx).map(k=>[k,rows.filter(r=>r.tags.includes(k)).length]);
      order.sort((a,b)=>b[1]-a[1]);
      track=inferRole(role)||inferRole(titleHint)||(order[0][1]>0?order[0][0]:'general');
    }
    const shortlist=rows.filter(x=>x.score>=2);
    const pool=shortlist.length?shortlist:rows;
    if(!pool.length)throw Error('请补充一段具体经历。课程作业、实习或志愿活动都可以，例如“负责组织社团招新并复盘报名过程”。');
    const items=pool.sort((a,b)=>b.score-a.score).slice(0,24).map((v,i)=>({id:'E'+String(i+1).padStart(2,'0'),text:v.text,tags:v.tags,metrics:v.metrics}));
    return {role:role||labels[track],track,focus,items,omitted:rows.length-items.length};
  }
  function validateCourse(c){
    if(!c||c.books?.length!==11||!Array.isArray(c.questions)||!c.questions.length)throw Error('课程未生成完整，请重新生成。');
    const ids=new Set();
    for(const b of c.books){
      if(!b.lessons?.length)throw Error('教材尚有空章。');
      for(const l of b.lessons){
        if(!l.parts?.length||ids.has(l.id)||!l.title)throw Error('课程编号或正文异常。');
        ids.add(l.id);
      }
    }
    const dims=new Set();
    c.questions.forEach(q=>{
      if(!ids.has(q.lessonId)||!q.answer||!q.prompt||q.followups?.length<5)throw Error('题目或补课路径缺失。');
      dims.add(q.dimension);
    });
    if(dims.size!==5)throw Error('模拟面试维度不全。');
    return c;
  }
  g.studioProfile={parseResume,sample,labels,validateCourse,clean,maskOrganizations};
})(globalThis);
