"use strict";
(() => {
  const font = '"PingFang SC","Microsoft YaHei",system-ui,sans-serif';
  const mono = '"SFMono-Regular",Menlo,Consolas,monospace';
  const themes = {
    light:{grid:"#d5e1f2",ink:"#233754",muted:"#536987",wire:"#8ca3c2",paper:"#f0f6fe",tile:"#dce8f7",shadow:"rgba(63,92,141,.14)"},
    dark:{grid:"#293c54",ink:"#e1eafa",muted:"#a8b9ce",wire:"#6681a4",paper:"#172537",tile:"#314660",shadow:"rgba(0,0,0,.27)"}
  };
  const paints=[
    ["#7197fc","#3766e5","#2047aa","#1b3884"],
    ["#70cfbd","#37a58f","#1e796c","#17594f"],
    ["#ffcd84","#dfa04c","#b77830","#835a2c"],
    ["#b6b5ee","#8980d1","#6560aa","#4d4982"]
  ];
  const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  function attach(canvas, options){
    const ctx=canvas.getContext("2d");
    if(!ctx) return {pause(){},reset(){},destroy(){}};
    let frame=0, start=performance.now(), elapsed=0, paused=options.paused, disposed=false, hits=[];
    const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w=0,h=0,sx=1,sy=1,offsetX=0,offsetY=0;
    function path(points,fill,stroke,width=1){
      ctx.beginPath(); points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y)); if(fill)ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();} if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
    }
    function circle(x,y,r,fill,stroke){
      ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.5;ctx.stroke();}
    }
    function text(value,x,y,size,color,opts={}){
      ctx.fillStyle=color;ctx.textAlign=opts.align||"center";ctx.textBaseline="middle";
      ctx.font=(opts.weight||600)+" "+size+"px "+(opts.mono?mono:font);ctx.fillText(String(value),x,y);
    }
    function slab(x,y,r,depth,colors){
      const b=r*.43;
      path([[x-r,y],[x,y-b],[x+r,y],[x,y+b]],colors[0],colors[3],1.35);
      path([[x-r,y],[x,y+b],[x,y+b+depth],[x-r,y+depth]],colors[1],colors[3],1.35);
      path([[x,y+b],[x+r,y],[x+r,y+depth],[x,y+b+depth]],colors[2],colors[3],1.35);
    }
    function stack(x,y,r,count,colors,theme){
      const gap=r*.28;
      path([[x-r-5,y+(count-1)*gap+11],[x,y+(count-1)*gap-r*.43+11],[x+r+5,y+(count-1)*gap+11],[x,y+(count-1)*gap+r*.43+11]],theme.shadow);
      for(let i=count-1;i>=0;i--){
        const yy=y+i*gap;slab(x,yy,r,gap*.68,colors);
        const left=x-r*.72, top=yy+r*.13+gap*.23;
        path([[left,top],[left+r*.23,top+r*.10]],null,"#ecf4ff",1.45);
        circle(x+r*.68,yy+r*.15+gap*.26,1.65,"#efffff");
      }
      path([[x-r*.37,y],[x,y-r*.16],[x+r*.37,y],[x,y+r*.16]],null,colors[3],1.2);
      path([[x-r*.2,y+1],[x,y-r*.08],[x+r*.2,y+1]],null,"#f2f6ff",1.2);
    }
    function mesh(t,W,H){
      ctx.save();ctx.globalAlpha=.75;
      for(let x=-H*2;x<W+H*2;x+=32){
        path([[x,0],[x+H*2,H]],null,t.grid,.7);
        path([[x,0],[x-H*2,H]],null,t.grid,.7);
      }
      ctx.restore();
    }
    function wire(points,color,time,active=true){
      ctx.save();ctx.lineJoin="round";ctx.lineCap="round";ctx.setLineDash(active?[]:[4,4]);
      path(points,null,color,active?2:1.4);ctx.restore();
      if(!active)return;
      const lengths=points.slice(1).map((p,i)=>Math.hypot(p[0]-points[i][0],p[1]-points[i][1]));
      const sum=lengths.reduce((a,b)=>a+b,0);let d=(time%3600)/3600*sum;
      for(let i=0;i<lengths.length;i++){if(d<=lengths[i]){const p=lerp(points[i],points[i+1],d/(lengths[i]||1));circle(p[0],p[1],3.4,"#fbfdff",color);break;}d-=lengths[i];}
    }
    function roleScene(W,H,small,time,t){
      const r=window.Workbench.market.roles, selected=options.role;
      const nodes=small?[[60,164],[172,180],[284,164]]:[[454,49],[502,130],[454,212]];
      const origin=small?[170,47]:[159,97], coreR=small?32:56;
      nodes.forEach(([x,y],i)=>{
        const active=selected===0||selected===i+1;
        const points=small?[[170,99],[170,116],[x,135],[x,y]]:[[210,137],[275,163],[x-75,y+15],[x,y]];
        wire(points,active?paints[i][2]:t.wire,time+i*280,active);
      });
      stack(...origin,coreR,3,paints[0],t);
      if(small){
        text("9,760",34,38,22,t.ink,{mono:true,weight:750,align:"left"});text("岗位描述",34,60,12,t.muted,{align:"left"});
      }else{
        text("9,760",159,199,28,t.ink,{mono:true,weight:750});text("岗位描述",159,226,14,t.muted);
      }
      hits=[];
      nodes.forEach(([x,y],i)=>{
        const active=selected===i+1,rr=small?21:27;
        if(active){ctx.save();ctx.setLineDash([3,4]);ctx.strokeStyle=paints[i][2];ctx.lineWidth=1.2;ctx.beginPath();ctx.ellipse(x,y+9,rr*1.6,rr*.78,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
        stack(x,y-5,rr,active?2:1,paints[i],t);
        const align=small?"center":"left", tx=small?x:x+42, ty=small?y+36:y-5;
        text(r[i+1].short,tx,ty,small?12:15,t.ink,{mono:true,align,weight:750});
        text(window.Workbench.num(r[i+1].n)+" · "+window.Workbench.pct(r[i+1].n,r[0].n),tx,ty+20,small?10.5:13,t.muted,{mono:true,align});
        hits.push({left:x-rr*1.6,top:y-24,right:small?x+rr*1.6:tx+119,bottom:ty+33,kind:"role",index:i+1});
      });
    }
    function station(x,y,i,kind,selected,t,small){
      const c=selected?paints[kind==="career"?1:0]:[t.tile,t.grid,t.wire,t.wire],rr=small?23:32;
      slab(x,y+8,rr+6,5,c);
      if(kind==="records" || (kind==="systems"&&i===2)){
        stack(x,y-14,rr*.78,2,c,t);
      }else if(kind==="career"){
        ctx.lineWidth=2;path([[x-6,y+7],[x-6,y-36]],null,c[3],2.4);
        path([[x-6,y-35],[x+18,y-39],[x+13,y-27],[x-6,y-23]],selected?paints[(i+1)%4][0]:t.tile,c[3],1.5);
      }else{
        const dx=rr*.62;
        path([[x-dx,y-26],[x+dx,y-34],[x+dx,y-8],[x-dx,y]],c[0],c[3],1.6);
        path([[x-dx+4,y-21],[x+dx-5,y-27]],null,c[3],1.7);
        path([[x-dx+4,y-14],[x+dx-12,y-18]],null,c[3],1.5);
      }
    }
    function lessonScene(W,H,small,time,t){
      const l=options.lesson, idx=options.step,career=["onboard","move","hiring"].includes(l.group);
      const kind=career?"career":/search|ground|retrieval|data|evaluat/.test(l.id)?"records":"systems";
      const nodes=small?[[57,62],[217,62],[93,182],[253,182]]:[[82,135],[247,96],[410,148],[568,100]];
      for(let i=0;i<nodes.length-1;i++){
        const [x,y]=nodes[i],[xx,yy]=nodes[i+1]; const mid=(x+xx)/2;
        const points=small&&i===1?[[x,y+7],[x+39,y+20],[xx-38,yy-32],[xx,yy+7]]:[[x,y+7],[mid,y+20],[xx,yy+7]];
        wire(points,i<=idx?paints[0][2]:t.wire,time+i*250,i<=idx);
      }
      hits=[];
      nodes.forEach(([x,y],i)=>{
        station(x,y,i,kind,idx===i,t,small);
        const step=l.steps[i],size=small?12:15;
        text(step.label,x,y+(small?33:48),size,i===idx?t.ink:t.muted,{weight:i===idx?760:550});
        if(!small){text("0"+(i+1),x,y+71,12,i===idx?paints[0][1]:t.muted,{mono:true});}
        hits.push({left:x-47,right:x+47,top:y-41,bottom:y+63,kind:"step",index:i});
      });
    }
    function draw(now){
      if(disposed||!canvas.isConnected)return;
      const rect=canvas.getBoundingClientRect(),small=rect.width<460;
      const W=small?344:660,H=small?248:258,dpr=Math.min(window.devicePixelRatio||1,3);
      w=rect.width;h=rect.height;if(!w||!h)return;
      const width=Math.round(w*dpr),height=Math.round(h*dpr);if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      const t=themes[document.documentElement.dataset.theme]||themes.light;
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle=t.paper;ctx.fillRect(0,0,w,h);
      sx=sy=Math.min(w/W,h/H);offsetX=(w-W*sx)/2;offsetY=(h-H*sy)/2;
      ctx.translate(offsetX,offsetY);ctx.scale(sx,sy);
      mesh(t,W,H);
      const time=(paused||reduced)?elapsed:elapsed+now-start;
      if(options.lesson.id==="role-map")roleScene(W,H,small,time,t);else lessonScene(W,H,small,time,t);
    }
    function animate(now){
      draw(now);
      if(!paused&&!reduced&&!disposed&&!document.hidden)frame=requestAnimationFrame(animate);
    }
    function refresh(){cancelAnimationFrame(frame);if(!document.hidden)animate(performance.now());}
    function pick(evt,click){
      const b=canvas.getBoundingClientRect(),x=(evt.clientX-b.left-offsetX)/sx,y=(evt.clientY-b.top-offsetY)/sy;
      const hit=hits.find(r=>x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom);
      canvas.style.cursor=hit?"pointer":"default";if(click&&hit)options.onPick(hit.kind,hit.index);
    }
    const onClick=e=>pick(e,true),onMove=e=>pick(e,false);
    canvas.addEventListener("click",onClick);canvas.addEventListener("pointermove",onMove);
    const observer=new ResizeObserver(refresh);observer.observe(canvas);
    document.addEventListener("visibilitychange",refresh);refresh();
    return {
      pause(value){const now=performance.now();if(!paused)elapsed+=now-start;paused=value;start=now;refresh();},
      reset(){elapsed=0;start=performance.now();refresh();},
      redraw:refresh,
      destroy(){disposed=true;cancelAnimationFrame(frame);observer.disconnect();document.removeEventListener("visibilitychange",refresh);canvas.removeEventListener("click",onClick);canvas.removeEventListener("pointermove",onMove);}
    };
  }
  window.WorkbenchScene={attach};
})();
