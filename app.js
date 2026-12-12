'use strict';

const INITIAL_WORDS = [
  ['achieve','성취하다, 달성하다','기초','/əˈtʃiːv/'],
  ['allow','허락하다','기초','/əˈlaʊ/'],
  ['appear','나타나다, ~처럼 보이다','기초','/əˈpɪr/'],
  ['believe','믿다','기초','/bɪˈliːv/'],
  ['borrow','빌리다','기초','/ˈbɑːroʊ/'],
  ['choose','선택하다','기초','/tʃuːz/'],
  ['continue','계속하다','기초','/kənˈtɪnjuː/'],
  ['decide','결정하다','기초','/dɪˈsaɪd/'],
  ['develop','발전시키다, 개발하다','기초','/dɪˈveləp/'],
  ['discover','발견하다','기초','/dɪˈskʌvər/'],
  ['enough','충분한, 충분히','기초','/ɪˈnʌf/'],
  ['expect','기대하다, 예상하다','기초','/ɪkˈspekt/'],
  ['follow','따라가다, 따르다','기초','/ˈfɑːloʊ/'],
  ['happen','일어나다, 발생하다','기초','/ˈhæpən/'],
  ['improve','향상시키다, 개선하다','기초','/ɪmˈpruːv/'],
  ['instead','대신에','기초','/ɪnˈsted/'],
  ['invite','초대하다','기초','/ɪnˈvaɪt/'],
  ['protect','보호하다','기초','/prəˈtekt/'],
  ['receive','받다','기초','/rɪˈsiːv/'],
  ['suggest','제안하다, 암시하다','기초','/səˈdʒest/']
].map((w,i)=>({id:i+1,en:w[0],ko:w[1],level:w[2],pron:w[3],learnedAt:null,lastAttemptDate:null,nextReview:null,wrongCount:0,reviewCount:0,lastResult:null}));

const STORAGE_KEY = 'vocaNightData_v1';
const todayKey = () => new Date().toLocaleDateString('en-CA');
const addDays = (date, days) => { const d = new Date(date); d.setDate(d.getDate()+days); return d.toISOString().slice(0,10); };
const defaultState = () => ({words:INITIAL_WORDS.map(w=>({...w})),goal:20,stats:{date:todayKey(),newCount:0,reviewCount:0,quizCorrect:0,quizTotal:0},wrongIds:[],quizWrongIds:[]});
let state = loadState();
let currentView = 'home';
let learnQueue = [];
let learnIndex = 0;
let reviewQueue = [];
let reviewIndex = 0;
let quizQuestions = [];
let quizSourceWords = state.words;
let quizIndex = 0;
let quizCorrect = 0;
let quizAnswered = false;
let toastTimer;
let installPrompt = null;
let activeSpeakButton = null;

function loadState(){
  try{
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if(!saved || !Array.isArray(saved.words)) return defaultState();
    const base = defaultState();
    const savedById = new Map(saved.words.map(w=>[w.id,w]));
    base.words = base.words.map(w=>({...w,...(savedById.get(w.id)||{})}));
    base.goal = Number.isInteger(saved.goal) && saved.goal>0 ? Math.min(saved.goal,200) : 20;
    base.stats = saved.stats || base.stats;
    if(base.stats.date !== todayKey()) base.stats = {date:todayKey(),newCount:0,reviewCount:0,quizCorrect:0,quizTotal:0};
    base.wrongIds = Array.isArray(saved.wrongIds)?saved.wrongIds:[];
    base.quizWrongIds = Array.isArray(saved.quizWrongIds)?saved.quizWrongIds:[];
    return base;
  }catch(e){return defaultState();}
}
function saveState(){localStorage.setItem(STORAGE_KEY,JSON.stringify(state));}
function byId(id){return state.words.find(w=>w.id===id);}
function shuffle(arr){const a=[...arr];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function dueWords(){const today=todayKey();return state.words.filter(w=>w.learnedAt && w.nextReview && w.nextReview<=today);}
function newlyLearnedToday(){return state.words.filter(w=>w.learnedAt===todayKey()).length;}
function showToast(message){const el=document.getElementById('toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2200);}

// Play English pronunciation with the device/browser's built-in speech synthesis.
function speakWord(word, button){
  const text=String(word||'').trim();
  if(!text)return;
  if(!('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)){
    showToast('이 브라우저에서는 발음 재생을 지원하지 않아요. Chrome 또는 Safari에서 시도해 주세요.');
    return;
  }
  window.speechSynthesis.cancel();
  if(activeSpeakButton){activeSpeakButton.classList.remove('speaking');activeSpeakButton.setAttribute('aria-label','영어 발음 듣기');}
  const utterance=new SpeechSynthesisUtterance(text);
  const voices=window.speechSynthesis.getVoices();
  const englishVoice=voices.find(v=>/^en-US/i.test(v.lang))||voices.find(v=>/^en-GB/i.test(v.lang))||voices.find(v=>/^en/i.test(v.lang));
  utterance.lang=englishVoice?.lang||'en-US';
  if(englishVoice)utterance.voice=englishVoice;
  utterance.rate=0.88;
  utterance.pitch=1;
  if(button){
    activeSpeakButton=button;
    button.classList.add('speaking');
    button.setAttribute('aria-label',`${text} 발음 재생 중`);
  }
  utterance.onend=()=>{if(button){button.classList.remove('speaking');button.setAttribute('aria-label','영어 발음 듣기');}if(activeSpeakButton===button)activeSpeakButton=null;};
  utterance.onerror=()=>{if(button){button.classList.remove('speaking');button.setAttribute('aria-label','영어 발음 듣기');}if(activeSpeakButton===button)activeSpeakButton=null;showToast('발음을 재생하지 못했어요. 기기의 영어 음성 설정을 확인해 주세요.');};
  window.speechSynthesis.speak(utterance);
}
function renderHome(){
  const count=newlyLearnedToday();
  document.getElementById('todayCount').textContent=count;
  document.getElementById('todayGoal').textContent=`/ ${state.goal}개`;
  document.getElementById('goalLabel').textContent=`목표 ${state.goal}개`;
  document.getElementById('goalProgress').style.width=`${Math.min(100,count/state.goal*100)}%`;
  document.getElementById('goalMessage').textContent=count>=state.goal?'오늘 목표를 달성했어요. 복습으로 기억을 굳혀 보세요!':`목표까지 ${Math.max(0,state.goal-count)}개 남았어요.`;
  document.getElementById('totalWords').textContent=state.words.length;
  document.getElementById('dueCount').textContent=dueWords().length;
  document.getElementById('routineNew').textContent=`${count}개`;
  document.getElementById('routineReview').textContent=`${state.stats.reviewCount||0}개`;
  document.getElementById('routineQuiz').textContent=`${state.stats.quizCorrect||0}개`;
}
function navigate(view){
  const target=document.getElementById(`${view}View`);if(!target)return;
  currentView=view;
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  target.classList.add('active');
  document.querySelectorAll('.nav-item').forEach(b=>b.classList.toggle('active',b.dataset.go===view));
  if(view==='home')renderHome();
  if(view==='learn')startLearn();
  if(view==='review')startReview();
  if(view==='wrong')renderWrong();
  if(view==='words')renderWords();
  if(view==='settings')loadSettings();
  window.scrollTo({top:0,behavior:'smooth'});
}
function startLearn(){
  const remaining=Math.max(0,state.goal-newlyLearnedToday());
  learnQueue=shuffle(state.words.filter(w=>!w.learnedAt && w.lastAttemptDate!==todayKey())).slice(0,remaining);
  const goalDone=newlyLearnedToday()>=state.goal;
  document.querySelector('#learnEmpty h2').textContent=goalDone?'오늘 목표를 달성했어요!':'오늘은 여기까지!';
  document.querySelector('#learnEmpty p').textContent=goalDone?'새 단어를 모두 학습했어요. 복습이나 퀴즈로 기억을 확인해 보세요.':'어려웠던 단어는 오답 노트에 저장했어요. 내일 다시 도전해도 좋아요.';
  learnIndex=0;
  document.getElementById('learnEmpty').classList.toggle('hidden',learnQueue.length>0);
  document.getElementById('learnPanel').classList.toggle('hidden',learnQueue.length===0);
  if(learnQueue.length)renderLearnCard();
}
function renderLearnCard(){
  const w=learnQueue[learnIndex];if(!w)return;
  document.getElementById('learnProgress').textContent=`${learnIndex+1} / ${learnQueue.length}`;
  document.getElementById('learnWord').textContent=w.en;
  document.getElementById('learnPronunciation').textContent=w.pron||'';
  document.getElementById('learnMeaning').textContent=w.ko;
  document.getElementById('learnMeaning').classList.add('hidden');
  document.getElementById('revealBtn').classList.remove('hidden');
  document.getElementById('learnControls').classList.add('hidden');
}
function recordWrong(id){if(!state.wrongIds.includes(id))state.wrongIds.push(id);const w=byId(id);if(w)w.wrongCount=(w.wrongCount||0)+1;}
function finishLearn(known){
  const w=learnQueue[learnIndex];if(!w)return;
  if(known){w.learnedAt=todayKey();w.nextReview=addDays(new Date(),1);w.lastResult='known';showToast(`${w.en} — 학습 완료!`);}
  else{recordWrong(w.id);w.lastAttemptDate=todayKey();showToast(`${w.en}을(를) 오답 노트에 저장했어요.`);}
  saveState();learnIndex++;
  if(learnIndex>=learnQueue.length){startLearn();renderHome();if(!learnQueue.length)showToast('오늘 준비된 새 단어를 모두 확인했어요!');}
  else renderLearnCard();
}
function startReview(){
  reviewQueue=dueWords();reviewIndex=0;
  const empty=reviewQueue.length===0;
  document.getElementById('reviewEmpty').classList.toggle('hidden',!empty);
  document.getElementById('reviewCardArea').classList.toggle('hidden',empty);
  if(!empty)renderReviewCard();
}
function renderReviewCard(){
  const w=reviewQueue[reviewIndex];if(!w)return;
  document.getElementById('reviewProgress').textContent=`${reviewIndex+1} / ${reviewQueue.length}`;
  document.getElementById('reviewWord').textContent=w.en;
  document.getElementById('reviewPronunciation').textContent=w.pron||'';
  document.getElementById('reviewMeaning').textContent=w.ko;
  document.getElementById('reviewMeaning').classList.add('hidden');
  document.getElementById('reviewRevealBtn').classList.remove('hidden');
  document.getElementById('reviewControls').classList.add('hidden');
}
function finishReview(remembered){
  const w=reviewQueue[reviewIndex];if(!w)return;
  w.reviewCount=(w.reviewCount||0)+1;state.stats.reviewCount=(state.stats.reviewCount||0)+1;
  if(remembered){w.nextReview=addDays(new Date(),w.reviewCount===1?3:7);w.lastResult='known';showToast('좋아요! 다음 복습 일정을 설정했어요.');}
  else{recordWrong(w.id);w.nextReview=addDays(new Date(),1);w.lastResult='again';showToast('이 단어는 내일 다시 복습할 수 있도록 남겨 뒀어요.');}
  saveState();reviewIndex++;
  if(reviewIndex>=reviewQueue.length)startReview();else renderReviewCard();
  renderHome();
}
function buildQuiz(sourceWords=state.words){
  const pool=sourceWords.filter(Boolean);
  if(!pool.length || state.words.length<4){showToast('퀴즈를 만들 단어가 더 필요해요.');return;}
  quizSourceWords=pool;
  const source=shuffle(pool).slice(0,Math.min(10,pool.length));
  quizQuestions=source.map(w=>({word:w,choices:shuffle([w,...shuffle(state.words.filter(x=>x.id!==w.id)).slice(0,3)])}));
  quizIndex=0;quizCorrect=0;quizAnswered=false;
  document.getElementById('quizPanel').classList.remove('hidden');
  document.getElementById('quizDone').classList.add('hidden');
  renderQuizQuestion();
}
function renderQuizQuestion(){
  const q=quizQuestions[quizIndex];if(!q)return;
  quizAnswered=false;
  document.getElementById('quizProgress').textContent=`${quizIndex+1} / ${quizQuestions.length} 문제`;
  document.getElementById('quizScore').textContent=`정답 ${quizCorrect}개`;
  document.getElementById('quizWord').textContent=q.word.en;
  const list=document.getElementById('quizChoices');list.innerHTML='';
  q.choices.forEach(choice=>{
    const b=document.createElement('button');b.type='button';b.className='choice-btn';b.textContent=choice.ko;b.addEventListener('click',()=>answerQuiz(choice.id,b));list.appendChild(b);
  });
  const feedback=document.getElementById('quizFeedback');feedback.textContent='가장 알맞은 뜻을 골라 보세요.';feedback.className='quiz-feedback';
  document.getElementById('nextQuizBtn').classList.add('hidden');
}
function answerQuiz(chosenId,button){
  if(quizAnswered)return;quizAnswered=true;
  const q=quizQuestions[quizIndex];const correct=chosenId===q.word.id;
  state.stats.quizTotal=(state.stats.quizTotal||0)+1;
  document.querySelectorAll('.choice-btn').forEach(btn=>{btn.disabled=true;const option=q.choices.find(w=>w.ko===btn.textContent);if(option&&option.id===q.word.id)btn.classList.add('correct');});
  const feedback=document.getElementById('quizFeedback');
  if(correct){quizCorrect++;state.stats.quizCorrect=(state.stats.quizCorrect||0)+1;feedback.textContent='정답이에요! 잘 기억했네요.';feedback.classList.add('good');}
  else{button.classList.add('incorrect');recordWrong(q.word.id);feedback.textContent=`아쉬워요. 정답은 “${q.word.ko}”예요. 오답 노트에 저장했어요.`;feedback.classList.add('bad');}
  saveState();document.getElementById('quizScore').textContent=`정답 ${quizCorrect}개`;document.getElementById('nextQuizBtn').classList.remove('hidden');
}
function nextQuiz(){quizIndex++;if(quizIndex>=quizQuestions.length){document.getElementById('quizPanel').classList.add('hidden');document.getElementById('quizDone').classList.remove('hidden');document.getElementById('finalScore').textContent=`${quizCorrect} / ${quizQuestions.length}`;document.getElementById('finalMessage').textContent=quizCorrect===quizQuestions.length?'완벽해요! 모든 문제를 맞혔어요.':`틀린 단어 ${quizQuestions.length-quizCorrect}개를 오답 노트에서 다시 확인해 보세요.`;renderHome();}else renderQuizQuestion();}
function createSpeakButton(word){
  const button=document.createElement('button');
  button.type='button';
  button.className='speak-btn list-speak-btn';
  button.textContent='🔊';
  button.setAttribute('aria-label',`${word} 영어 발음 듣기`);
  button.dataset.speakWord=word;
  return button;
}

function renderWrong(){
  const ids=[...new Set([...state.wrongIds,...state.quizWrongIds])];
  const words=ids.map(byId).filter(Boolean).sort((a,b)=>(b.wrongCount||0)-(a.wrongCount||0));
  document.getElementById('wrongCount').textContent=`${words.length}개의 단어`;
  document.getElementById('wrongEmpty').classList.toggle('hidden',words.length>0);
  const list=document.getElementById('wrongList');list.innerHTML='';
  words.forEach(w=>{const row=document.createElement('div');row.className='word-row';const main=document.createElement('div');main.className='word-row-main';const en=document.createElement('strong');en.textContent=w.en;const ko=document.createElement('small');ko.textContent=w.ko;main.append(en,ko);const tag=document.createElement('span');tag.className='word-tag';tag.textContent=`오답 ${w.wrongCount||1}회`;const speak=createSpeakButton(w.en);row.append(main,tag,speak);list.append(row);});
}
function renderWords(){
  const q=(document.getElementById('wordSearch').value||'').trim().toLowerCase();
  const level=document.getElementById('levelFilter').value;
  const words=state.words.filter(w=>(level==='all'||w.level===level)&&(!q||w.en.toLowerCase().includes(q)||w.ko.includes(q)));
  const list=document.getElementById('wordList');list.innerHTML='';
  words.forEach(w=>{const row=document.createElement('div');row.className='word-row';const main=document.createElement('div');main.className='word-row-main';const en=document.createElement('strong');en.textContent=w.en;const ko=document.createElement('small');ko.textContent=w.ko;main.append(en,ko);const tag=document.createElement('span');tag.className='word-tag';tag.textContent=w.learnedAt?'학습 완료':'미학습';const speak=createSpeakButton(w.en);row.append(main,tag,speak);list.append(row);});
  if(!words.length){const empty=document.createElement('div');empty.className='empty-state';empty.textContent='검색 결과가 없어요.';list.append(empty);}
}
function loadSettings(){document.getElementById('goalInput').value=state.goal;document.getElementById('settingsMessage').textContent='';}
function saveSettings(){const value=Number(document.getElementById('goalInput').value);if(!Number.isInteger(value)||value<1||value>200){showToast('목표는 1개부터 200개 사이의 정수로 입력해 주세요.');return;}state.goal=value;saveState();renderHome();document.getElementById('settingsMessage').textContent='하루 신규 단어 목표를 저장했어요.';showToast(`하루 목표를 ${value}개로 설정했어요.`);}

// Navigation and controls
document.addEventListener('click',e=>{
  const speakButton=e.target.closest('[data-speak-target], [data-speak-word]');
  if(speakButton){
    const target=speakButton.dataset.speakTarget;
    const word=speakButton.dataset.speakWord||(target?document.getElementById(target)?.textContent:'');
    speakWord(word,speakButton);
  }
  const nav=e.target.closest('[data-go]');if(nav)navigate(nav.dataset.go);
});
document.getElementById('settingsBtn').addEventListener('click',()=>navigate('settings'));
document.getElementById('revealBtn').addEventListener('click',()=>{document.getElementById('learnMeaning').classList.remove('hidden');document.getElementById('learnControls').classList.remove('hidden');document.getElementById('revealBtn').classList.add('hidden');});
document.getElementById('againBtn').addEventListener('click',()=>finishLearn(false));
document.getElementById('knowBtn').addEventListener('click',()=>finishLearn(true));
document.getElementById('quizView').addEventListener('transitionend',()=>{});
document.getElementById('nextQuizBtn').addEventListener('click',nextQuiz);
document.getElementById('retryQuizBtn').addEventListener('click',()=>buildQuiz(quizSourceWords));
document.getElementById('reviewRevealBtn').addEventListener('click',()=>{document.getElementById('reviewMeaning').classList.remove('hidden');document.getElementById('reviewControls').classList.remove('hidden');document.getElementById('reviewRevealBtn').classList.add('hidden');});
document.getElementById('reviewAgainBtn').addEventListener('click',()=>finishReview(false));
document.getElementById('reviewKnowBtn').addEventListener('click',()=>finishReview(true));
document.getElementById('wordSearch').addEventListener('input',renderWords);
document.getElementById('levelFilter').addEventListener('change',renderWords);
document.getElementById('saveSettingsBtn').addEventListener('click',saveSettings);
document.querySelectorAll('[data-goal]').forEach(b=>b.addEventListener('click',()=>document.getElementById('goalInput').value=b.dataset.goal));
document.getElementById('wrongQuizBtn').addEventListener('click',()=>{const ids=[...new Set([...state.wrongIds,...state.quizWrongIds])];const words=ids.map(byId).filter(Boolean);if(!words.length){showToast('오답 단어가 아직 없어요.');return;}navigate('quiz');buildQuiz(words);});
document.getElementById('clearWrongBtn').addEventListener('click',()=>{if(!confirm('오답 노트 기록을 모두 지울까요? 학습 완료 기록은 유지됩니다.'))return;state.wrongIds=[];state.quizWrongIds=[];state.words.forEach(w=>w.wrongCount=0);saveState();renderWrong();showToast('오답 기록을 초기화했어요.');});
document.getElementById('resetDataBtn').addEventListener('click',()=>{if(!confirm('이 기기에 저장된 학습 기록과 목표를 모두 초기화할까요?'))return;state=defaultState();saveState();renderHome();loadSettings();showToast('학습 기록을 초기화했어요.');navigate('home');});
document.getElementById('installBtn').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;document.getElementById('installBtn').classList.add('hidden');});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;document.getElementById('installBtn').classList.remove('hidden');});
window.addEventListener('appinstalled',()=>{document.getElementById('installBtn').classList.add('hidden');showToast('Voca Night 설치가 완료됐어요!');});

// Start
renderHome();
if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});
