/** Berkios AI floating assistant for BERKIOS GRAPHIC Studio. */
const API_BASE=(new URLSearchParams(location.search).get("berkiosAI")||"https://api.berkios.online").replace(/\/+$/,"");
const style=document.createElement("style");
style.textContent=`
#berkios-ai-studio-launch{flex:none;display:inline-flex;align-items:center;gap:5px;margin:0;padding:2px 9px;height:20px;border:1px solid transparent;border-radius:6px;background:transparent;color:inherit;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}#berkios-ai-studio-launch:hover,#berkios-ai-studio-launch[aria-expanded=true]{background:var(--blue-soft,#eaf1ff);color:var(--blue,#2563eb)}#berkios-ai-studio-launch:focus-visible{outline:2px solid var(--blue,#2563eb);outline-offset:1px}
#berkios-ai-studio{position:fixed;right:12px;bottom:36px;z-index:2147483000;width:min(470px,calc(100vw - 24px));max-height:calc(100vh - 96px);overflow:auto;background:#111827;color:#f9fafb;border:1px solid #6d5ca8;border-radius:14px;box-shadow:0 16px 55px #0005;padding:16px;font:14px/1.45 system-ui}
@media print{#berkios-ai-studio-launch,#berkios-ai-studio{display:none!important}}#berkios-ai-studio[hidden]{display:none}#berkios-ai-studio textarea{box-sizing:border-box;width:100%;resize:vertical;min-height:82px;margin:8px 0;padding:10px;border-radius:8px;border:1px solid #4b5563;background:#030712;color:#fff;font:inherit}
#berkios-ai-studio button{cursor:pointer;border:1px solid #6b7280;border-radius:7px;padding:8px 10px;background:#29243b;color:#fff}#berkios-ai-studio .bkai-row{display:flex;justify-content:space-between;align-items:center;gap:8px}
#berkios-ai-studio output{display:block;white-space:pre-wrap;overflow-wrap:anywhere;max-height:32vh;overflow:auto;margin-top:10px;padding:10px;background:#030712;border-radius:8px}`;
document.head.append(style);
const launch=document.createElement("button");launch.id="berkios-ai-studio-launch";launch.type="button";launch.className="studio-footer-btn";launch.textContent="✦ Berkios AI";launch.title="Ouvrir l'assistant Berkios AI";launch.setAttribute("aria-expanded","false");
const panel=document.createElement("section");panel.id="berkios-ai-studio";panel.hidden=true;
panel.innerHTML=`<div class="bkai-row"><strong>✦ Berkios AI — Studio</strong><button type="button" data-close aria-label="Fermer">×</button></div>
<p>Posez une question sur le compilateur, les composants, le projet ou les fichiers .bk/.bks.</p>
<label for="bkai-studio-question">Votre demande</label><textarea id="bkai-studio-question" placeholder="Ex. : aide-moi à créer un formulaire avec les composants disponibles."></textarea>
<div class="bkai-row"><label><input id="bkai-studio-context" type="checkbox" checked> Inclure du texte détectable dans l'éditeur</label><button type="button" data-send>Envoyer</button></div>
<p data-status role="status"></p><output data-answer aria-live="polite"></output>`;
document.body.append(panel);
/* Le bouton vit dans le pied du Studio, à droite, avant le mode et la version. */
function placeLauncher():boolean{
 const footer=document.getElementById("studio-footer");
 if(!footer)return false;
 const anchor=document.getElementById("footer-mode");
 if(launch.parentElement===footer)return true;
 if(anchor&&anchor.parentElement===footer)anchor.before(launch);else footer.append(launch);
 return true;
}
if(!placeLauncher()){
 const watcher=new MutationObserver(()=>{if(placeLauncher())watcher.disconnect();});
 watcher.observe(document.body,{childList:true,subtree:true});
 window.setTimeout(()=>watcher.disconnect(),15000);
}
launch.addEventListener("click",()=>{panel.hidden=!panel.hidden;launch.setAttribute("aria-expanded",String(!panel.hidden));});
panel.querySelector<HTMLButtonElement>("[data-close]")!.addEventListener("click",()=>{panel.hidden=true;launch.setAttribute("aria-expanded","false");});
function gatherEditorText():string{
 const fields=[...document.querySelectorAll("textarea,input[type=text],[contenteditable=true]")] as HTMLElement[];
 return fields.map(el=>{const value=el instanceof HTMLTextAreaElement||el instanceof HTMLInputElement?el.value:el.innerText;return(value||"").trim();})
 .filter(x=>x.length>0&&x.length<18000).slice(0,8).join("\n\n--- champ suivant ---\n\n").slice(0,24000);
}
panel.querySelector<HTMLButtonElement>("[data-send]")!.addEventListener("click",async()=>{
 const question=(panel.querySelector<HTMLTextAreaElement>("#bkai-studio-question")!.value||"").trim();
 const status=panel.querySelector<HTMLElement>("[data-status]")!;const answer=panel.querySelector<HTMLOutputElement>("[data-answer]")!;
 if(!question){status.textContent="Écrivez une demande.";return;}
 const source=panel.querySelector<HTMLInputElement>("#bkai-studio-context")!.checked?gatherEditorText():"";
 status.textContent="Berkios AI réfléchit…";answer.textContent="";
 const request=["Tu es Berkios AI, assistant spécialisé dans BERKIOS GRAPHIC Studio, son catalogue de composants et le compilateur BERKIOS.",
 "Aide avec les fichiers .bk/.bks, les composants et les diagnostics. N'invente pas de composants ou de syntaxe.",
 "Si le contexte ne contient pas le catalogue ou la source exacte, indique cette limite. N'affirme pas qu'un code a été compilé sans l'avoir vérifié.",
 source?`Texte de l'éditeur détecté (extrait; peut contenir des champs UI sans rapport):\n${source}`:"Aucun texte d'éditeur transmis.",`Demande du développeur:\n${question}`].join("\n\n");
 try{
  const response=await fetch(`${API_BASE}/v1/agent/run`,{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({request,active_file:source?{name:"studio-context.txt",content:source}:null,max_iterations:2})});
  const raw=await response.text();let data:any;try{data=JSON.parse(raw)}catch{data={detail:raw}}
  if(!response.ok)throw new Error(data.detail||data.error||`HTTP ${response.status}`);
  const result=data.result??data.output??data.response??data.message??data;
  answer.textContent=typeof result==="string"?result:JSON.stringify(result,null,2);
  status.textContent="Réponse reçue. Vérifiez les propositions avant de modifier votre projet.";
 }catch(err){status.textContent=`Connexion à Berkios AI impossible : ${String((err as Error)?.message||err)}. Vérifiez l'API et CORS.`;}
});
