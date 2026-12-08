"use strict";
(() => {
  const paths={
    book:'<path d="M3 5c3-1.5 6-1.1 9 1 3-2.1 6-2.5 9-1v14c-3-1.5-6-1-9 1-3-2-6-2.5-9-1z"/><path d="M12 6v14"/>',
    flask:'<path d="M9 3h6m-5 0v6l-6 10c-.7 1.1.1 2 1.3 2h13.4c1.3 0 2-.9 1.3-2L14 9V3m-7 12h10"/>',
    journal:'<path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M8 3v18m3-12h5m-5 4h5"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
    moon:'<path d="M20 14a8.5 8.5 0 0 1-10-10A8.6 8.6 0 1 0 20 14Z"/>',
    sprout:'<path d="M12 21v-8m0 4c-6 0-8-3-8-8 5 0 8 2 8 8Zm0-4c0-6 3-9 9-9 0 6-3 9-9 9Z"/>',
    compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12c5 3 13 3 18 0m-9 0v3"/>',
    flag:'<path d="M5 21V4c4-4 8 4 14 0v10c-5 4-10-4-14 0"/>',
    route:'<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8"/>',
    down:'<path d="m6 9 6 6 6-6"/>',right:'<path d="m9 6 6 6-6 6"/>',left:'<path d="m15 6-6 6 6 6"/>',
    replay:'<path d="M4 11a8 8 0 1 1 1 6M4 5v6h6"/>',pause:'<path d="M8 5v14M16 5v14"/>',
    play:'<path d="m8 4 11 8-11 8z"/>',expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6"/>',
    check:'<path d="m4 12 5 5L20 6"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',
    bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',link:'<path d="m10 14 4-4m-6 3-2 2a3 3 0 1 0 4 4l3-3m-2-8 3-3a3 3 0 0 1 5 4l-2 2"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    list:'<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3" cy="6" r=".7"/><circle cx="3" cy="12" r=".7"/><circle cx="3" cy="18" r=".7"/>',
    target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    note:'<path d="M4 4h12l4 4v12H4zM15 4v5h5M8 13h8m-8 3h6"/>',
    database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 4 16 4 16 0V5m-16 7v6c0 4 16 4 16 0v-6"/>',
    code:'<path d="m7 6-5 6 5 6m10-12 5 6-5 6m-4-15-3 18"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
    upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
    chart:'<path d="M3 3v18h18M7 16v-5m5 5V7m5 9v-8"/>',
    folder:'<path d="M3 6h7l2 3h9v11H3z"/>',edit:'<path d="m4 16 11-11 4 4L8 20H4zM13 7l4 4"/>',
    settings:'<path d="M3 6h7m4 0h7M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="12" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
    external:'<path d="M13 3h8v8m0-8-10 10M9 5H4v15h15v-5"/>',
    trash:'<path d="M3 6h18M8 6V3h8v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
    checkcircle:'<circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    laptop:'<path d="M5 4h14v13H5zM2 20h20"/>',tag:'<path d="M3 4h8l10 10-7 7L3 10z"/><circle cx="7" cy="8" r="1"/>'
  };
  const h=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const icon=(name,size=18)=>'<svg aria-hidden="true" focusable="false" class="ico" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(paths[name]||paths.note)+'</svg>';
  const source=s=>'<a class="source" target="_blank" rel="noopener noreferrer" href="'+h(window.Workbench.validUrl(s.url))+'">'+h(s.label)+icon("external",14)+'</a>';
  const choice=(name,value,checked,label)=>'<label class="quiz-choice"><input type="radio" name="'+name+'" value="'+h(value)+'" '+(checked?"checked":"")+' required><span>'+h(label)+'</span></label>';
  function saveFile(content,type,name){
    const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement("a");
    a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
  }
  function merge(local,incoming){
    const M=window.Workbench, imported=M.clean(incoming), result=M.clean(local);
    for(const key of ["passed","casePassed","bookmarks"])result[key]=[...new Set([...result[key],...imported[key]])];
    const localStarter=result.drafts["starter.py"]??result.code;
    result.code=result.code??imported.code;
    result.drafts={...imported.drafts,...result.drafts};
    if(localStarter!==null)result.drafts["starter.py"]=localStarter;
    result.review={...imported.review,...result.review};
    result.assessment={...imported.assessment,...result.assessment};
    result.projectChecks={...imported.projectChecks,...result.projectChecks};
    for(const l of M.lessons) result.visited[l.id]=[...new Set([...(result.visited[l.id]||[]),...(imported.visited[l.id]||[])])];
    result.notes={...imported.notes,...result.notes};result.labs={...imported.labs,...result.labs};
    const ids=new Set(result.jobs.map(j=>j.id));result.jobs.push(...imported.jobs.filter(j=>!ids.has(j.id)));
    return M.clean(result);
  }
  window.WorkbenchUI={h,icon,source,choice,saveFile,merge};
})();
