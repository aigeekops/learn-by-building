"use strict";
(() => {
  const limits={probe:128,rag:384,agent:256,extract:2048};
  const maxBytes=262144;
  let connection=null;
  const current=()=>connection?{binding:connection.binding,label:connection.label}: {binding:"fixture",label:"离线模型样本"};

  function urlFor(base){
    let url;
    try{url=new URL(base.trim());}catch{throw new Error("请输入模型服务的完整 Base URL。");}
    const local=["localhost","127.0.0.1","[::1]"].includes(url.hostname);
    if((url.protocol!=="https:"&&!(local&&url.protocol==="http:"))||url.username||url.password||url.search||url.hash){
      throw new Error("模型地址需要 HTTPS 或本机 HTTP，且不能包含账号、查询参数或片段。");
    }
    const target=url.href.replace(/\/+$/,"");
    return target.endsWith("/chat/completions")?target:target+"/chat/completions";
  }
  const messages={
    model_timeout:"模型调用超时。",model_auth:"模型服务拒绝了鉴权，请核对密钥。",model_rate_limit:"模型服务触发了限流。",
    model_upstream:"模型服务返回错误。请检查模型 ID 和 token 字段。",model_unfinished:"输出被截断或被模型服务过滤。",
    model_protocol:"返回值不符合 Chat Completions 接口。",model_refused:"模型拒绝了请求。",
    model_network:"浏览器无法访问模型。请检查地址、跨域设置，或尝试本机网关。",
    model_gateway_origin:"请从网关打印的 127.0.0.1 地址打开工作台。",
    model_unconfigured:"网关未配置 AI_LAB_BASE_URL 和 AI_LAB_MODEL。",model_changed:"模型连接已切换，请用当前连接重新评测和发布。",
    model_response_limit:"模型返回的数据超出上限。",model_bad_json:"模型内容不是可用的 JSON 对象。"
  };
  class Failure extends Error{
    constructor(code){
      super(messages[code]||"模型连接失败。");
      this.code=code;
    }
  }
  async function readResponse(response){
    if(!response.body)throw new Failure("model_protocol");
    const stream=response.body.getReader(),decoder=new TextDecoder();
    let size=0,text="";
    try{
      while(true){
        const next=await stream.read();
        if(next.done)break;
        size+=next.value.byteLength;
        if(size>maxBytes)throw new Failure("model_response_limit");
        text+=decoder.decode(next.value,{stream:true});
      }
      return JSON.parse(text+decoder.decode());
    }catch(error){
      if(error instanceof Failure||error.name==="AbortError"||error.name==="TimeoutError")throw error;
      throw new Failure("model_protocol");
    }finally{void stream.cancel().catch(()=>{});}
  }
  async function invoke(profile,task,input,modelMessages,cancel){
    if(!Object.hasOwn(limits,task)||!input||typeof input!=="object"||Array.isArray(input))throw new Failure("model_bad_request");
    const timeout=AbortSignal.timeout(8700);
    const signal=cancel?AbortSignal.any([timeout,cancel]):timeout;
    const headers={"Content-Type":"application/json"};
    let target,body;
    if(profile.mode==="gateway"){
      target="/__ai_lab/infer";
      body={task,input,binding:profile.binding};
    }else{
      target=profile.endpoint;
      body={model:profile.label,messages:modelMessages,[profile.tokenField]:limits[task]};
      if(profile.key)headers.Authorization="Bearer "+profile.key;
    }
    const raw=JSON.stringify(body);
    if(new TextEncoder().encode(raw).length>26000)throw new Failure("model_input_limit");
    try{
      const response=await fetch(target,{method:"POST",headers,body:raw,signal,cache:"no-store",
        credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
      if(profile.mode==="direct"&&!response.ok)throw new Failure(({401:"model_auth",403:"model_auth",408:"model_timeout",429:"model_rate_limit"})[response.status]||"model_upstream");
      const value=await readResponse(response);
      if(profile.mode==="gateway"){
        if(!response.ok)throw new Failure(value?.error||"model_upstream");
        return value;
      }
      const choice=value?.choices?.[0];
      if(["length","content_filter"].includes(choice?.finish_reason))throw new Failure("model_unfinished");
      if(choice?.message?.refusal)throw new Failure("model_refused");
      const content=choice?.message?.content;
      if(typeof content!=="string"||content.length>18000)throw new Failure("model_protocol");
      return {content,input_tokens:value.usage?.prompt_tokens,output_tokens:value.usage?.completion_tokens};
    }catch(error){
      if(error instanceof Failure)throw error;
      throw new Failure(timeout.aborted?"model_timeout":profile.mode==="gateway"?"model_gateway_origin":"model_network");
    }
  }
  async function connect(options){
    let profile;
    if(options.mode==="gateway"){
      if(location.protocol!=="http:"||location.hostname!=="127.0.0.1")throw new Failure("model_gateway_origin");
      profile={mode:"gateway"};
    }else{
      const label=options.model.trim();
      if(!label||label.length>160)throw new Error("请输入服务商提供的模型 ID。");
      profile={mode:"direct",endpoint:urlFor(options.base),label,key:options.key.trim(),tokenField:options.tokenField};
    }
    const probe=await invoke(profile,"probe",{},[
      {role:"system",content:'Return exactly the JSON object {"ready":true}.'},
      {role:"user",content:"Start the connectivity check."}
    ]);
    let parsed;
    try{parsed=JSON.parse(probe.content.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,"$1"));}
    catch{throw new Failure("model_bad_json");}
    if(parsed?.ready!==true)throw new Failure("model_bad_json");
    if(profile.mode==="gateway"){
      if(!/^[a-f0-9]{32}$/.test(probe.binding)||typeof probe.label!=="string")throw new Failure("model_protocol");
      profile.binding=probe.binding;
      profile.label=probe.label;
    }else{
      const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode([profile.endpoint,profile.label,profile.tokenField].join("\n")));
      profile.binding=Array.from(new Uint8Array(hash).slice(0,16),x=>x.toString(16).padStart(2,"0")).join("");
    }
    connection=profile;
    return current();
  }
  async function bridge(args,signal){
    try{
      const profile=connection;
      if(!profile||args[0]!==profile.binding)throw new Failure("model_changed");
      if(args.length!==2||args[1].length>39000)throw new Failure("model_bad_request");
      const payload=JSON.parse(args[1]);
      return JSON.stringify(await invoke(profile,payload.task,payload.input,payload.messages,signal));
    }catch(error){return JSON.stringify({error:error.code||"model_bridge"});}
  }
  window.WorkbenchModels={current,connect,bridge,clear:()=>{connection=null;}};
})();
