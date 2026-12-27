import { READINESS_STEPS, emptyReadinessDraft, createReadinessPlan } from './generated/readiness.js';
import { DEVELOPMENT_MODULES, CHALLENGE_CATEGORIES } from './generated/curriculum.js';
import { emptyDevelopmentState, submitDiagnostic, submitModuleAttempt, diagnosticScore, completedModules, canTakeFollowUp, recommendedModules, toggleChallenge, buildPilotReport } from './generated/development.js';
import { parsePilotSnapshot, summarisePilot, PILOT_MODULE_IDS, PILOT_MIN_GROUP, PILOT_CONSENT_VERSION } from './generated/pilot.js';
import { SUBJECTS, PATHWAYS } from './generated/catalogue.js';

const steps=[
 {title:'Readiness',head:'Prepare to teach Grade 10',description:'Find your teaching assignment, verify the source and organise a practical readiness plan.',time:'2 min'},
 {title:'Teaching support',head:'From uncertainty to a lesson plan',description:'See how Soma Teacher can help organise classroom preparation while keeping the teacher in control.',time:'3 min'},
 {title:'Professional learning',head:'Identify gaps and build confidence',description:'Take an original scenario-based readiness check, practise through six modules and revisit your understanding.',time:'4 min'},
 {title:'Pilot participation',head:'Teachers decide what to share',description:'Demonstrate an invitation, informed consent and a voluntary progress snapshot.',time:'2 min'},
 {title:'Coordinator view',head:'See where teachers need support',description:'Review fictional cohort participation, paired readiness results and implementation challenges.',time:'3 min'},
 {title:'Next steps',head:'From demonstration to partnership',description:'Discuss an agreed small pilot and what would constitute useful evidence for KICD.',time:'1 min'},
];
const coaches=[
 {id:'planning',question:'How can I turn a verified learning outcome into a manageable lesson?',answer:'Start by identifying the learner action and acceptable evidence. Use a short introduction, guided activity, independent explanation and feedback. Check the design and school plan before deciding the lesson sequence.'},
 {id:'resources',question:'How can I make a practical biology lesson work with limited materials?',answer:'Choose safe, locally available materials or a teacher-led demonstration. Rotate learners through shared stations, use observation sketches, and invite explanations of what was noticed. Do not substitute unsafe activities; follow school guidance.'},
 {id:'evidence',question:'How do I assess understanding during a practical lesson?',answer:'Ask learners to explain their observations using a short checkpoint, sketch or exit ticket. Compare their explanations with the verified intended outcome, give specific feedback and decide who needs support.'},
];
function fresh(){
  return {step:0,pathway:'stem',subject:'ke-cbe-g10-biology',readiness:emptyReadinessDraft(),coach:'planning',answerVisible:false,planVisible:false,
    learning:emptyDevelopmentState('synthetic-rehearsal-scenario'),stage:'baseline',baselineChoices:{},followChoices:{},moduleId:DEVELOPMENT_MODULES[0].id,moduleChoices:{},practice:false,moduleFeedback:'',
    consent:false,member:'invited',snapshot:null,shareCount:0,confirmWithdraw:false,confirmReset:false};
}
let state=fresh();
const screen=document.getElementById('screen'),nav=document.getElementById('nav'),footer=document.getElementById('footer');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const msg=text=>{document.getElementById('live').textContent=text;};
const metric=(label,value,small='')=>'<div class="metric"><span>'+esc(label)+'</span><strong>'+esc(value)+'</strong>'+(small?'<small>'+esc(small)+'</small>':'')+'</div>';
const button=(label,action,options={})=>'<button type="button" class="'+(options.secondary?'secondary':options.danger?'danger':'primary')+'" data-action="'+esc(action)+'"'+(options.value?' data-value="'+esc(options.value)+'"':'')+(options.disabled?' disabled':'')+'>'+esc(label)+'</button>';
const note=(text,success=false)=>'<p class="note'+(success?' success':'')+'">'+esc(text)+'</p>';
const presenter=text=>'<details class="presenter"><summary>Presenter cue</summary><p>'+esc(text)+'</p></details>';
const checked=value=>value?' checked':'';
const activeSubject=()=>SUBJECTS.find(s=>s.id===state.subject)||SUBJECTS[0];
const activePath=()=>PATHWAYS.find(p=>p.id===state.pathway)||PATHWAYS[0];
const shownScore=(stage)=>{let value=diagnosticScore(state.learning[stage],stage);return value===null?'Not taken':value+'/6';};
const currentSnapshot=()=>{const {version,baselineCorrect,followUpCorrect,completedModules:modules,challenges}=buildPilotReport(state.learning);return parsePilotSnapshot({version,baselineCorrect,followUpCorrect,completedModules:modules,challenges});};
function download(name,content){
  const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),500);
}
function hero(){
  const s=steps[state.step];
  return '<section class="hero"><p class="eyebrow">'+(state.step===4?'Coordinator preview':state.step===5?'Pilot discussion':'Teacher preview · Fictional account')+'</p><h1>'+esc(s.head)+'</h1><p>'+esc(s.description)+'</p><div class="step-text">Step '+(state.step+1)+' of '+steps.length+' · suggested '+esc(s.time)+'</div><progress max="'+steps.length+'" value="'+(state.step+1)+'" aria-label="Demonstration progress"></progress></section>';
}
function readiness(){
  const subject=activeSubject(),path=activePath();
  const options=SUBJECTS.filter(s=>s.pathways.includes(state.pathway));
  return '<div class="metrics">'+metric('Teaching grade','10','Senior school')+metric('Readiness checklist',state.readiness.completed.length+'/6','Self-assessed')+metric('Source status',subject.fullVerified?'Reviewed':'Pending','Authorised source check required')+'</div>'+
  '<div class="grid"><section class="card"><h2>Teaching assignment</h2><p class="small">Staged catalogue labels, not an official curriculum reproduction.</p><label class="field">Pathway<select id="pathway">'+PATHWAYS.map(p=>'<option value="'+esc(p.id)+'"'+(p.id===path.id?' selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><label class="field">Subject<select id="subject">'+options.map(s=>'<option value="'+esc(s.id)+'"'+(s.id===subject.id?' selected':'')+'>'+esc(s.name)+'</option>').join('')+'</select></label><div class="list-block"><strong>Document discovery status</strong><p>'+esc(subject.gradeMatched?'Staged document title matches Grade 10.':'Staged document grade mismatch. Do not rely on it.')+'</p><p>Full official design is not verified in this demonstration. No strands, outcomes or official lesson allocation are reproduced.</p></div>'+
  '<label class="field">Source reference (optional)<textarea id="sourceReference" maxlength="300" placeholder="Record an authorised edition and page reference after verification. Use fictional notes only.">'+esc(state.readiness.sourceReference)+'</textarea></label>'+
  '<label class="field">Preparation actions<textarea id="preparation" maxlength="500" placeholder="For example: organise a short observation task, confirm the verified outcome.">'+esc(state.readiness.preparation)+'</textarea></label>'+
  '<label class="field">Questions for the department<textarea id="questions" maxlength="500" placeholder="For example: which edition should we use?">'+esc(state.readiness.questions)+'</textarea></label>'+
  '<div class="actions">'+button('Download planning draft','download-plan',{secondary:true})+'</div></section>'+
  '<section class="card"><h2>Teacher readiness checklist</h2><p class="small">Mark the areas you feel prepared to handle. This is self-assessment, not verification of the design.</p>'+
  READINESS_STEPS.map(s=>'<label class="check-row"><input type="checkbox" data-readiness="'+esc(s.id)+'"'+checked(state.readiness.completed.includes(s.id))+'><span><strong>'+esc(s.title)+'</strong><small>'+esc(s.description)+'</small></span></label>').join('')+
  note('Verified curriculum assistance stays locked until authorised source access and an independently reviewed learning outcome are available.')+'</section></div>'+presenter('Start with Biology in the STEM pathway. Mark two readiness items, then show that the source warning remains unchanged. We organise teacher preparation, not replace the design.');
}
function coaching(){
  const coach=coaches.find(c=>c.id===state.coach)||coaches[0];
  return '<div class="grid"><section class="card"><span class="badge warn">Prepared demonstration responses</span><h2>AI teaching support</h2><p>Choose a representative teacher question. The rehearsal uses prewritten original pedagogical examples, not a live Gemini request or official guidance.</p><fieldset><legend>Select a question</legend>'+
  coaches.map(c=>'<label class="option"><input type="radio" name="coach" value="'+esc(c.id)+'"'+checked(c.id===state.coach)+'><span>'+esc(c.question)+'</span></label>').join('')+'</fieldset><div class="actions">'+button('Show example guidance','coach-answer')+'</div>'+
  (state.answerVisible?'<div class="list-block"><strong>Illustrative response · not live AI</strong><p>'+esc(coach.answer)+'</p></div>':'')+
  note('No externally generated content, curriculum text or learner information is sent anywhere.')+'</section>'+
  '<section class="card"><h2>Lesson preparation example</h2><p>A reusable teaching structure illustrated with a general Biology observation activity. It is not an official Grade 10 lesson design, strand or outcome.</p>'+
  '<div class="actions">'+button('Build example lesson plan','lesson',{secondary:true})+'</div>'+
  (state.planVisible?'<div class="lesson-sequence"><div><strong>1 · Introduction — 5 min</strong><p>Ask learners to describe familiar observations. Identify their prior understanding.</p></div><div><strong>2 · Guided practical activity — 15 min</strong><p>Use safe observation materials or a teacher demonstration. Invite groups to describe similarities and differences.</p></div><div><strong>3 · Independent explanation — 10 min</strong><p>Ask each learner to sketch or explain one observation in their own words.</p></div><div><strong>4 · Formative feedback — 5 min</strong><p>Compare responses with the teacher-verified intended outcome; identify misconceptions and next steps.</p></div></div>'+note('Illustrative 35-minute structure only. Adapt to the timetable, safety guidance, available materials and verified design.'):'')+
  '</section></div>'+presenter('Choose the limited-materials question. Show a practical preparation example. Explicitly state that the live assistant is a separate authenticated product feature and this demonstration uses a prepared response.');
}
function questionHTML(q,i,scope,selected,disabled=false){
  return '<fieldset class="question"><legend>'+esc(q.prompt)+'</legend>'+q.options.map((o,j)=>'<label class="option"><input type="radio" name="'+esc(scope+'-'+i)+'" data-quiz="'+esc(scope)+'" data-question="'+esc(i)+'" value="'+j+'"'+checked(selected===j)+(disabled?' disabled':'')+'><span>'+esc(o)+'</span></label>').join('')+'</fieldset>';
}
function diagnostic(stage){
  const done=state.learning[stage],choice=stage==='baseline'?state.baselineChoices:state.followChoices,locked=stage==='followUp'&&!canTakeFollowUp(state.learning);
  if(locked)return note('Complete the baseline and all six module checks to unlock the follow-up.');
  if(done)return '<div class="list-block"><strong>'+esc(shownScore(stage))+' recommended responses in this practice check</strong><p>This practice score is not a measure of official teacher competence or a certificate.</p></div>'+DEVELOPMENT_MODULES.filter(m=>done[m.id]!==m[stage].correct).map(m=>'<div class="list-block"><strong>'+esc(m.title)+'</strong><p>'+esc(m[stage].explanation)+'</p></div>').join('');
  return '<div class="questions">'+DEVELOPMENT_MODULES.map(m=>questionHTML(m[stage],m.id,stage,choice[m.id])).join('')+'</div><div class="actions">'+button('Submit '+(stage==='baseline'?'baseline':'follow-up'),'diagnostic',{disabled:Object.keys(choice).length!==6})+'</div>';
}
function moduleLesson(){
  const m=DEVELOPMENT_MODULES.find(x=>x.id===state.moduleId)||DEVELOPMENT_MODULES[0],result=state.learning.results[m.id],choices=state.moduleChoices[m.id]||{};
  return '<h2>'+esc(m.title)+'</h2><p>'+esc(m.objective)+'</p><span class="badge">'+m.minutes+' min estimated practice</span>'+
  m.lesson.map(l=>'<div class="list-block"><strong>'+esc(l.title)+'</strong><p>'+esc(l.text)+'</p></div>').join('')+
  '<div class="list-block"><strong>Practice activity</strong><p>'+esc(m.practice)+'</p></div>'+
  (!state.learning.baseline?note('Complete your baseline before recording a module check.'):'<label class="check-row"><input type="checkbox" id="practice"'+checked(state.practice)+'><span>I have reviewed the practice activity in this rehearsal.</span></label><div class="questions">'+m.checks.map((q,i)=>questionHTML(q,i,'module',choices[i])).join('')+'</div><div class="actions">'+button('Check module understanding','module-submit',{disabled:!state.practice||Object.keys(choices).length!==2})+'</div>'+
  (result?note('Latest check: '+result.latestScore+'/2. '+(result.bestScore===2?'Module completed.':'Review the explanations and retry.'),result.bestScore===2):'')+
  (state.moduleFeedback?'<div class="list-block"><strong>Feedback</strong><p>'+esc(state.moduleFeedback)+'</p></div>':''));
}
function learning(){
  const complete=completedModules(state.learning),recommended=recommendedModules(state.learning);
  return '<div class="metrics">'+metric('Baseline',shownScore('baseline'),'6 original scenarios')+metric('Module checks',complete.length+'/6','Completed')+metric('Follow-up',shownScore('followUp'),'Practice, not certification')+'</div>'+
  '<section class="card"><div class="inline"><div><h2>Professional learning journey</h2><p class="small">Use the real scenario questions and scoring rules, or load a clearly labelled fictional checkpoint to keep a meeting on time.</p></div><span class="badge warn">Original Soma Teacher practice</span></div><div class="actions">'+
  button('Baseline','learn-tab',{secondary:state.stage!=='baseline',value:'baseline'})+button('Modules','learn-tab',{secondary:state.stage!=='modules',value:'modules'})+button('Follow-up','learn-tab',{secondary:state.stage!=='followUp',value:'followUp'})+'</div>'+
  '<div class="actions">'+button('Load fictional completed checkpoint','checkpoint',{secondary:true})+'</div>'+note('The completed checkpoint contains synthetic answers and does not indicate that any real teacher completed training.')+'</section>'+
  '<div class="stack">'+(state.stage==='modules'?'<div class="grid"><section class="card"><h2>Training modules</h2><div class="modules">'+DEVELOPMENT_MODULES.map(m=>'<button type="button" class="module" data-action="module-select" data-value="'+esc(m.id)+'" aria-pressed="'+(state.moduleId===m.id)+'"><span>'+esc(m.title)+'</span><small>'+esc(complete.includes(m.id)?'Complete':recommended[0]===m.id?'Recommended':m.minutes+' min')+'</small></button>').join('')+'</div></section><section class="card">'+moduleLesson()+'</section></div>':'<section class="card"><h2>'+esc(state.stage==='baseline'?'Baseline readiness check':'Follow-up readiness check')+'</h2>'+diagnostic(state.stage)+'</section>')+'</div>'+presenter('Demonstrate one real scenario or a module. For the seven-minute teacher journey, load the explicitly fictional completed checkpoint to show the before/after view without claiming real results.');
}
function participation(){
 const snapshot=currentSnapshot();
 const joined=state.member==='active';
 const memberLabel={invited:'Invited',active:'Consented',withdrawn:'Withdrawn'}[state.member];
 const displaySnapshot=snapshot?'<div class="list-block"><strong>Progress snapshot (device-reported)</strong><p>Baseline: '+esc(snapshot.baselineCorrect===null?'not taken':snapshot.baselineCorrect+'/6')+' · Modules: '+snapshot.completedModules.length+'/6 · Follow-up: '+esc(snapshot.followUpCorrect===null?'not taken':snapshot.followUpCorrect+'/6')+'</p><p>Challenges: '+esc(CHALLENGE_CATEGORIES.filter(c=>snapshot.challenges.includes(c.id)).map(c=>c.label).join(', ')||'None selected')+'</p></div>':note('Complete a baseline check or choose an implementation challenge to prepare a snapshot.');
 return '<div class="grid"><section class="card"><div class="inline"><h2>School pilot invitation</h2><span class="badge">'+esc(memberLabel)+'</span></div><p>Fictional School A · Grade 10 teacher pilot</p>'+
 note('This is a simulated invitation to a fictional participant. No account, email or actual school is created.')+
 (state.member==='invited'?'<div class="list-block"><strong>Participation notice · version '+PILOT_CONSENT_VERSION+'</strong><p>In a real pilot, Soma stores a consenting account reference and manually shared snapshots. Participation is voluntary, withdrawal clears the stored snapshot, and coordinators see aggregate results. This rehearsal stays entirely local.</p></div><label class="check-row"><input type="checkbox" id="consent"'+checked(state.consent)+'><span>I understand and voluntarily agree to join this fictional pilot.</span></label><div class="actions">'+button('Join fictional pilot','join',{disabled:!state.consent})+'</div>':joined?note('Consented locally. No snapshot is shared automatically.',true):note('Participation ended. No further sharing is allowed; restart the rehearsal to begin again.'))+
 (state.member!=='withdrawn'?'<div class="actions">'+(state.confirmWithdraw?button('Confirm withdrawal','withdraw',{danger:true})+button('Cancel','cancel-withdraw',{secondary:true}):button(joined?'Withdraw from pilot':'Decline invitation','confirm-withdraw',{danger:true}))+'</div>':'')+'</section>'+
 '<section class="card"><h2>Implementation feedback</h2><p>Select challenges. No details of any learner or real institution are needed.</p>'+
 CHALLENGE_CATEGORIES.map(c=>'<label class="check-row"><input type="checkbox" data-challenge="'+esc(c.id)+'"'+checked(state.learning.challenges.includes(c.id))+'><span>'+esc(c.label)+'</span></label>').join('')+
 displaySnapshot+'<div class="actions">'+button('Share this fictional snapshot','share',{disabled:!joined||!snapshot})+'</div>'+
 (state.snapshot?note('A snapshot was shared locally '+state.shareCount+' time'+(state.shareCount===1?'':'s')+'. The latest replaces the previous one. Switch to coordinator view to see the aggregate.',true):'<p class="small">No snapshot shared by this fictional account.</p>')+'</section></div>'+presenter('Tick consent, join, select planning time or practical materials, review the snapshot, then explicitly share it. No data is collected without this choice.');
}
// Ten invented shared reports with six paired checks, plus additional fictional consent and invite rows.
// No personal identifiers or school data. Never import this fixture into production.
const allModules=[...PILOT_MODULE_IDS];
const sampleRows=Array.from({length:10},(_,i)=>({
 status:'active',snapshot:{version:1,baselineCorrect:2+(i%3),followUpCorrect:i<6?4+(i%2):null,
 completedModules:i<6?[...allModules]:i<8?allModules.slice(0,2):allModules.slice(0,1),
 challenges:[...(i<6?['planning-time']:[]),...(i>=3&&i<8?['resources']:[]),...(i<4?['outcome-interpretation']:[]),...(i>=8?['digital-access']:[])]}
}));
const baselineRows=[...sampleRows,{status:'active',snapshot:null},{status:'invited',snapshot:null}];
function getSummary(){return summarisePilot([...baselineRows,{status:state.member,snapshot:state.snapshot}]);}
const count=x=>x===null?'Suppressed':String(x);
const percent=x=>x===null?'Suppressed':x+'%';
function evidenceText(){
 const s=getSummary();
 return ['SOMA TEACHER — DEMONSTRATION EVIDENCE DRAFT','SYNTHETIC DATA ONLY — NOT ACTUAL PILOT RESULTS','',
 'Fictional invitation records: '+(baselineRows.length+1),'Consented: '+s.active,'Latest shared snapshots: '+s.shared,'Paired readiness checks: '+s.pairedCount,'Withdrawn: '+s.withdrawn,
 'Baseline mean: '+percent(s.baselinePercent),'Follow-up mean: '+percent(s.followUpPercent),'','Module completion:',
 ...s.modules.map(m=>DEVELOPMENT_MODULES.find(x=>x.id===m.id).title+': '+count(m.count)),'','Implementation challenges:',
 ...s.challenges.map(c=>CHALLENGE_CATEGORIES.find(x=>x.id===c.id).label+': '+count(c.count)),'',
 'Privacy: paired means require at least '+PILOT_MIN_GROUP+' paired reports. Module/category counts below three, or with complements below three, are suppressed.','This is a fictional rehearsal of the aggregation logic. No productivity, classroom performance, curriculum approval or impact claim is made.','Not for presentation as actual evidence.'].join('\n');
}
function coordinator(){
 const s=getSummary();
 const bar=(label,value)=>'<div class="bar-line"><span>'+esc(label)+'</span>'+(value===null?'<span>Suppressed</span>':'<progress max="100" value="'+value+'" aria-label="'+esc(label)+'"></progress>')+'<strong>'+esc(percent(value))+'</strong></div>';
 return '<div class="inline"><p class="eyebrow">Fictional School A · illustrative cohort</p><span class="badge warn">Synthetic results — not research evidence</span></div>'+
 '<div class="metrics">'+metric('Invitation records',baselineRows.length+1,'Fictional accounts')+metric('Consented',s.active,'Active memberships')+metric('Shared snapshots',s.shared,'One per simulated account')+'</div>'+
 '<div class="grid"><section class="card"><h2>Paired readiness checks</h2><p>Descriptive means from the same '+s.pairedCount+' fictional accounts who completed both checks.</p><div class="compare">'+bar('Baseline',s.baselinePercent)+bar('Follow-up',s.followUpPercent)+'</div>'+note('Synthetic scenario scores only. No actual improvement or causal impact is demonstrated.')+'<p class="small">Awaiting response: '+s.invited+' · Withdrawn: '+s.withdrawn+' · Revoked: '+s.revoked+'</p></section>'+
 '<section class="card"><h2>Implementation challenges</h2><p>Number of shared synthetic snapshots selecting each category.</p><ul class="stat-list">'+s.challenges.map(c=>'<li><span>'+esc(CHALLENGE_CATEGORIES.find(x=>x.id===c.id).label)+'</span><span>'+esc(count(c.count))+'</span></li>').join('')+'</ul></section>'+
 '<section class="card"><h2>Professional learning</h2><p>Completed all modules: '+esc(count(s.completedAll))+'</p><ul class="stat-list">'+s.modules.map(m=>'<li><span>'+esc(DEVELOPMENT_MODULES.find(x=>x.id===m.id).title)+'</span><span>'+esc(count(m.count))+'</span></li>').join('')+'</ul></section>'+
 '<section class="card"><h2>Evidence draft for discussion</h2><p>Preview the shape of a KICD-facing report: participation, gaps, and limitations. It contains no named individuals or schools.</p>'+note('For small groups and rare categories, values are suppressed by the same Phase 4 aggregation rules.')+'<div class="actions">'+button('Export fictional evidence draft','export-evidence')+'</div><p class="small">Preparation time and classroom outcomes are not measured in this simulation.</p></section></div>'+
 presenter('Show the aggregate before/after figures as fictional examples only. Switch back to the teacher view and withdraw; return here to demonstrate how the shared-count changes. KICD would receive consented, reviewed summary evidence after an agreed pilot.');
}
function nextSteps(){
 return '<div class="grid"><section class="card"><h2>Proposed collaborative pilot</h2><p>Subject to KICD and institutional agreement: a small 4–6 week evaluation with 10–20 teachers across 2–3 subjects. No school or participant is yet enrolled.</p><div class="list-block"><strong>Before launch</strong><p>Confirm authorised source access, review privacy and consent, select the schools, validate the actual backend with synthetic accounts and agree how evidence is collected.</p></div><div class="list-block"><strong>Measure during the pilot</strong><p>Readiness checks, learning module participation, structured preparation-time logs, reported usefulness and recurring implementation barriers.</p></div></section><section class="card"><h2>Proposed discussion with KICD</h2><p>How can teachers be supported to understand, adopt and confidently implement Grade 10 designs?</p><div class="list-block"><strong>Technical guidance requested</strong><p>Advise on source-verification arrangements, teacher support needs and the evaluation method. Decide together how pilot feedback should be communicated.</p></div>'+note('Soma Teacher is not an alternative digital textbook, formal CPD qualification, or KICD-approved resource.')+'<div class="actions">'+button('Restart rehearsal','reset-ask',{secondary:true})+'</div></section></div>'+presenter('Close with one proposition: KICD designs the curriculum; Soma Teacher supports teachers in its implementation. Seek guidance, not an endorsement claim.');
}
function render({focus=false}={}){
 nav.innerHTML=steps.map((s,i)=>'<button type="button" class="nav-step" data-action="goto" data-value="'+i+'"'+(state.step===i?' aria-current="step"':'')+'><span class="num">'+(i+1)+'</span><span>'+esc(s.title)+'</span></button>').join('');
 screen.innerHTML=hero()+[readiness,coaching,learning,participation,coordinator,nextSteps][state.step]();
 footer.innerHTML='<div>'+button('Previous','previous',{secondary:true,disabled:state.step===0})+'</div><div>'+button(state.step===steps.length-1?'Restart demonstration':'Next: '+steps[state.step+1].title,state.step===steps.length-1?'reset-ask':'next')+'</div>';
 if(state.confirmReset){
   screen.insertAdjacentHTML('afterbegin','<section class="card" role="group" aria-label="Confirm restart"><h2>Reset this fictional rehearsal?</h2><p>This clears the session-only teacher state. No real records are affected.</p><div class="actions">'+button('Confirm restart','reset-confirm',{danger:true})+button('Cancel restart','reset-cancel',{secondary:true})+'</div></section>');
 }
 if(focus){document.getElementById('workspace').focus();window.scrollTo(0,0);}
}
function move(n){if(Number.isInteger(n)&&n>=0&&n<steps.length){state.step=n;render({focus:true});msg('Opened '+steps[n].title);}}
function loadCheckpoint(){
 let next=emptyDevelopmentState('synthetic-completed-rehearsal');
 let baseline=Object.fromEntries(DEVELOPMENT_MODULES.map((m,i)=>[m.id,i<3?m.baseline.correct:(m.baseline.correct+1)%3]));
 next=submitDiagnostic(next,'baseline',baseline);
 for(const m of DEVELOPMENT_MODULES)next=submitModuleAttempt(next,m.id,m.checks.map(q=>q.correct),true);
 const follow=Object.fromEntries(DEVELOPMENT_MODULES.map((m,i)=>[m.id,i<5?m.followUp.correct:(m.followUp.correct+1)%3]));
 next=submitDiagnostic(next,'followUp',follow);
 state.learning=next;state.baselineChoices={};state.followChoices={};state.moduleChoices={};state.practice=false;state.moduleFeedback='';state.stage='followUp';
}
document.addEventListener('click',event=>{
 const target=event.target.closest('button[data-action]');
 if(!target||target.disabled)return;
 const action=target.dataset.action,value=target.dataset.value;
 switch(action){
 case 'goto':move(Number(value));return;
 case 'previous':move(state.step-1);return;
 case 'next':move(state.step+1);return;
 case 'download-plan':download('soma-teacher-fictional-planning-draft.txt','DEMONSTRATION — FICTIONAL NOTES ONLY\n'+createReadinessPlan(activeSubject().name,activePath().name,state.readiness,activeSubject().gradeMatched));msg('Fictional draft downloaded.');return;
 case 'coach-answer':state.answerVisible=true;break;
 case 'lesson':state.planVisible=true;break;
 case 'learn-tab':if(['baseline','modules','followUp'].includes(value))state.stage=value;break;
 case 'checkpoint':loadCheckpoint();msg('Fictional completed checkpoint loaded.');break;
 case 'diagnostic':if(state.stage==='baseline'||state.stage==='followUp'){state.learning=submitDiagnostic(state.learning,state.stage,state.stage==='baseline'?state.baselineChoices:state.followChoices);msg('Practice diagnostic scored.');}break;
 case 'module-select':if(DEVELOPMENT_MODULES.some(m=>m.id===value)){state.moduleId=value;state.practice=false;state.moduleFeedback='';}break;
 case 'module-submit':{const m=DEVELOPMENT_MODULES.find(x=>x.id===state.moduleId);const choices=state.moduleChoices[m.id]||{};const answers=m.checks.map((_,i)=>choices[i]);const next=submitModuleAttempt(state.learning,m.id,answers,state.practice);if(next!==state.learning){state.learning=next;state.moduleFeedback=m.checks.map(q=>q.explanation).join(' ');msg('Module check recorded.');}break;}
 case 'join':if(state.member==='invited'&&state.consent){state.member='active';msg('Fictional pilot consent recorded.');}break;
 case 'share':if(state.member==='active'){const s=currentSnapshot();if(s){state.snapshot=s;state.shareCount++;msg('Fictional progress snapshot shared locally.');}}break;
 case 'confirm-withdraw':state.confirmWithdraw=true;break;
 case 'cancel-withdraw':state.confirmWithdraw=false;break;
 case 'withdraw':if(state.confirmWithdraw&&state.member!=='withdrawn'){state.member='withdrawn';state.consent=false;state.snapshot=null;state.confirmWithdraw=false;msg('Fictional snapshot cleared.');}break;
 case 'export-evidence':download('soma-teacher-fictional-evidence.txt',evidenceText());msg('Synthetic evidence draft downloaded.');return;
 case 'reset-ask':state.confirmReset=true;render({focus:true});return;
 case 'reset-confirm':state=fresh();render({focus:true});msg('Rehearsal reset.');return;
 case 'reset-cancel':state.confirmReset=false;break;
 default:return;
 }
 render();
});
document.getElementById('restart').addEventListener('click',()=>{state.confirmReset=true;render({focus:true});});
document.addEventListener('input',event=>{
 const el=event.target;
 if(['sourceReference','preparation','questions'].includes(el.id))state.readiness[el.id]=el.value;
});
document.addEventListener('change',event=>{
 const el=event.target;
 if(el.id==='pathway'){state.pathway=el.value;state.subject=SUBJECTS.find(s=>s.pathways.includes(state.pathway))?.id||SUBJECTS[0].id;state.readiness=emptyReadinessDraft();render();return;}
 if(el.id==='subject'){state.subject=el.value;state.readiness=emptyReadinessDraft();render();return;}
 if(el.dataset.readiness){state.readiness.completed=el.checked?[...new Set([...state.readiness.completed,el.dataset.readiness])]:state.readiness.completed.filter(x=>x!==el.dataset.readiness);const metricEl=screen.querySelectorAll('.metric strong')[1];if(metricEl)metricEl.textContent=state.readiness.completed.length+'/6';return;}
 if(el.name==='coach'){state.coach=el.value;state.answerVisible=false;render();return;}
 if(el.dataset.quiz){
   const scope=el.dataset.quiz,key=el.dataset.question,val=Number(el.value);
   if(scope==='baseline')state.baselineChoices[key]=val;
   else if(scope==='followUp')state.followChoices[key]=val;
   else if(scope==='module'){state.moduleChoices[state.moduleId]={...(state.moduleChoices[state.moduleId]||{}),[key]:val};}
   const btn=screen.querySelector('[data-action="'+(scope==='module'?'module-submit':'diagnostic')+'"]');
   if(btn)btn.disabled=scope==='module'?(!state.practice||Object.keys(state.moduleChoices[state.moduleId]||{}).length!==2):Object.keys(scope==='baseline'?state.baselineChoices:state.followChoices).length!==6;
   return;
 }
 if(el.id==='practice'){state.practice=el.checked;const btn=screen.querySelector('[data-action="module-submit"]');if(btn)btn.disabled=!state.practice||Object.keys(state.moduleChoices[state.moduleId]||{}).length!==2;return;}
 if(el.id==='consent'){state.consent=el.checked;const btn=screen.querySelector('[data-action="join"]');if(btn)btn.disabled=!state.consent;return;}
 if(el.dataset.challenge){state.learning=toggleChallenge(state.learning,el.dataset.challenge);render();}
});
render();
