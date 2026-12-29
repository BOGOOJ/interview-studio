// Highlight evidence in the user's answer. Never infer ownership or give a score.
(() => {
  'use strict';
  const labels = ['本人动作', '做法与取舍', '结果证据', '核验与边界'];
  const team = /我们|小组|团队|同事|\b(?:we|our team|my team)\b/i;
  const hypothetical = /计划(?:要|在|于|将|提升|提高|降|增|减|优化)|预计|预期|目标(?:是|为|值|达到|提高|提升)|打算|有望|争取|假设|如果|希望|接下来|我会|我将|\b(?:would|could|will|target|aim|plan|expect|hope|if)\b/i;
  const denial = /不(?:是|曾|负责|确定|清楚|知道|记得|能证明)|没有|没能|并非|不曾|无法|缺乏|缺少|忘了|(?:没|未)(?:曾|经|能|做|主导|设计|验证|用|负责|检查|复核|核对|参与|达|提高|提升|交付)|\b(?:not|never|no|without|cannot|didn['’]t|can['’]t)\b/i;

  // Match the actor separately from the verb. A teammate mentioned as a
  // recipient after the verb is different from a teammate doing the work.
  const firstPerson = /我(?!们|方|的团队|的小组)|本人/;
  const englishAct = /\bI\s+(?:(?:personally|first|then|also|independently|was responsible for)\s+){0,2}(?:built|wrote|created|designed|implemented|chose|replaced|tested|reviewed|checked|verified|measured|compared|interviewed|fixed|deployed|delivered|submitted|launched|reduced|increased|split|grouped|organized|led|analy[sz]ed|used|ran|added|changed|removed|switched|introduced|drafted|collected|prepared|identified|negotiated|managed|developed|reworked|filtered|updated|deduplicated|tracked|audited|debugged|refactored)\s+\S+/i;
  const acts = /设计|开发|实现|编写|重写|重构|拆分|排查|筛选|整理|去重|分组|搭建|配置|上线|发布|提交|交付|交给|发给|提出|决定|选择|选用|放弃|改用|制定|修改|调整|合并|修复|定位|优化|分析|维护|拆解|接入|建立|标注|标记|标出|列出|收集|汇总|统计|抽查|对照|测试|验证|复核|核查|核对|回滚|暂停|恢复|处理|协调|组织|访谈|调研|联系|跟进|回访|约定|谈判|说服|起草|撰写|画出|培训|讲解|演示|部署|检查|测量|测算|筛出|删除|分成|写了|做了|搭了|改了|跑了|查了|加了|改成|负责/;
  const generic = /^(?:我|本人)(?:个人|自己|当时|亲自|独立|主要|具体|直接|也|曾|来|还|就|负责)*(?:做了|优化了?|负责了?|处理了?|组织了?|协调了?)?(?:整个|一些|很多|几项|这个|这项|相关|各种|不少|了|过|全部|的|一个)*(?:事情|工作|优化|业务|活动|运营|项目|方案|内容|任务|部分|配合|沟通|一下|改进|推进|很多事|东西|一切|贡献|所有工作)?$|(?:相关的?事情|相关的?工作|做了很多)$|^I (?:did|led|managed|built) (?:it|everything|the project|the work)$/i;
  function personalAction(c) {
    if (generic.test(c)) return null;
    const actor = c.match(firstPerson);
    if (!actor) return c.match(englishAct);
    const rest = c.slice(actor.index + actor[0].length, actor.index + 45);
    const verb = rest.match(acts);
    if (!verb || verb.index > 22 || team.test(rest.slice(0, verb.index))) return null;
    if (/^(?:的|觉得|认为|认为是|知道|听说|看见|看到|建议|认为应该|需要|应该|让|请|希望)/.test(rest)) return null;
    if (/^负责的(?:同事|团队|小组|人|部门)/.test(rest)) return null;
    const object = rest.slice(verb.index + verb[0].length).replace(/^[了过]/, '').trim();
    return object.length >= 2 || /(?:把|将|按|对).{2,}/.test(rest.slice(0, verb.index)) ? actor : null;
  }

  const method = /(?:按(?!时|期|照计划)(?:照)?|基于|通过|依据|根据|使用|采用|改用|借助|利用|而非|换成|改为|放弃|取代|相比|权衡|优先|为了避免|考虑到|受限于|出于|由于|因为|所以|因此).{2,20}|(?:用|以).{1,12}(?:作为|代替|做|来|进行|分析|筛选|去重|分组|统计|实现|核对|检查|复核|处理|整理|定位)|先.{2,18}(?:再|然后|最后).{2,12}|(?:再将|再把|再按|再核对|再检查|然后|随后|接着).{2,14}|\b(?:using|via|by \w+ing|because|instead of|rather than|based on|due to|so that|to avoid|I (?:used|chose|compared|switched to))\s+\S+.{0,16}/i;
  // Numbers alone may be dates, job tenure or version numbers. Require a
  // measured shift, a count with a unit, or an observable delivered result.
  const change = /提升|提高|上升|下降|增长|增加|减少|缩短|降低|节省|节约|缩减|降至|降到|升至|升到|增至|增到|压到|达到|恢复到|修复|排除|解决|挽回|追回|成交|签下|新增|留住|找回|回收|筛出|标出|发现|拦截|交付|产出|获得|reduced|increased|grew|rose|saved|decreased|dropped|fell|cut|fixed|resolved|closed|won|delivered|improved|eliminated|recovered/i;
  const value = /\d{1,7}(?:[.,]\d{1,4})?\s*(?:[%％]|个?百分点|倍|万元?|元|人|条|单|次|份|个|家|笔|页|项|例|件|张|名|天|小时|分钟|秒|毫秒|ms\b|s\b|hours?\b|minutes?\b|seconds?\b|points?\b|users?\b|orders?\b|errors?\b|tickets?\b|cases?\b|customers?\b)/i;
  const shifted = new RegExp('(?:' + change.source + ')[^\\d]{0,18}' + value.source, 'i');
  const measured = new RegExp(/(?:率|耗时|复购|转化|营收|收入|延迟|时长|准确度|销量|订单数|人数|满意度|覆盖|留存|回款|conversion|retention|latency|accuracy)\s*(?:是|为|达|有|共|仅|为期|was|is|of|at|reached)?\s*/.source + value.source, 'i');
  const compared = /(?:从|由|from\s+)\s*\d[\d.,]*[^\d年月日]{0,10}(?:到|至|变为|变成|→|->|to\s+)\s*\d[\d.,]*(?![\d年月日])/i;
  const yearRange = /(?:19|20)\d{2}\s*(?:到|至|→|->|to)\s*(?:19|20)\d{2}\b/i;
  const observed = /(?:只生成|仅生成|只剩|还剩|只有|仅有|记录显示|实测|实际完成)\s*\d+\s*(?:人|例|次|条|笔|单|份|个|项|件|名|家)/;
  const delivered = /(?:通过了?|完成了?|获得了?).{0,8}(?:验收|评审|签收|批准|签约|认证|客户确认)|(?:客户|用户|同事|主管|导师|老师|负责人|团队|对方|评委|业务方|门店).{0,8}(?:签收|采纳|确认收到|签约|开始使用|验收|续约|采用|批准|认可|邮件确认)|(?:提交|交付|交给|发给|发布|上线|产出|交出|整理出|提供了).{0,14}(?:清单|名单|工单|表格|报表|报告|原型|文档|流程图|手册|脚本|看板|版本|方案|规范|清册|记录|功能|复盘|模板|表单)|(?:报告|清单|名单|文档|原型|报表|方案|脚本|版本|模板|功能|表格|看板).{0,7}(?:交给|发给|提交给|被采纳|获批|上线|通过验收|投入使用)|\b(?:approved by|accepted by|signed off by|adopted by|delivered (?:a |the )?(?:report|prototype|dashboard|script|list)|passed (?:acceptance|review|tests)|(?:client|team|customer) (?:approved|adopted|accepted|signed))\b/i;
  const verification = /(?:核对|对照|抽查|复核|查阅|交叉检查|比对|回放|核验|抽样|复算|复测|复查|重跑|复现|查了|检查了?|验证了?).{0,17}(?:记录|日志|名单|订单|数据|结果|回执|清单|发票|反馈|编号|报表|明细|样本|工单|接口|账单|单据|用例|原件|截图|问卷|签名|交付物|需求|证据|指标|时长|转化率|准确率|错误率|复购率|异常|版本|报价|学号|告警|代码|行为|时间|金额|人数|来源|信息|表格|原文|文件|表单|差异|\d+\s*[名个条笔人份单页家次项例件])|(?:对照组|实验组|控制组|同口径|同一口径|相同口径|同一批|同批次|以.{1,10}为分母|分母(?:是|为|取)|统计范围(?:是|为)|回归测试|交叉验证|A\s*\/\s*B\s*测试|本人确认)|\b(?:verified|cross.checked|audited|checked|reviewed|compared|retested|tested|validated|measured|reconciled)\s+.{0,25}\b(?:logs?|records?|receipts?|orders?|results?|samples?|data|reports?|entries|invoices?|metrics?|tests?|cases?|baseline|tickets?|accounts?)\b|\b(?:control group|matched cohort|same cohort|A\/B test|regression test)\b/i;
  // Explicit limits can be valuable even when phrased as negatives.
  const boundary = /(?:不能|无法|难以|没法|尚不能|不敢|没有办法)(?:直接|完全|单独|据此|仅凭.{0,6})?(?:排除|证明|归因|断定|确认|保证|代表|推断|说明|全归功|算成交).{0,20}|(?:仅限于|只统计|仅统计|只覆盖|仅覆盖|只适用于|只代表|只说明|不包含|不包括|未计入|不计入|不代表|不能算作|不归我负责|不属于我的职责|由同事负责|由团队负责|可能受|还有.{1,6}影响|样本仅|样本只有|只是原型|尚未上线|还没上线|尚未签约|还没签约|未设对照组|没有对照组).{0,16}|\b(?:cannot|can['’]t|could not|couldn['’]t|does not|did not)\s+(?:rule out|attribute|prove|establish|demonstrate)\s+\S+|\b(?:limited to|only measured|only included|may have affected|may have been affected by|outside my role|correlation only)\b/i;

  const follow = [
    ['如果只讲你亲手做的那一步，你把什么交给了谁？', '把一个集体动作改写成“我做了什么，谁接着做了什么”，只写亲历的部分。'],
    ['当时你根据什么选了这个办法，放弃了哪种替代方案？', '补一条真实限制，说明为什么选这个办法、放弃了什么。'],
    ['做完以后，谁能从哪份交付物或记录里看到变化？', '有数据就补基准和结果，没有数字就说交付了什么、谁验收了。'],
    ['你怎么核对这个结果，哪些影响还不能排除？', '补一个实际核对动作或适用范围，没验证过的部分就明确说不知道。']
  ];
  const order = new Map([
    ['个人贡献', [0, 2, 1, 3]], ['过程还原', [1, 0, 2, 3]],
    ['异常处理', [1, 3, 0, 2]], ['结果证据', [2, 3, 0, 1]], ['方法取舍', [1, 3, 0, 2]]
  ]);
  const tailored = new Map([
    ['个人贡献', ['如果换掉你，团队会少掉哪一次判断或哪份交付？', '分别说清你和接手人做的事情，别把集体结果全归到自己身上。']],
    ['过程还原', ['上一环节交来什么，你先检查哪一项，之后又交出了什么？', '选一次真实输入，按处理顺序讲到下一个人接手。']],
    ['异常处理', ['第一次发现异常时，你先暂停了哪一步，又怎么确认恢复了？', '从一个可观察的信号说起，补上处理顺序和一次复查。']],
    ['结果证据', ['这个结果和什么基准比较，原始记录在哪里？', '补上统计范围、前后变化或能让别人复核的实际交付。']],
    ['方法取舍', ['什么限制让你放弃了另一种做法？', '讲清两个可选方案、一个真实约束和你愿意承担的代价。']]
  ]);

  function excerpt(clause, match) {
    // Preserve the exact text, including internal whitespace, without slicing emoji.
    const prefix = Array.from(clause.slice(0, match.index)).length;
    const chars = Array.from(clause);
    const start = Math.max(0, Math.min(prefix - 5, chars.length - 34));
    return chars.slice(start, start + 34).join('').trim();
  }

  function review(text, dimension) {
    const checks = labels.map(label => ({label, hit: false, quote: ''}));
    const clauses = String(text ?? '').slice(0, 5000)
      .split(/[。！？!?；;，\n\r]+|[.,](?!\d)/u).map(s => s.trim()).filter(Boolean);
    let collective = false;
    function mark(i, clause, match) {
      if (!match) return;
      // Prefer another supporting fragment when several checks cite the same line.
      if (checks[i].hit && !checks.slice(0, i).some(c => c.quote === checks[i].quote)) return;
      const quote = excerpt(clause, match);
      if (checks[i].hit && checks.slice(0, i).some(c => c.quote === quote)) return;
      checks[i] = {label: labels[i], hit: true, quote};
    }
    for (const c of clauses) {
      collective ||= team.test(c);
      if (/[【】]|\{\{/.test(c) || hypothetical.test(c)) continue;
      mark(3, c, c.match(boundary));
      if (denial.test(c)) continue;
      mark(0, c, personalAction(c));
      mark(1, c, c.match(method));
      mark(2, c, (!yearRange.test(c) && c.match(compared)) || c.match(shifted) || c.match(measured) || c.match(observed) || c.match(delivered));
      mark(3, c, c.match(verification));
    }
    const priority = order.get(dimension) || [0, 1, 2, 3];
    const missing = priority.find(i => !checks[i].hit);
    let prompt = follow[missing];
    if (missing === undefined) {
      prompt = ['换一个条件，这个做法会在哪种情况下失效？', '试着脱稿再讲一遍，保留最关键的个人动作、依据和限制。'];
    } else if (missing === 0 && collective) {
      prompt = ['你说到团队的工作，其中哪一步是你亲手完成的？', '把“我们”拆开，用“我做了……，同事负责……”讲清分工。'];
    } else if (missing === priority[0] && tailored.has(dimension)) {
      prompt = tailored.get(dimension);
    }
    return {checks, next: prompt[0], tip: prompt[1]};
  }
  globalThis.studioFeedback = Object.freeze({review});
})();
