"use strict";
(() => {
  // Tokens, vectors and paragraph sizes are explicit inputs to this miniature index.
  const chunks = [
    {id:"A1",version:"v1",text:"v1 归档规范。已关闭工单的归档保留期为 7 天。",terms:"archive retention days archive retention",vector:[1,.03,0],size:52,claims:{"archive.days":"7 天"}},
    {id:"A2",version:"v2",text:"v2 存储规范。关闭后的历史工单保存 30 天。",terms:"closed ticket history storage duration",vector:[.98,.13,0],size:72,claims:{"archive.days":"30 天"}},
    {id:"A3",version:"v2",text:"v2 配置页列出归档保留策略的负责人。天数另见存储规范。",terms:"archive retention owner policy",vector:[.88,.27,0],size:34,claims:{"archive.owner":"存储组"}},
    {id:"P2",version:"v2",text:"v2 身份规范。重置密码链接的有效期为 15 分钟。",terms:"identity credential recovery link expiry",vector:[.05,.99,.02],size:56,claims:{"reset.minutes":"15 分钟"}},
    {id:"M2",version:"v2",text:"v2 邮件投递规范。密码邮件可以重新发送，投递超时为 2 分钟。",terms:"password reset mail retry timeout",vector:[.12,.92,.18],size:42,claims:{"mail.timeout":"2 分钟"}},
    {id:"B2",version:"v2",text:"v2 备份规范。提供跨区副本；恢复时长尚未写入服务约定。",terms:"backup replica cross region recovery",vector:[.02,.15,.98],size:48,claims:{"backup.regions":"跨区"}}
  ];
  const questions = [
    {id:"archive",text:"v2 归档工单保留几天？",terms:["archive","retention","days"],version:"v2",vector:[1,0,0],field:"archive.days",gold:"A2"},
    {id:"password",text:"v2 的密码重置链接多久失效？",terms:["password","reset","link"],version:"v2",vector:[0,1,0],field:"reset.minutes",gold:"P2"},
    {id:"restore",text:"v2 的跨区副本承诺几小时能恢复？",terms:["replica","region","recovery"],version:"v2",vector:[0,0,1],field:"backup.hours",gold:null}
  ];
  const tokens = c => c.terms.split(" ");
  const meanLength = chunks.reduce((s,c)=>s+tokens(c).length,0)/chunks.length;
  function bm25(query,c){
    const words=tokens(c), details=[];
    for(const term of new Set(query)){
      const tf=words.filter(t=>t===term).length;
      const df=chunks.filter(chunk=>tokens(chunk).includes(term)).length;
      const idf=Math.log(1+(chunks.length-df+.5)/(df+.5));
      const weight=idf*tf*2.2/(tf+1.2*(.25+.75*words.length/meanLength));
      details.push({term,tf,df,idf,weight});
    }
    return {details,score:details.reduce((s,row)=>s+row.weight,0)};
  }
  function cosine(a,b){
    const product=a.reduce((s,n,i)=>s+n*b[i],0);
    return product/(Math.hypot(...a)*Math.hypot(...b));
  }
  function ranked(rows,field){
    return rows.filter(row=>row[field]>0).sort((a,b)=>b[field]-a[field]||a.chunk.id.localeCompare(b.chunk.id));
  }
  function rankRun(config){
    const q=questions.find(item=>item.id===config.query)||questions[0];
    const candidates=chunks.filter(c=>!config.versioned||c.version===q.version);
    const rows=candidates.map(chunk=>{
      const lexical=bm25(q.terms,chunk);
      return {chunk,lex:lexical.score,terms:lexical.details,dense:cosine(q.vector,chunk.vector)};
    });
    const lexical=ranked(rows,"lex"), dense=ranked(rows,"dense");
    for(const row of rows){
      row.lrank=lexical.indexOf(row)+1;row.drank=dense.indexOf(row)+1;
      row.fused=(row.lrank?1/(60+row.lrank):0)+(row.drank?1/(60+row.drank):0);
    }
    const ordered=ranked(rows,config.method==="bm25"?"lex":config.method==="cosine"?"dense":"fused");
    const budget=Number(config.budget), k=Number(config.k);
    let used=0;
    const packed=[];
    for(const [i,row] of ordered.entries()){
      if(i>=k) row.decision="超过 Top K";
      else if(used+row.chunk.size>budget) row.decision="超过剩余预算";
      else {used+=row.chunk.size;packed.push(row.chunk);row.decision="写入上下文";}
    }
    // Answer selection only reads the packed evidence. Gold IDs are reserved for evaluation.
    const citation=packed.find(chunk=>Object.hasOwn(chunk.claims,q.field));
    const value=citation?citation.claims[q.field]:null;
    const correct=q.gold?citation?.id===q.gold:!citation;
    return {q,ordered,packed,used,citation,value,correct,lexical,dense};
  }
  const rankDefault={query:"archive",method:"rrf",versioned:false,k:3,budget:160};
  const capacityDefault={heads:8,prompt:3584,output:512,concurrency:8,available:6};
  function capacity(config){
    const perToken=2*32*Number(config.heads)*128*2;
    const sequence=Number(config.prompt)+Number(config.output);
    const perSequence=perToken*sequence;
    const reserved=config.concurrency*perSequence;
    return {perToken,sequence,perSequence,reserved,fits:reserved<=Number(config.available)*2**30,limit:Math.floor(config.available*2**30/perSequence)};
  }
  const traces=[
    {id:"A",label:"常规请求",start:0,admitted:20,first:120,last:750,tokens:64},
    {id:"B",label:"等待增长",start:0,admitted:580,first:680,last:1310,tokens:64},
    {id:"C",label:"解码变慢",start:0,admitted:20,first:120,last:2010,tokens:64}
  ];
  function latency(t){
    return {queue:t.admitted-t.start,ttft:t.first-t.start,generation:t.last-t.first,tpot:t.tokens>1?(t.last-t.first)/(t.tokens-1):null,total:t.last-t.start};
  }
  const tickets={
    dev:[[.94,1],[.87,0],[.79,1],[.67,1],[.58,0],[.52,1],[.45,0],[.31,0]],
    holdout:[[.91,1],[.85,0],[.77,1],[.69,0],[.57,0],[.48,1],[.34,0],[.27,0]]
  };
  function triage(split,threshold){
    const counts={TP:0,FP:0,FN:0,TN:0};
    const rows=tickets[split].map(([score,truth],i)=>{
      const predicted=score>=threshold;
      const outcome=predicted?(truth?"TP":"FP"):(truth?"FN":"TN");
      counts[outcome]++;
      return {id:(split==="dev"?"D":"H")+(i+1),score,truth,predicted,outcome};
    });
    return {rows,counts,cost:5*counts.FN+counts.FP};
  }
  window.EngineeringLab={chunks,questions,meanLength,bm25,cosine,rankRun,rankDefault,capacityDefault,capacity,traces,latency,triage};
})();
