// Use a new browser profile, a unique QA namespace, and synthetic records only.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {pathToFileURL}=require('node:url');
const build=path.resolve(process.env.RETENTION_BUILD||'dist/learning');
const output=process.env.RETENTION_QA_OUTPUT;
const server=http.createServer((req,res)=>{
  const file=path.resolve(build,'.'+new URL(req.url,'http://localhost').pathname);
  if(!file.startsWith(build+path.sep)){res.writeHead(403).end();return;}
  try{
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
    res.end(fs.readFileSync(file));
  }catch{res.writeHead(404).end();}
});
async function check(browser,origin,source,width){
  const context=await browser.newContext({viewport:{width,height:width<650?844:900},reducedMotion:'reduce'});
  context.setDefaultTimeout(7000);
  const errors=[],qa='retention-'+width+'-'+Date.now();
  const url=source+'?integration-qa='+qa,mode=source.startsWith('file:')?'offline':'http';
  const page=await context.newPage();
  context.on('weberror',e=>errors.push(e.error().message));
  await context.route(/^https?:/,r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const snap=async name=>{
    if(!output)return;
    fs.mkdirSync(output,{recursive:true});
    await page.screenshot({path:path.resolve(output,mode+'-'+name+'-'+width+'.png')});
  };
  const click=selector=>page.locator(selector).first().click();
  const map=async()=>{await click('.nav-item[data-action="map"]');await page.locator('.study-start').waitFor();};
  const visit=async hash=>{await page.goto(url+hash);await page.waitForFunction(()=>!!globalThis.LBBLearningEngine);};
  const ready=target=>target.waitForFunction(()=>document.querySelector('.workspace-status')?.textContent===''&&document.querySelector('.workspace-task'));
  await visit('#learn/map');
  const before=await page.evaluate(()=>LBBLearningEngine.backup());
  await snap('home');
  if(width<650){
    assert.equal(await page.locator('[data-study-course]:visible').count(),26);
    const search=page.locator('#lbb-map-search');
    await search.fill('CS50P');
    assert.ok(await page.locator('[data-study-course="cs50p"]').isVisible());
    assert.ok(!await page.locator('[data-study-course="modern"]').isVisible());
    await search.fill('');
    await click('[data-study-diagram]');await page.locator('#atlas-map-panel').waitFor();
    await click('[data-study-diagram]');await click('[data-study-course="cs50p"]');
    await page.waitForURL(/#learn\/course\/cs50p$/);await map();
  }
  const lesson=async hash=>{
    await page.waitForFunction(h=>location.hash===h&&document.querySelector('.study-steps [aria-current]')?.hash===h,hash);
    assert.equal(await page.locator('.study-next').count(),1);
    assert.ok(await page.locator('#lbb-main').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  };
  for(const [track,steps] of [
    ['robot',['modern/robotics/rf-transform/lab','modern/robotics/rf-forward-kinematics/lab','modern/robotics/rf-inverse-kinematics/lab']],
    ['model',['cs336/authored/cs336-tokenization/lab','cme295/authored/attention/lab','cme295/authored/sampling/lab']],
    ['agent',['hfagents/authored/hfagents-state/exercise','hfagents/authored/hfagents-tools/exercise','hfagents/authored/hfagents-loop/exercise']]
  ]){
    await click('[data-study-pick="'+track+'"]');await click('.study-start .study-go');
    for(const [i,step] of steps.entries()){
      const hash='#learn/lesson/'+step;
      await lesson(hash);
      if(track!=='agent')assert.ok(await page.locator('.study-next details').count());
      if(track==='agent'){
        const pick=[1,0,2][i],messages=new Set();
        for(const guess of [(pick+1)%3,(pick+2)%3,pick]){
          await click('[data-study-answer="'+guess+'"]');
          const message=await page.locator('.study-check [role="status"]').innerText();
          assert.match(message,guess===pick?/判断正确/:/再想一想/);
          assert.ok(await page.locator('.study-check [role="status"]').evaluate(el=>{
            const bounds=el.getBoundingClientRect(),viewport=el.closest('#lbb-main').getBoundingClientRect();
            return bounds.top>=viewport.top-1&&bounds.bottom<=viewport.bottom+1;
          }),'answer and follow-up must be visible');
          messages.add(message);
        }
        assert.equal(messages.size,3);
        assert.match(await page.locator('.study-check code').innerText(),[/refuse/,/true/,/10 ms/][i]);
        assert.ok(await page.locator('#aid-answer').isVisible());
        if(!i)await snap('answer');
      }
      if(i===0){
        await click('[data-study-pin]');await map();await page.reload();
        const go=page.locator('.study-start .study-go');
        assert.equal(await go.getAttribute('href'),'#learn/lesson/'+steps[1]);
        if(track==='agent')await snap('resume');
        await go.click();
      }else if(i===1)await click('.study-next .study-go');
    }
    if(track==='robot'){
      await click('#rf-tab-practice');
      await page.waitForURL(/\/practice$/);
    }
    const last=new URL(page.url()).hash;
    await map();await page.reload();
    assert.equal(await page.locator('.study-start .study-go').getAttribute('href'),last);
  }
  assert.deepEqual((await page.evaluate(()=>LBBLearningEngine.backup())).tables,before.tables);
  const seed=await page.evaluate(async qa=>{
    const key='lbb-personal-routes-v1:qa:'+qa,today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const profile={id:crypto.randomUUID(),name:'试学回归',goal:'agent',courseIds:['cs50p','tools'],startCourseId:'cs50p',currentCourseId:'cs50p',minutes:30,days:1,start:today,progression:'current',device:'browser',status:'active'};
    profile.taskIds=(await LBBLearningEngine.adopt(profile)).taskIds;
    const id=profile.taskIds[0];
    await LBBLearningEngine.updateTask({id,routeId:profile.id,title:'改名的第一讲',due:today,minutes:30,note:'已改名'});
    const manual=await LBBLearningEngine.createTask({profile,requestId:crypto.randomUUID(),courseId:'tools',title:'手工练习',due:today,minutes:10,note:'手动创建'});
    localStorage.setItem(key,JSON.stringify({version:1,activeId:profile.id,items:[profile]}));
    return {key,id,other:manual.id};
  },qa);
  await page.reload();
  assert.equal(await page.locator('[data-study-pick="recent"]').count(),0,'guest bookmarks stay separate');
  await visit('#learn/today');await ready(page);
  await click('[data-action="workspace-open-current"]');
  await page.waitForURL(/\/cs50p\/authored\/cs50p-functions\//);
  await visit('#learn/today');await ready(page);
  await click('[data-action="workspace-task-lesson"]');await page.waitForURL(/\/cs50p\/authored\/cs50p-functions\//);
  await visit('#learn/records');await click('[data-action="workspace-backup"]');
  const file=page.locator('#workspace-backup-file'),submit=page.locator('#lbb-workspace-form [type="submit"]');
  const select=body=>file.setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(body)});
  assert.ok(await submit.isDisabled());
  await select(JSON.stringify(before));await page.waitForSelector('#workspace-backup-preview:not(:empty)');
  await page.waitForFunction(()=>!document.querySelector('#lbb-workspace-form [type=submit]').disabled);
  await select('{');await page.waitForSelector('.workspace-form-error:not(:empty)');
  assert.ok(await submit.isDisabled());assert.equal(await page.locator('#workspace-backup-preview').innerText(),'');
  assert.equal((await page.evaluate(()=>LBBLearningEngine.snapshot())).tasks.length,2);
  await click('[data-action="workspace-dialog-close"]');
  await visit('#learn/today');await ready(page);
  const other=await context.newPage();
  await other.goto(url+'#learn/today');await ready(other);
  const start=id=>'[data-action="workspace-start"][data-value="'+id+'"]';
  await click(start(seed.id));
  const focusKey=seed.key+':focus-v2';
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.running,focusKey);
  await other.locator(start(seed.other)).click();
  await other.waitForSelector('#lbb-workspace-toast:not(:empty)');
  const focus=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),focusKey);
  assert.equal((await focus(other)).taskId,seed.id);
  await other.reload();await ready(other);await other.close();
  assert.equal((await focus(page)).running,true,'nonowner pagehide cannot pause the owner');
  await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.seconds>=1,focusKey);
  await page.reload();await ready(page);
  assert.equal((await focus(page)).running,false);
  assert.ok((await focus(page)).seconds>=1);
  await click('[data-action="workspace-focus-finish"]');
  await page.locator('#lbb-workspace-form [name="note"]').fill('测试记录');
  await submit.click();
  await page.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)),focusKey);
  const result=await page.evaluate(()=>LBBLearningEngine.backup());
  assert.equal(result.tables.sessions.length,0,'sub-minute focus does not create a minute');
  assert.equal(result.tables.study_receipts.length,1);
  assert.match(JSON.stringify(result.tables.learning_entries),/本次专注计时 0 分 [1-9]\d* 秒/);
  await visit('#learn/records');await click('[data-action="workspace-backup"]');
  await select(JSON.stringify(before));await page.waitForFunction(()=>!document.querySelector('#lbb-workspace-form [type=submit]').disabled);
  await submit.click();await page.locator('#lbb-workspace-dialog').waitFor({state:'hidden'});
  assert.equal((await page.evaluate(()=>LBBLearningEngine.snapshot())).tasks.length,0);
  const safety=await page.evaluate(()=>LBBLearningEngine.safetyBackup());
  assert.equal(safety.tables.tasks.length,2);assert.equal(safety.tables.study_receipts.length,1);
  assert.deepEqual(errors,[]);
  await context.close();console.log('OK',mode,width,'9 trials, resume, task IDs, restore and shared timer');
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
  try{
    for(const source of [origin+'/index.html',pathToFileURL(path.join(build,'standalone.html')).href])
      for(const width of [1440,390])await check(browser,origin,source,width);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
