const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "signal-news-preferences-v1";
const DEFAULTS = {topics:["Business & economy","Technology & AI","India news"],region:"India",impact:"Personal impact",keywords:""};
let preferences = loadPreferences();
let timer;

function loadPreferences(){try{return {...DEFAULTS,...JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}")}}catch{return {...DEFAULTS}}}
function savePreferences(){localStorage.setItem(STORAGE_KEY,JSON.stringify(preferences))}
function purposeSentence(p){
  const topics=p.topics.length?p.topics.join(", "):"general developments";
  const goals={
    "Personal impact":"to highlight developments that may affect everyday life, including money, health, safety, jobs and public services",
    "Career and industry":"to spot changes that could influence your career, sector and professional decisions",
    "Personal finance and investments":"to track developments that could affect your money, investments and financial decisions",
    "Business and economic decisions":"to understand shifts that may influence business conditions and economic decisions",
    "Public policy and society":"to follow decisions and events that may shape public life, policy and society",
    "Technology and future skills":"to identify technology shifts that may influence future skills and opportunities",
    "General awareness":"to stay informed about significant developments and their wider implications"
  };
  return `You selected ${topics} with a ${p.region} focus ${goals[p.impact]||goals["General awareness"]}.`;
}
function renderPreferences(){
  document.querySelectorAll("#topicGrid input").forEach(el=>el.checked=preferences.topics.includes(el.value));
  $("region").value=preferences.region;$("impact").value=preferences.impact;$("keywords").value=preferences.keywords||"";
  $("purpose").textContent=purposeSentence(preferences);
  $("activeFilters").innerHTML=[...preferences.topics,preferences.region,preferences.impact].map(x=>`<span class="chip">${escapeHtml(x)}</span>`).join("");
}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function topicQuery(topics){
 const map={
 "Business & economy":"business OR economy OR economic policy",
 "Technology & AI":"technology OR artificial intelligence OR semiconductor",
 "India news":"India",
 "World affairs":"international relations OR geopolitics",
 "Politics & policy":"government policy OR legislation OR election",
 "Markets & investing":"stock market OR investment OR interest rates",
 "Insurance & banking":"insurance OR banking OR RBI",
 "Science & health":"science OR public health OR medical research",
 "Climate & energy":"climate OR renewable energy OR energy",
 "Cybersecurity":"cybersecurity OR data breach OR cyber attack"
 };
 return topics.map(t=>`(${map[t]||t})`).join(" OR ");
}
function timeAgo(raw){
 if(!raw)return "Time not supplied";
 const s=String(raw);let d;
 if(/^\d{14}$/.test(s))d=new Date(`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}T${s.slice(8,10)}:${s.slice(10,12)}:${s.slice(12,14)}Z`);
 else d=new Date(s);
 if(isNaN(d))return "Time not supplied";
 const mins=Math.max(0,Math.floor((Date.now()-d.getTime())/60000));
 return mins<60?`${mins} min ago`:mins<1440?`${Math.floor(mins/60)} hr ago`:`${Math.floor(mins/1440)} days ago`;
}
function parseNewsDate(raw){
 const s=String(raw||"");
 if(/^\\d{14}$/.test(s)) return new Date(`${s.slice(0,4)}-${s.slice(4,6)}-${s.slice(6,8)}T${s.slice(8,10)}:${s.slice(10,12)}:${s.slice(12,14)}Z`);
 const d=new Date(s); return isNaN(d)?new Date():d;
}
function scoreStory(a){
 const text=`${a.title||""} ${a.description||""} ${a.domain||""}`.toLowerCase();
 // Estimate how directly a development could affect an individual's daily life.
 const directImpact=[
  ["cost of living",10],["inflation",9],["price",7],["fuel",8],["petrol",8],["electricity",8],
  ["tax",8],["interest rate",9],["loan",8],["mortgage",8],["bank",6],["insurance",8],
  ["health",9],["hospital",8],["medicine",8],["disease",8],["safety",10],["crime",8],
  ["weather",7],["flood",9],["earthquake",9],["transport",7],["railway",7],["flight",6],
  ["employment",9],["job",8],["layoff",9],["wage",8],["education",7],["school",6],
  ["consumer",7],["privacy",7],["data breach",8],["internet",5],["public service",8],
  ["government",5],["policy",5],["regulation",5],["war",8],["conflict",7],["energy",7]
 ];
 let impactPoints=0;
 for(const [term,weight] of directImpact){if(text.includes(term))impactPoints=Math.max(impactPoints,weight);}
 const topicHits=preferences.topics.filter(t=>{
   const words=t.toLowerCase().split(/\s+/).filter(w=>w.length>3);
   return words.some(w=>text.includes(w));
 }).length;
 const urgent=["breaking","emergency","warning","alert","crisis","recall","evacuation","outage","shutdown"].some(w=>text.includes(w))?9:0;
 const d=parseNewsDate(a.seendate);
 const hours=Math.max(0,(Date.now()-d.getTime())/3600000);
 const recency=Math.max(0,12-Math.min(12,Math.floor(hours/2)));
 // Ranking is an estimate, not a claim that a story will affect every reader.
 return Math.min(99,Math.round(35+impactPoints*4+Math.min(10,topicHits*3)+urgent+recency));
}
function storyReason(a){
 const text=`${a.title||""} ${a.description||""}`.toLowerCase();
 const categories=[
  ["money and household costs",["price","inflation","fuel","petrol","electricity","tax","loan","interest rate"]],
  ["health and wellbeing",["health","hospital","medicine","disease","vaccine"]],
  ["personal safety",["safety","crime","warning","emergency","flood","earthquake","recall"]],
  ["jobs and livelihoods",["employment","job","layoff","wage","workforce"]],
  ["travel and daily services",["transport","railway","flight","road","public service","outage"]],
  ["consumer rights and privacy",["consumer","privacy","data breach","customer"]],
  ["public policy",["government","policy","regulation","law"]]
 ];
 const found=categories.filter(([label,terms])=>terms.some(term=>text.includes(term))).map(([label])=>label).slice(0,2);
 if(found.length)return `Potential personal relevance: ${found.join(" and ")}. The actual effect depends on your circumstances; check the original report for details.`;
 return "Shown because it matches your selected news interests. A direct effect on individuals is not yet clear from the available headline and description.";
}
function priority(score){return score>=75?["High priority",""]:score>=58?["Worth monitoring","medium"]:["For awareness","low"]}
async function loadNews(){
 clearInterval(timer);$("status").textContent="Fetching the latest available reporting…";$("feed").innerHTML="";
 $("refresh").disabled=true;
 try{
  const params=new URLSearchParams({topics:preferences.topics.join(","),region:preferences.region,keywords:preferences.keywords||""});
  const response=await fetch(`/api/news?${params.toString()}`);
  const data=await response.json();
  if(!response.ok)throw new Error(data.error||"News service could not complete the request.");
  const articles=(data.articles||[]).map(a=>({...a,score:scoreStory(a)})).sort((a,b)=>b.score-a.score);
  $("resultCount").textContent=`${articles.length} ${articles.length===1?"story":"stories"}`;
  $("updated").textContent=`Updated ${new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}`;
  $("status").textContent=articles.length?"":"No matching stories were returned. Try broadening your topics or region.";
  $("feed").innerHTML=articles.map(a=>{
   const [tag,cls]=priority(a.score);
   const href=safeUrl(a.url);
   return `<article class="story"><div><div class="story-meta"><span>${escapeHtml(a.domain||"News source")}</span><span>•</span><span>${escapeHtml(timeAgo(a.seendate))}</span>${a.sourcecountry?`<span>• ${escapeHtml(a.sourcecountry)}</span>`:""}</div><h3><a href="${href}" target="_blank" rel="noopener noreferrer">${escapeHtml(a.title||"Untitled report")}</a></h3><p class="story-summary">${a.description?escapeHtml(a.description):"A detailed publisher description was not available for this report. Open the original article for the full story."}</p><div class="summary-label">${a.description?"PUBLISHER-PROVIDED DESCRIPTION":"FULL ARTICLE REQUIRED"}</div><p class="story-purpose">${escapeHtml(storyReason(a))}</p><p><a class="source-link" href="${href}" target="_blank" rel="noopener noreferrer">Read original report ↗</a></p></div><div class="priority"><div class="score">${a.score}</div><div class="score-label">IMPACT FIT</div><span class="priority-tag ${cls}">${tag}</span></div></article>`;
  }).join("");
  timer=setInterval(loadNews,5*60*1000);
 }catch(err){$("status").textContent=`Unable to load news: ${err.message} Check your connection and try again.`;$("resultCount").textContent="—";}
 finally{$("refresh").disabled=false;}
}
function safeUrl(value){try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)?escapeHtml(u.href):"#"}catch{return "#"}}
function openModal(){$("prefsModal").classList.remove("hidden")}
function closeModal(){$("prefsModal").classList.add("hidden")}
$("openPrefs").addEventListener("click",openModal);$("closePrefs").addEventListener("click",closeModal);$("cancelPrefs").addEventListener("click",closeModal);
$("refresh").addEventListener("click",loadNews);
$("prefsForm").addEventListener("submit",e=>{
 e.preventDefault();const topics=[...document.querySelectorAll("#topicGrid input:checked")].map(x=>x.value);
 if(!topics.length){$("formError").textContent="Please select at least one topic.";return}
 $("formError").textContent="";
 preferences={topics,region:$("region").value,impact:$("impact").value,keywords:$("keywords").value.trim()};
 savePreferences();renderPreferences();closeModal();loadNews();
});
renderPreferences();openModal();loadNews();
