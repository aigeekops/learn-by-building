"use strict";
(() => {
  const E=window.EngineeringLab, {h,icon,source}=window.WorkbenchUI;
  function table(caption,columns,rows){
    return `<div class="table-scroll"><table class="data-table practice-table"><caption>${h(caption)}</caption><thead><tr>${columns.map(name=>"<th scope=\"col\">"+h(name)+"</th>").join("")}</tr></thead><tbody>${rows.map(row=>"<tr>"+row.map((cell,i)=>i===0?"<th scope=\"row\">"+h(cell)+"</th>":"<td>"+h(cell)+"</td>").join("")+"</tr>").join("")}</tbody></table></div>`;
  }
  function numericCheck(raw,check){
    const text=String(raw??"").normalize("NFKC").trim();
    if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return false;
    const value=Number(text);
    return Number.isFinite(value)&&Math.abs(value-check.answer)<=check.tolerance+1e-10;
  }
  function caseView(lesson,passed,attempt){
    const c=lesson.practice, x=c.exhibit,check=c.check;
    const feedback=attempt?`<p role="status" class="feedback ${attempt.ok?"ok":"try"}">${attempt.ok?"数值核对通过。"+h(check.solution):"还没算对。"+h(check.hint)}</p>`:"";
    return `<article class="case-body"><header><div class="case-kicker">${icon("database",16)}${lesson.id==="role-map"?"招聘数据复算":"教学案例"}</div><h2>${h(c.title)}</h2><p>${h(c.brief)}</p></header>
      ${table(x.label,x.columns,x.rows)}
      <div class="givens"><h3>计算约定</h3><ul>${(window.AIEW_CASE_RULES?.[lesson.id]||[]).map(rule=>"<li>"+h(rule)+"</li>").join("")}</ul></div>
      <form id="case-check"><div class="result-title"><h3>用这份数据作答</h3>${passed?'<span class="good">已算对</span>':""}</div>
        <label class="field" for="case-number">${h(check.prompt)}</label><div class="numeric-row"><input id="case-number" name="value" inputmode="decimal" autocomplete="off" required maxlength="30" placeholder="计算结果" value="${h(attempt?.raw||"")}"><span>${h(check.unit)}</span><button class="btn primary" type="submit">核对数值</button></div>${feedback}</form>
      <details class="reasoning"><summary>提示与完整推导</summary><p>${h(check.hint)}</p>${c.analysis.map(s=>`<h4>${h(s.title)}</h4><p>${h(s.text)}</p>`).join("")}<p><strong>本题验算</strong>　${h(check.solution)}</p></details>
      <details class="reasoning"><summary>独立作业与验收标准</summary><p>${h(c.transfer.task)}</p><ul>${c.transfer.criteria.map(item=>"<li>"+h(item)+"</li>").join("")}</ul><p><strong>反例</strong>　${h(c.transfer.failure)}</p><div class="sources">${c.sources.map(source).join("")}</div><button class="btn soft" data-action="write-evidence">${icon("edit",15)}记录我的验证过程</button></details></article>`;
  }
  const configSelect=(attr,key,label,choices,current)=>
    `<label class="field">${label}<select data-${attr}="${key}">${choices.map(([v,name])=>`<option value="${h(v)}" ${String(v)===String(current)?"selected":""}>${h(name)}</option>`).join("")}</select></label>`;
  const metric=(label,value,note)=>`<div class="measure"><span>${label}</span><strong>${value}</strong><small>${note}</small></div>`;
  const fmt=n=>Number(n).toFixed(3);
  function ranking(mem){
    const c=mem.rank,r=E.rankRun(c),q=r.q;
    const controls=[
      configSelect("rank","query","工单",E.questions.map(x=>[x.id,x.text]),c.query),
      configSelect("rank","method","候选排序",[["bm25","BM25 词项排序"],["cosine","向量余弦相似度"],["rrf","RRF 融合排序"]],c.method),
      configSelect("rank","versioned","版本过滤",[["false","混合 v1 和 v2"],["true","仅检索请求的版本"]],c.versioned),
      configSelect("rank","k","送去装箱的候选数",[1,2,3,4,6].map(k=>[k,"Top "+k]),c.k),
      configSelect("rank","budget","证据上下文上限",[55,100,160,260].map(n=>[n,n+" tokens"]),c.budget)
    ].join("");
    const rows=r.ordered.map((row,i)=>[String(i+1)+" · "+row.chunk.id,row.chunk.version,fmt(row.lex),fmt(row.dense),row.fused.toFixed(5),row.chunk.size,row.decision]);
    const top=r.ordered[0], rowDetail=top?table("排名第一的段落 "+top.chunk.id+" 的逐词贡献",["词项","tf","df","IDF","BM25 加分"],top.terms.map(t=>[t.term,t.tf,t.df,fmt(t.idf),fmt(t.weight)])):"";
    const gold=q.gold?"人工标注为 "+q.gold:"人工标注为资料不足";
    return `<section class="paper practical-lab"><h2>为什么排名第一的段落会支持一个错误答案？</h2><p>v1 和 v2 的归档天数不同。先按默认配置运行，再只修改版本过滤。对照被引用的段落；保持过滤开启，把证据预算缩到 55 tokens，再观察失败发生在哪一步。</p>
      <div class="config-grid">${controls}</div>
      <div class="measure-grid three" aria-live="polite">${metric("程序给出的回答",h(r.value||"资料不足"),r.citation?"引用 "+h(r.citation.id)+" · "+h(r.citation.version):"已装入的段落没有所问字段")}${metric("与人工标注核对",r.correct?"一致":"不一致",h(gold))}${metric("证据占用",r.used+" / "+c.budget,"按排名整段装入，放不下就跳过")}</div>
      ${table("本次排序与装箱记录",["排名 / 段落","版本","BM25","余弦","RRF","tokens","处理结果"],rows)}
      <p>回答器按顺序读取已装入的段落，取第一条带 <code>${h(q.field)}</code> 字段的事实。只在评分时读取标准答案。关闭版本过滤可以直接复现过期引用。</p>
      <button class="btn soft" data-action="log-lab" data-lab="ranking">${icon("journal",15)}记录本次结果</button></section>
      <section class="paper practical-lab"><h2>从原始记录重建排名</h2><p>这是 6 段自拟政策。给定分词和三维向量，便于用纸笔重复计算。段长预算是本实验给定的值。生产系统可用实际 tokenizer、embedding 模型和人工标注替换这些输入。</p>
      ${table("索引中的全部原始材料",["ID","版本与段落","分词后的索引字段","向量"],E.chunks.map(x=>[x.id,x.text,x.terms,"["+x.vector.join(", ")+"]"]))}
      <p>本题的词项为 <code>${h(q.terms.join(" "))}</code>，查询向量为 <code>[${q.vector.join(", ")}]</code>。词频统计固定在全库，六段的平均词数为 ${fmt(E.meanLength)}。两个召回器分别在符合版本条件的候选里从 1 开始排名。</p>
      <details class="reasoning" open><summary>BM25、余弦与 RRF 怎样影响这个结论</summary><p>BM25 会降低重复词的边际收益，并按段落长度归一。对每个查询词，先计算 IDF = ln(1 + (N − df + 0.5) / (df + 0.5))。再累加 IDF × tf × 2.2 / [tf + 1.2 × (0.25 + 0.75 × 段长 / 平均段长)]。词频为零的段落不进入词项榜。</p>${rowDetail}
      <p>余弦等于向量点积除以两个向量的模。本题允许语义接近、却没有相同词项的段落进入候选。RRF 给每张榜的第 r 名加 1/(60+r)，没有上榜贡献 0；同分按段落 ID 排。当前榜首 ${top?h(top.chunk.id)+" 在词项榜"+(top.lrank?"排第 "+top.lrank:"未上榜")+"，在向量榜排第 "+top.drank+"。":"为空。"}</p></details>
      <p><strong>迁移测试</strong>　换到跨区恢复工单。即使排在前面的段落明确讨论备份，也要检查文中有没有承诺恢复时间。记录“检索相关”和“足以回答”会在哪个判断上分开。</p>
      <div class="sources">${source({label:"RRF 原论文",url:"https://cormack.uwaterloo.ca/cormacksigir09-rrf.pdf"})}${source({label:"Lucene 的 BM25 实现与参数",url:"https://github.com/apache/lucene/blob/main/lucene/core/src/java/org/apache/lucene/search/similarities/BM25Similarity.java"})}</div></section>`;
  }
  function inference(mem){
    const c=mem.capacity, v=E.capacity(c), gib=bytes=>(bytes/2**30).toFixed(2);
    const pick=(key,title,values)=>configSelect("capacity",key,title,values,c[key]);
    const nums=array=>array.map(n=>[n,n]);
    const controls=[pick("heads","每层 KV heads",[[8,"8 · GQA"],[32,"32 · MHA"]]),pick("prompt","每请求输入 tokens",nums([512,1536,3584,7680])),pick("output","预留输出 tokens",nums([128,512,1024])),pick("concurrency","同时驻留的序列",nums([1,4,8,12,16,32])),pick("available","专供 KV 的显存",[[4,"4 GiB"],[6,"6 GiB"],[12,"12 GiB"]])].join("");
    const traces=E.traces.map(t=>[t.id+" · "+t.label,t.start,t.admitted,t.first,t.last,t.tokens]);
    const times=E.traces.map(t=>{const v=E.latency(t);return [t.id,v.queue,v.ttft,v.tpot,v.total];});
    return `<section class="paper practical-lab"><h2>同样一块卡，能同时保留多少条长对话？</h2><p>设一套单卡 decoder 有 32 层、32 个查询头、每个头 128 维。KV 用每元素 2 字节保存，权重、激活和其他开销已从可用显存中扣除。先预测 6 GiB 能装下多少条 4096-token 序列，再将 KV heads 从 8 改为 32。</p>
      <div class="config-grid">${controls}</div><div class="measure-grid three" aria-live="polite">${metric("单个 token 的 KV",v.perToken/1024+" KiB","所有层的键和值之和")}${metric("当前负载所需",gib(v.reserved)+" GiB",c.concurrency+" 条 × "+v.sequence+" tokens")}${metric("内存理论上限",v.limit+" 条",v.fits?"当前请求可容纳":"当前请求超出预算")}</div>
      <h3>按张量形状推一遍</h3><p>每个新 token 在每层增加 K 和 V 各一份。每份含 KV 头数 × 每头维度个元素，因此每 token = 2 × 32 × ${c.heads} × 128 × 2 = ${v.perToken.toLocaleString("en-US")} 字节。输入和预留输出共 ${v.sequence} tokens，一条序列占用 ${gib(v.perSequence)} GiB。最后用可用字节数除以单序列字节数，向下取整。</p>
      <p>每一步生成都要用过去的 K 和 V。缓存避免为旧 token 重算这两组张量。GQA 让多个查询头共享同组 K、V；从 8 换到 32 代表切换模型结构。这里假设各请求等长、无共享前缀、无滑窗且无分配损耗。真实服务还要测 token 吞吐、调度和碎片。</p><button class="btn soft" data-action="log-lab" data-lab="inference">${icon("journal",15)}记录容量估算</button></section>
      <section class="paper practical-lab"><h2>首 token 慢，还是后续生成慢？</h2><p>以下三条流式请求来自合成轨迹，时间均为毫秒。先比较 A 与 B，再比较 A 与 C，判断应先查排队调度还是解码。每条响应都返回 64 个非空 token。</p>${table("事件时间戳（ms）",["请求","发起","进入计算","首 token","末 token","输出数"],traces)}
      <details class="reasoning"><summary>核对逐请求计算与定位</summary>${table("从事件重算的指标",["请求","排队 ms","TTFT ms","平均 TPOT ms","端到端 ms"],times)}
      <p>TTFT 从发起计到第一个非空 token。首 token 到第 64 个之间有 63 个间隔。B 的首 token 比 A 多等了 560 ms，进入计算后的首 token 耗时和平均间隔都一样。C 的首 token 与 A 同时到达，平均间隔却由 10 ms 变为 30 ms。先按这两种模式分组，再用队列长度和算力记录验证假设。</p></details>
      <p><strong>迁移测试</strong>　如果响应只返回一个 token，没有相邻 token 间隔，平均 TPOT 应记作缺失。先写断言覆盖这一行，再汇总一批请求。</p><div class="sources">${source({label:"GQA 原论文",url:"https://arxiv.org/abs/2305.13245"})}${source({label:"PagedAttention 原论文",url:"https://arxiv.org/abs/2309.06180"})}${source({label:"NVIDIA 的推理延迟口径",url:"https://docs.nvidia.com/nim/benchmarking/llm/metrics"})}</div></section>`;
  }
  function calibration(mem){
    const m=mem.policy;
    const locked=m.locked!==null, cutoff=locked?m.locked:m.threshold;
    const split=locked?"holdout":"dev", run=E.triage(split,cutoff);
    const counts=run.counts;
    const grid=table(locked?"冻结阈值后的留出集":"用于选择阈值的开发集",["工单","模型得分","人工紧急","转人工","判定"],run.rows.map(r=>[r.id,r.score.toFixed(2),r.truth?"是":"否",r.predicted?"是":"否",r.outcome]));
    return `<section class="paper practical-lab"><h2>用错误的代价选分类阈值</h2><p>工单分流器产生 0 到 1 的分数。达到阈值就转给值班人员。漏掉一张紧急工单计 5 个损失单位，多转一张普通工单计 1 个单位。两组各 8 条，使用不同工单。先在开发集选阈值，再冻结一次并打开留出集。</p>
      <div class="control-row">${locked?`<strong>本轮冻结阈值 ${cutoff.toFixed(2)}</strong><button class="btn soft" data-action="policy-reopen">返回开发集练习</button>`:configSelect("policy","threshold","当前阈值",[.4,.5,.6,.7,.8,.9].map(n=>[n,n.toFixed(2)]),cutoff)+'<button class="btn primary" data-action="policy-freeze">冻结并评估留出集</button>'}</div>
      ${locked||m.seen?'<p class="method">本次已查看留出集。若根据这里的错例修改模型，下一轮结论需要新的独立样本。</p>':""}
      ${grid}<div class="measure-grid three">${metric("漏掉紧急工单 FN",counts.FN,"人工标紧急，系统没有转出")}${metric("误转普通工单 FP",counts.FP,"人工标普通，系统转出")}${metric("总损失",run.cost,"5 × FN + FP")}</div>
      ${locked?`<p>同一冻结阈值下，开发集损失为 ${E.triage("dev",cutoff).cost}，留出集为 ${run.cost}。逐行找出变化来自误转还是漏转。样本少，结论要带原始条数。</p>`:'<p>把阈值提高一个刻度，看哪一行从 TP 变成 FN。比较所有候选阈值的代价；如遇同分，把值班容量作为第二项约束。</p>'}
      <div class="sources">${source({label:"scikit-learn 决策阈值与验证集",url:"https://scikit-learn.org/stable/modules/classification_threshold.html"})}</div></section>`;
  }
  function project(){
    return `<section class="paper practical-lab"><h2>在自己的终端完成同一份课业</h2><p>工程包含示范、独立样本、起步代码、参考实现和核验脚本。解压并在工程目录运行。使用包含 SQLite 的 Python 3.9 或更新版。</p><pre class="code-block"><code>python3 -B study.py list
python3 -B study.py demo foundations-code
python3 -B study.py check foundations-code</code></pre><a class="btn soft" href="./practicum.zip" download>${icon("download",16)}下载工程与数据</a></section>`;
  }
  window.WorkbenchPractice={caseView,numericCheck,ranking,inference,calibration,project,table};
})();
