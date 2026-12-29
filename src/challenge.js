// Public cards are rendered only from the built-in fictional scenarios.
// No pathname, profile, note, answer, user-selected role or score enters the canvas.
(function (g) {
  'use strict';
  const prompts = {
    operations:'复购率涨了 3 个百分点，怎么证明是你的功劳？',
    tech:'20 次并发只下一单，先查再写为什么还会重复？',
    product:'改期失败时，用户最想确认的到底是什么？',
    sales:'客户一开口就要降价，你先核对什么？',
    general:'34 份报名表，为什么不能直接按姓名去重？'
  };
  const example = key => g.studioScenarios.find(s=>s.track===key) || g.studioScenarios[0];
  const prompt = key => prompts[example(key).track];

  // Public links are constructed from the known Pages route, never from the
  // address bar's unfiltered path, query string, hash or a local file path.
  function links({protocol,hostname,pathname},track){
    if(protocol!=='https:' || !/^[a-z0-9][a-z0-9-]*\.github\.io$/i.test(hostname)
       || !/^\/interview-studio\/(?:index\.html)?$/.test(pathname)) return null;
    return {
      github:'https://github.com/'+hostname.split('.')[0]+'/interview-studio',
      challenge:'https://'+hostname+'/interview-studio/#demo='+example(track).track
    };
  }
  async function card(key) {
    const s=example(key);
    const canvas=document.createElement('canvas');
    canvas.width=1080;canvas.height=1350;
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('当前浏览器不支持图片导出，请下载空白版。');
    const teal='#006652', ink='#133934', green='#d9f3de', cream='#faf9f2', sun='#ffcc80';
    const font=(size,weight=500)=>{ctx.font=weight+' '+size+'px "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';};
    function rect(x,y,w,h,r,fill){
      ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
    }
    function line(x,y,w,fill){rect(x,y,w,2,1,fill);}
    function text(str,x,y,size,weight=500,color=ink){
      font(size,weight);ctx.fillStyle=color;ctx.fillText(str,x,y);
    }
    function paragraph(str,x,y,width,height,size,weight,color){
      for(let px=size;px>=22;px--){
        const rows=[];let row='';font(px,weight);
        for(const word of str.match(/[0-9A-Za-z.%]+|\S\s*|\s/gu)||[]){
          if(row&&ctx.measureText(row+word).width>width-15&&!/^[，。！？；、）》]/u.test(word)){rows.push(row);row='';}
          row+=word;
        }
        if(row)rows.push(row);
        const lh=Math.round(px*1.5);
        if(lh*rows.length<=height){
          rows.forEach((v,i)=>text(v,x,y+i*lh,px,weight,color));return;
        }
      }
      throw Error('示例过长，无法排版。');
    }
    rect(0,0,1080,1350,0,cream);
    rect(0,0,1080,503,0,ink);
    rect(66,62,18,40,9,sun);
    text('讲清楚   /   面试练习室',102,97,34,700,'#fff');
    text('90 秒挑战    '+String(g.studioScenarios.indexOf(s)+1).padStart(2,'0')+' / 05',706,95,30,600,green);
    line(64,141,952,'#47625e');
    text(s.label+'   ·   面试官追问',66,211,34,700,sun);
    const [intro,question]=prompt(s.track).split('，');
    let titleSize=65;
    font(titleSize,800);
    while(Math.max(ctx.measureText(intro+'，').width,ctx.measureText(question).width)>955 && titleSize>38)font(--titleSize,800);
    text(intro+'，',60,309,titleSize,800,'#fff');
    text(question,60,401,titleSize,800,'#fff');
    rect(60,456,960,216,28,'#ffebcc');
    text('容易被追问的回答',100,522,32,700,'#84401c');
    paragraph(s.weak,100,587,878,112,36,600,ink);
    rect(60,700,960,473,28,green);
    text('换一种讲法',100,776,36,800,teal);
    paragraph(s.strong,100,853,878,350,38,500,ink);
    text('换成你的经历，你会怎么回答？',66,1257,36,700,ink);
    text('虚构案例，仅供练习',744,1255,28,500,teal);
    line(66,1296,948,'#cfddd2');
    return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('生成图片失败。')),'image/png'));
  }
  g.studioChallenge={example,prompt,card,links};
})(globalThis);
