  // Keep the index in memory. Opening a link is the only action that uses the network.
  const materialCatalog=__COURSE_MATERIALS__;
  const materialTypes={all:'全部',bili:'B 站',youtube:'YouTube',notes:'课件与讲义',github:'GitHub'};
  let materialType='all',materialSearch='';
  const materialLabels={video:'视频',notes:'课件',code:'代码',site:'相关网站'};
  const materialPaths={
    video:'M4 5h16v14H4z M10 9l5 3-5 3z',
    code:'M8 7l-5 5 5 5m8-10 5 5-5 5m-3-13-2 16',
    notes:'M5 3h10l4 4v14H5z M14 3v5h5M9 12h6M9 16h5',
    site:'M14 4h6v6m0-6L10 14M10 5H4v15h15v-6'
  };
  function materialLinks(course){
    const links=materialCatalog[course.id]||[];
    const original=course.sources.filter(([,url])=>!links.some(link=>link.url===url))
      .map(([title,url])=>({title,url,source:'',kind:'site'}));
    return [...links,...original].map(link=>{
      const platform=({'www.bilibili.com':'bili','www.youtube.com':'youtube','github.com':'github'})[new URL(link.url).hostname];
      const label=platform?materialTypes[platform]:materialLabels[link.kind];
      return {...link,platform,label};
    });
  }
  function materialList(links){
    return `<div class="material-links">${links.map(({kind,source,title,url,platform,label})=>{
      const descriptor=[label,platform==='github'?materialLabels[kind]:'',source].filter(Boolean).join(' · ');
      return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-material-kind="${kind}" data-material-platform="${platform||'web'}">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="${materialPaths[kind]}"/></svg>
        <span><small>${esc(descriptor)}</small>${esc(title)} <span aria-hidden="true" class="material-out">↗</span></span></a>`;
    }).join('')}</div>`;
  }
  function renderCourseMaterials(){
    const course=expansionById[state.course];
    const summary=main.querySelector('.aid-course-summary,.rf-course-summary');
    if(!summary||!course)return;
    const links=materialLinks(course);
    summary.insertAdjacentHTML('afterend',`<details class="course-materials">
      <summary><b>课程资源</b><span>B 站 · YouTube · 课件 · GitHub</span></summary>
      ${materialList(links)}</details>`);
  }
  function renderResourcesPage(){
    const p=activePersonal();
    const coursesInScope=p&&resourceScope==='route'?p.courseIds.map(id=>expansionById[id]).filter(Boolean):expansionCourses;
    const rows=coursesInScope.map(course=>({course,links:materialLinks(course)}));
    const scope=p?`<div class="workspace-section-top workspace-resource-toolbar"><div class="workspace-view-switch">
      ${[['route','本路线资料'],['all','全部资料']].map(([id,label])=>`<button type="button" data-action="workspace-resource-scope" data-value="${id}" aria-pressed="${resourceScope===id}">${label}</button>`).join('')}
      </div></div>`:'';
    main.innerHTML=workspaceHeading('','学习资料','按课程查找视频、课件和代码。外部资料在新标签页打开。')+scope+`
      <section class="material-library" aria-label="课程资料目录">
        <div class="material-bar">
          <label><i data-lucide="search" aria-hidden="true"></i><input type="search" id="material-search" placeholder="搜索课程、主题或作者" aria-label="搜索课程、主题或作者" value="${esc(materialSearch)}"></label>
          <div role="group" aria-label="资料筛选">${Object.entries(materialTypes).map(([id,label])=>
            `<button type="button" data-material-filter="${id}" aria-pressed="${id===materialType}">${label}</button>`).join('')}</div>
        </div>
        <div class="material-meta"><span role="status"></span><button type="button" data-material-clear>清除筛选</button></div>
        <div class="material-results"></div>
      </section>`;
    const library=main.querySelector('.material-library'),input=library.querySelector('input');
    const filters=library.querySelectorAll('[data-material-filter]'),clear=library.querySelector('[data-material-clear]');
    const normalize=value=>value.toLowerCase().replace(/\s+/g,'');
    function update(){
      const q=normalize(materialSearch);
      let count=0,total=0;
      const results=rows.map(({course,links})=>{
        const inCourse=normalize([course.id,course.label,course.title,course.summary].join(' ')).includes(q);
        const matches=links.filter(link=>(materialType==='all'||materialType===link.platform||materialType===link.kind)
          &&(inCourse||normalize([link.title,link.label,link.source,materialLabels[link.kind]].join(' ')).includes(q)));
        if(!matches.length)return '';
        count++;total+=matches.length;
        const current=p&&(p.currentCourseId||p.startCourseId)===course.id;
        return `<article class="material-course" data-material-course="${esc(course.id)}">
          <header>${current?'<span class="workspace-current-tag">正在学习</span>':''}
            <h2>${esc(course.label)}</h2><p>${esc(course.title)}</p>
            <div>${button('课程目录','workspace-open-course',course.id)}${p&&!p.courseIds.includes(course.id)?button('加入个人路线','personal-add',course.id):''}</div>
          </header>${materialList(matches)}</article>`;
      }).join('');
      library.querySelector('.material-results').innerHTML=results||'<p class="material-empty">没有找到匹配的资料。试试课程简称，或清除筛选后重新查找。</p>';
      library.querySelector('[role="status"]').textContent=`${count} 门课程 · ${total} 条资料`;
      clear.hidden=!materialSearch&&materialType==='all';
      for(const el of filters)el.setAttribute('aria-pressed',String(el.dataset.materialFilter===materialType));
    }
    input.addEventListener('input',()=>{materialSearch=input.value;update();});
    for(const el of filters)el.addEventListener('click',()=>{materialType=el.dataset.materialFilter;update();});
    clear.addEventListener('click',()=>{materialSearch=input.value='';materialType='all';update();input.focus();});
    update();
  }
