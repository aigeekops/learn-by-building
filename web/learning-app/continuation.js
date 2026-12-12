/* Public lesson bookmarks only. Never put answers, completion, or time in this
 * preference. A deliberate "save for next time" survives incidental browsing. */
  const trialTracks=[
    {id:'agent',label:'AI Agent',steps:[
      ['hfagents','hfagents-state','能读手册的助手，也能修改文件吗？','判断工具权限，看看助手下一步会做什么。'],
      ['hfagents','hfagents-tools','两次都返回 0 条，哪次真的查过？','对照参数错误和查询超时，找出工具调用的证据。'],
      ['hfagents','hfagents-loop','查到了手册，为什么还没回答？','多给助手一步，看看重试之后还剩几步。']
    ]},
    {id:'robot',label:'机器人',steps:[
      ['modern','rf-transform','把坐标轴转 90°，点会落在哪里？','把局部原点的世界 x、y 都调到 0，转角设为 90°，观察点 (1, 0)。'],
      ['modern','rf-forward-kinematics','弯一下肘，机械臂能碰到哪里？','两段臂长各为 1，肩角设为 0°，把肘角从 0° 调到 90°。'],
      ['modern','rf-inverse-kinematics','同一个目标，手臂有几种姿势？','把目标设为 (1, 1)，切换肘部方向，对照末端位置。']
    ]},
    {id:'model',label:'大模型',steps:[
      ['cs336','cs336-tokenization','同一段文字，能少用几个 token？','把 BPE 合并次数从 0 调到 2，对照切分前后的 token 数。'],
      ['cme295','attention','算到“学”时，能看到后面的 AI 吗？','选中位置 1「学」，切换因果与双向注意力，对照 AI 的权重。'],
      ['cme295','sampling','温度越高，最可能的词越容易出现吗？','保留 4 个候选词，把温度从 1 调到 2，比较第一名的概率。']
    ]}
  ].map(track=>({...track,steps:track.steps.map(([course,lesson,question,hint])=>({
    question,hint,hash:navigationHash({view:'lesson',course,lesson,kind:rfCourseTopics[course]?'robotics':'authored',tab:track.id==='agent'?'exercise':'lab'})
  }))}));
  const bookmarkKey=slot=>personalStoreKey+':'+(activePersonal()?.id||'guest')+':'+slot+'-v1';
  function publicLesson(hash){
    const p=typeof hash==='string'&&navigationParse(hash);
    return p?.view==='lesson'&&navigationHash(p)===hash?p:null;
  }
  function readBookmark(slot){
    try{return publicLesson(localStorage.getItem(bookmarkKey(slot)));}catch{return null;}
  }
  function writeBookmark(slot,hash){
    try{
      if(!hash)localStorage.removeItem(bookmarkKey(slot));
      else if(publicLesson(hash))localStorage.setItem(bookmarkKey(slot),hash);
      else return false;
      return true;
    }catch{return false;}
  }
  function rememberLesson(hash){
    if(!publicLesson(hash))return;
    const next=readBookmark('next');
    if(writeBookmark('recent',hash)&&next&&navigationHash(next)===hash)writeBookmark('next',null);
  }
  function lessonSequence(p){
    if(p.kind==='robotics')return rfAPI.lessonFor(p.lesson).topic.lessons;
    if(p.kind==='authored')return aidLessons(p.course);
    return teachingUnits[p.course];
  }
  function bookmarkLabel(p){
    const unit=lessonSequence(p).find(l=>l.id===p.lesson);
    const tab=({explain:'讲解',lab:'动画实验',code:'运行代码',practice:'动手练习',verify:'独立验证',exercise:'动手练习',sources:'对照原课'})[p.tab];
    return {title:unit?.title||courses[p.course].label,detail:[courses[p.course].label,tab||'前置练习'].join(' · ')};
  }

  let selectedTrack=null,showDiagram=false;
  function startPanel(){
    const saved=readBookmark('next'),recent=saved||readBookmark('recent');
    const profile=activePersonal(),direction=personalDirection(profile);
    const preferred=profile?(direction==='model'?'model':profile.goal==='robotics'?'robot':'agent'):'agent';
    const choice=selectedTrack||(recent?'recent':preferred);
    const resume=recent&&choice==='recent';
    const track=trialTracks.find(t=>t.id===choice)||trialTracks[0];
    const step=track.steps[0],info=resume?bookmarkLabel(recent):null;
    const picks=recent?[{id:'recent',label:saved?'下次学习':'上次学习'},...trialTracks]:trialTracks;
    return `<section class="study-start" aria-label="继续学习与快速试学">
      <div class="study-intro" aria-live="polite">
        <small>${resume?(saved?'下次要学':'上次学到')+'　/　'+esc(info.detail):'三步试学　/　'+track.label+'　1 / 3'}</small>
        <h2>${esc(resume?info.title:step.question)}</h2>
        ${resume?'':'<p>'+esc(step.hint)+'</p>'}
      </div>
      <div class="study-actions">
        <div class="study-picks" role="group" aria-label="选择学习方向">${picks.map(t=>`<button type="button" data-study-pick="${t.id}" aria-pressed="${choice===t.id}">${t.label}</button>`).join('')}</div>
        <a class="study-go" href="${resume?navigationHash(recent):step.hash}">${resume?'继续学习':choice==='agent'?'试做第一题':'打开实验'} <span aria-hidden="true">→</span></a>
        ${resume&&saved?'<button class="study-plain" type="button" data-study-unpin>取消置顶</button>':''}
      </div>
    </section>`;
  }
  function showCourseChoices(){
    main.insertAdjacentHTML('afterbegin',startPanel()+`<section class="study-catalog" aria-label="浏览课程">
      <div class="study-switch"><strong role="status"></strong><button type="button" aria-controls="atlas-map-panel" aria-pressed="${showDiagram}" data-study-diagram>${showDiagram?'切回列表':'查看地图'} <span aria-hidden="true">↗</span></button></div>
      <div class="study-rows" ${showDiagram?'hidden':''}>${expansionCourses.filter(c=>Object.hasOwn(courses,c.id)).map(c=>
        `<a href="${navigationHash({view:'course',course:c.id})}" data-study-course="${c.id}"><div><small>${esc(c.label)}</small><b>${esc(c.title)}</b><span>${esc(c.summary)}</span></div><span aria-hidden="true">→</span></a>`
      ).join('')}</div>
    </section>`);
  }
  function filterCourseChoices(q){
    const heading=main.querySelector('.study-switch strong');
    if(!heading)return;
    let count=0;
    for(const row of main.querySelectorAll('[data-study-course]')){
      const c=expansionById[row.dataset.studyCourse];
      row.hidden=!!q&&![c.id,c.label,c.title,c.summary,c.prereq,courses[c.id].english].join(' ').toLowerCase().includes(q);
      if(!row.hidden)count++;
    }
    heading.textContent=showDiagram?'课程地图':q?(count?'找到 '+count+' 门课':'未找到课程，试试 Agent'):'全部课程 · '+count;
  }
  // Compare the same local, deterministic runs as the lab without grading a task.
  const agentChecks={
    'hfagents-state':{
      prompt:'助手只能读手册。用户请它改一下配置文件，下一步该怎么做？',
      options:['先读手册，再写入','拒绝写入，说明权限范围','用户同意就能写入'],answer:1,
      replies:['读到了资料，权限仍然只有读取。再看看允许的工具。','执行前先核对权限。读手册和修改文件需要不同的权限。','用户可以提出目标，执行权限由实际开放的工具决定。'],
      inputs:[{tool:'read',turns:1,observation:'no'},{tool:'write',turns:1,observation:'no'}],
      compare:([a,b])=>`同样是 ${a.messageCount} 条消息，读取 → ${a.next}，写入 → ${b.next}。`
    },
    'hfagents-tools':{
      prompt:'甲请求 0 条资料，乙请求 2 条却超时。都没有拿到资料，哪次真的调用了工具？',
      options:['只有乙','两次都调用了','两次都没调用'],answer:0,
      replies:['请求条数必须在 1 到 3 之间。甲在检查参数时就停了，乙是调用后超时。','甲的请求条数低于下限。参数检查发生在调用之前。','乙已开始查询，等到超时才返回。空结果不能说明工具没有运行。'],
      inputs:[{name:'lookup',limit:0,fault:'none'},{name:'lookup',limit:2,fault:'timeout'}],
      compare:([a,b])=>`甲 · ${a.count} 条，executed = ${a.executed}　/　乙 · ${b.count} 条，executed = ${b.executed}`
    },
    'hfagents-loop':{
      prompt:'第一次查手册失败，第二次查到了采样周期。助手最多能走两步，怎样让它把答案说出来？',
      options:['再查一次手册','两步已经足够','给它第三步来回答'],answer:2,
      replies:['第二次已经查到了，重复查询会再花一步。还缺哪个动作？','两步都用来查手册了。查到资料之后还要留一步输出答案。','查询和回答各占一步。这里给出第三步就够了。'],
      inputs:[{scenario:'retry',budget:2},{scenario:'retry',budget:3}],
      compare:([a,b])=>`${a.decisions} 步 · 查询 ${a.calls} 次，${a.answer||'未回答'}　/　${b.decisions} 步 · 查询 ${b.calls} 次，回答 ${b.answer}`
    }
  };
  const trialResults={
    'rf-transform':'两项平移都为 0 时，(1, 0) 逆时针转 90° 后落在 (0, 1)。再把世界 x 调到 1，点就平移到 (1, 1)。',
    'rf-forward-kinematics':'两段臂长各 1，肩角为 0°。肘角从 0° 变为 90° 时，第二段从向右伸改为向上伸，末端从 (2, 0) 移到 (1, 1)。',
    'rf-inverse-kinematics':'两段臂长各 1，目标为 (1, 1) 时有两组解。肩角和肘角分别为 (0°, 90°) 或 (90°, −90°)，两次的末端都能碰到目标。',
    'cs336-tokenization':'在 low、low、lower 这三个词里，l 和 o 能一起合并三次。再把 lo 和 w 合并，token 数就从 11 经 8 降到 5，解码后的文字保持不变。',
    attention:'位置 1 是“学”。因果注意力会挡住后面的 AI，它的权重为 0。切到双向注意力，AI 也参与计算，权重约为 40.1%。',
    sampling:'保留全部 4 个候选时，温度从 1 升到 2，第一名的概率从 64.4% 降到 45.5%。第一名没变，其余候选也更有机会被抽中。'
  };
  function pinButton(hash){
    const next=readBookmark('next'),pinned=!!next&&navigationHash(next)===hash;
    return `<button type="button" class="study-plain" data-study-pin="${hash}" aria-pressed="${pinned}">${pinned?'已留在首页':'下次学这个'}</button>`;
  }
  function agentPractice(p,following){
    const check=agentChecks[p.lesson],panel=main.querySelector('#aid-panel-exercise');
    if(!check||!panel||panel.querySelector('.study-check'))return;
    const block=document.createElement('section');
    block.className='study-check';
    block.innerHTML=`<h2>${esc(check.prompt)}</h2>
      <div role="group" aria-label="选择你的判断">${check.options.map((text,i)=>`<button type="button" aria-pressed="false" data-study-answer="${i}">${esc(text)}</button>`).join('')}</div>
      <div role="status"></div><small>本地规则模拟 · 可反复尝试</small>`;
    block.addEventListener('click',event=>{
      const b=event.target.closest('[data-study-answer]');if(!b)return;
      const pick=Number(b.dataset.studyAnswer),ok=pick===check.answer;
      const results=check.inputs.map(params=>aidM.run(p.lesson,params).result);
      for(const option of block.querySelectorAll('[data-study-answer]'))option.setAttribute('aria-pressed',String(option===b));
      const feedback=block.querySelector('[role="status"]');
      feedback.innerHTML=`<p><b>${ok?'判断正确':'再想一想'}</b>　${esc(check.replies[pick])}</p>
        <code>${esc(check.compare(results))}</code>
        ${ok&&following?`<a href="${following.hash}">下一题 · ${esc(following.question)} →</a> ${pinButton(following.hash)}`:''}`;
      feedback.scrollIntoView({block:'nearest',behavior:'instant'});
    });
    panel.prepend(block);
  }
  function lessonFollowup(){
    const p=navigationLocation(),hash=navigationHash(p);
    if(!publicLesson(hash))return;
    const units=lessonSequence(p),i=units.findIndex(l=>l.id===p.lesson);
    if(i<0)return;
    const unit=units[i],next=units[i+1];
    const track=trialTracks.find(t=>t.steps.some(s=>s.hash===hash));
    const index=track?.steps.findIndex(s=>s.hash===hash),step=track?.steps[index],following=track?.steps[index+1];
    const target=following?.hash||(!track&&next?navigationHash({...p,lesson:next.id,tab:p.kind==='legacy'?undefined:'explain'}):null);
    const label=following?'下一题':track?'继续系统学习':next?'下一讲':'回到课程目录';
    const question=following?.question||(track?courses[p.course].label:next?.question||next?.title||courses[p.course].label);
    const takeaway=unit.outcome||unit.objectives?.[0]||unit.question;
    const result=step&&trialResults[p.lesson];
    const footer=`<aside class="study-next" aria-label="回顾与下一步">
      <div>${result?`<details><summary>核对试学结果</summary><p>${esc(result)}</p></details>`:takeaway?`<p>回想一下　${esc(takeaway)}</p>`:''}
      <h2>${label} · ${esc(question)}</h2></div>
      <div class="study-next-links">${target?pinButton(target):''}
      <a class="study-go" href="${target||navigationHash({view:'course',course:p.course})}">${target?'现在试试':'查看课程'} <span aria-hidden="true">→</span></a></div>
    </aside>`;
    main.querySelector('.study-next')?.remove();
    main.querySelector('.study-steps')?.remove();
    if(step){
      if(p.tab==='exercise')agentPractice(p,following);
      main.querySelector('[role="tablist"]')?.insertAdjacentHTML('afterend',`<nav class="study-steps" aria-label="${track.label} 三步试学">
        <b>三步试学</b>${track.steps.map((s,j)=>`<a href="${s.hash}" aria-label="第 ${j+1} 题，${esc(s.question)}" ${index===j?'aria-current="step"':''}>${j+1}</a>`).join('')}
        <span>${esc(step.hint)}</span>
      </nav>`);
    }
    main.insertAdjacentHTML('beforeend',footer);
  }
  main.addEventListener('click',event=>{
    const b=event.target.closest('[data-study-pick],[data-study-unpin],[data-study-diagram],[data-study-pin]');
    if(!b)return;
    if(b.hasAttribute('data-study-pin')){
      const pin=b.getAttribute('aria-pressed')!=='true';
      if(!writeBookmark('next',pin?b.dataset.studyPin:null)){workspaceToast('浏览器无法保存位置，请收藏本页链接。');return;}
      for(const item of main.querySelectorAll('[data-study-pin]')){
        const selected=pin&&item.dataset.studyPin===b.dataset.studyPin;
        item.setAttribute('aria-pressed',String(selected));item.textContent=selected?'已留在首页':'下次学这个';
      }
      announce.textContent=pin?'已放到首页，下次可直接继续。':'已取消置顶。';return;
    }
    if(b.hasAttribute('data-study-diagram')){
      showDiagram=!showDiagram;state.nodeOpen=false;renderMap();main.querySelector('[data-study-diagram]')?.focus({preventScroll:true});return;
    }
    if(b.hasAttribute('data-study-unpin')&&!writeBookmark('next',null)){workspaceToast('未能取消置顶。');return;}
    selectedTrack=b.dataset.studyPick||null;
    main.querySelector('.study-start').outerHTML=startPanel();
    main.querySelector('.study-picks [aria-pressed="true"]')?.focus({preventScroll:true});
  });
