import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { mkdir, access, stat, readdir, rm } from "node:fs/promises";

export const PYTHON_CATALOG = [
  { id:"numpy", name:"NumPy", importName:"numpy", package:"numpy", category:"Calcul scientifique", description:"Calcul numérique, tableaux multidimensionnels et algèbre linéaire.", platforms:["windows","linux","macos"] },
  { id:"pandas", name:"Pandas", importName:"pandas", package:"pandas", category:"Analyse de données", description:"Manipulation et analyse de données tabulaires.", platforms:["windows","linux","macos"] },
  { id:"matplotlib", name:"Matplotlib", importName:"matplotlib", package:"matplotlib", category:"Visualisation", description:"Graphiques et visualisations scientifiques.", platforms:["windows","linux","macos"] },
  { id:"pillow", name:"Pillow", importName:"PIL", package:"Pillow", category:"Images", description:"Ouverture, transformation et exportation d'images.", platforms:["windows","linux","macos"] },
  { id:"reportlab", name:"ReportLab", importName:"reportlab", package:"reportlab", category:"Documents", description:"Génération de documents PDF.", platforms:["windows","linux","macos"] },
  { id:"scipy", name:"SciPy", importName:"scipy", package:"scipy", category:"Calcul scientifique", description:"Algorithmes scientifiques, optimisation et statistiques.", platforms:["windows","linux","macos"] },
  { id:"tensorflow", name:"TensorFlow", importName:"tensorflow", package:"tensorflow", category:"Intelligence artificielle", description:"Machine learning et réseaux neuronaux.", platforms:["windows","linux","macos"] },
  { id:"torch", name:"PyTorch", importName:"torch", package:"torch", category:"Intelligence artificielle", description:"Apprentissage automatique et calcul tensoriel.", platforms:["windows","linux","macos"] },
  { id:"scikit-learn", name:"scikit-learn", importName:"sklearn", package:"scikit-learn", category:"Intelligence artificielle", description:"Machine learning classique et modèles prédictifs.", platforms:["windows","linux","macos"] },
  { id:"opencv-python", name:"OpenCV", importName:"cv2", package:"opencv-python", category:"Images", description:"Vision par ordinateur et traitement vidéo.", platforms:["windows","linux","macos"] },
  { id:"requests", name:"Requests", importName:"requests", package:"requests", category:"Web et API", description:"Appels HTTP et intégration d'API.", platforms:["windows","linux","macos"] },
  { id:"fastapi", name:"FastAPI", importName:"fastapi", package:"fastapi", category:"Web et API", description:"Création d'API Python performantes.", platforms:["windows","linux","macos","server"] },
  { id:"openpyxl", name:"openpyxl", importName:"openpyxl", package:"openpyxl", category:"Documents", description:"Lecture et écriture de classeurs Excel.", platforms:["windows","linux","macos"] },
  { id:"python-docx", name:"python-docx", importName:"docx", package:"python-docx", category:"Documents", description:"Création et modification de documents Word.", platforms:["windows","linux","macos"] },
  { id:"sqlalchemy", name:"SQLAlchemy", importName:"sqlalchemy", package:"SQLAlchemy", category:"Bases de données", description:"ORM et accès aux bases de données.", platforms:["windows","linux","macos","server"] },
];

const home = () => path.resolve(process.env.BERKIOS_PYTHON_HOME || path.join(os.homedir(), ".berkios", "python"));
const envDir = () => path.join(home(), "env");
const envPython = () => path.join(envDir(), process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const PROBE = `import sys,json,importlib.util,platform\nmods=json.loads(sys.argv[1]); installed={}\nfor key,mod in mods.items():\n try: installed[key]=importlib.util.find_spec(mod) is not None\n except (ImportError,ValueError): installed[key]=False\nprint(json.dumps({"executable":sys.executable,"version":platform.python_version(),"implementation":platform.python_implementation(),"platform":sys.platform,"architecture":platform.machine(),"installed":installed}))`;

// Sous Windows, Python lit et écrit ses flux en cp1252 par défaut, alors que Node envoie et attend de l'UTF-8 :
// « ⭐ » devenait « \udc90 » (« surrogates not allowed »). Le mode UTF-8 est donc imposé à chaque processus Python.
const pythonEnv = () => ({ ...process.env, PYTHONUTF8: "1", PYTHONIOENCODING: "utf-8" });

function run(command, args, { input, timeoutMs=30000, cwd }={}) {
  return new Promise((resolve,reject)=>{
    let stdout="",stderr="",settled=false;
    const child=spawn(command,args,{windowsHide:true,stdio:["pipe","pipe","pipe"],env:pythonEnv(),...(cwd?{cwd}:{})});
    const timer=setTimeout(()=>{child.kill();finish(Object.assign(new Error("Délai d'exécution Python dépassé."),{code:"python_timeout"}));},timeoutMs);
    const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);error?reject(error):resolve(result);};
    child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8"); // un caractère peut être coupé entre deux paquets
    child.stdout.on("data",b=>{stdout+=b;if(stdout.length>2_000_000)child.kill();});
    child.stderr.on("data",b=>{stderr+=b;if(stderr.length>200_000)stderr=stderr.slice(-200_000);});
    child.on("error",()=>finish(Object.assign(new Error("Python est introuvable. Installez Python 3.10+ et ajoutez-le au PATH."),{code:"python_not_found"})));
    child.on("close",code=>finish(null,{code,stdout,stderr}));
    child.stdin.end(input);
  });
}

async function detectCandidates() {
  const candidates=process.platform==="win32"?[["python",[]],["py",["-3"]]]:[["python3",[]],["python",[]]];
  for(const [bin,prefix] of candidates){try{const r=await run(bin,[...prefix,"--version"],{timeoutMs:5000});if(r.code===0){const versionText=(r.stdout+r.stderr).trim();const match=versionText.match(/Python\s+(\d+)\.(\d+)/i);if(match&&(Number(match[1])>3||(Number(match[1])===3&&Number(match[2])>=10)))return{bin,prefix,versionText};}}catch{}}
  return null;
}
async function getInterpreter() {
  try { await access(envPython()); return { command:envPython(),prefix:[],managed:true }; } catch {}
  const found=await detectCandidates();
  if(!found){const e=new Error("Python 3.10 ou supérieur est introuvable. Installez Python et activez son ajout au PATH.");e.code="python_not_found";throw e;}
  return { command:found.bin, prefix:found.prefix, versionText:found.versionText, managed:false };
}

// Résolution publique utilisée par le préparateur de builds Python.
export async function resolvePythonInterpreter() {
  const py = await getInterpreter();
  return { command: py.command, argsPrefix: py.prefix || [], managed: py.managed === true, versionText: py.versionText || null };
}

export async function pythonStatus() {
  let found;
  try { found = await getInterpreter(); }
  catch (error) { return { available:false, required:"3.10+", message:error.message }; }
  try {
    const r=await run(found.command,[...(found.prefix||[]),"-c",PROBE,JSON.stringify(Object.fromEntries(PYTHON_CATALOG.map(x=>[x.id,x.importName])))],{timeoutMs:10000});
    if(r.code!==0)throw new Error(r.stderr||"Échec de détection des paquets.");
    return { available:true,managedEnvironment:found.managed===true, ...JSON.parse(r.stdout.trim().split(/\r?\n/).at(-1)), message:"Interpréteur Python détecté." };
  } catch(error) { return { available:true,executable:found.command,probeError:error.message,managedEnvironment:found.managed===true }; }
}
export async function pythonCatalog(){const status=await pythonStatus();return{python:status,libraries:PYTHON_CATALOG.map(x=>({...x,supported:true,installed:status.installed?.[x.id]===true,installable:status.available,buildSupport:"desktop-first",buildNote:"La compatibilité du paquet et de ses dépendances natives doit être validée pour chaque cible."}))};}
export async function pythonInstalled(){const c=await pythonCatalog();return{python:c.python,libraries:c.libraries.filter(x=>x.installed)};}
async function ensureManagedEnvironment(){const target=envPython();try{await access(target);return target;}catch{}const found=await detectCandidates();if(!found){const e=new Error("Python 3.10+ est requis.");e.code="python_not_found";throw e;}await mkdir(home(),{recursive:true});const r=await run(found.bin,[...found.prefix,"-m","venv","--system-site-packages",envDir()],{timeoutMs:120000});if(r.code!==0)throw new Error(r.stderr||"Impossible de créer l'environnement Python BERKIOS.");return target;}
export async function installPythonLibrary(id){const item=PYTHON_CATALOG.find(x=>x.id===String(id).toLowerCase());if(!item){const e=new Error("Bibliothèque absente du catalogue BERKIOS PYTHON.");e.code="not_in_catalog";throw e;}const python=await ensureManagedEnvironment();const r=await run(python,["-m","pip","install","--disable-pip-version-check",item.package],{timeoutMs:15*60*1000});if(r.code!==0)throw new Error((r.stderr||r.stdout||"Installation pip échouée.").slice(-12000));return{installed:true,library:item,output:r.stdout.slice(-4000),interpreter:python};}
export async function removePythonLibrary(id){const item=PYTHON_CATALOG.find(x=>x.id===String(id).toLowerCase());if(!item){const e=new Error("Bibliothèque absente du catalogue BERKIOS PYTHON.");e.code="not_in_catalog";throw e;}const python=await ensureManagedEnvironment();const r=await run(python,["-m","pip","uninstall","-y",item.package],{timeoutMs:120000});if(r.code!==0)throw new Error(r.stderr||"Désinstallation pip échouée.");return{removed:true,id:item.id};}
// Le code utilisateur est transmis par l'entrée standard (UTF-8) et non par « -c » : la ligne de commande est limitée
// (≈ 32 000 caractères sous Windows, ≈ 128 Ko sous Linux : erreur E2BIG) alors que les blocs Python reçoivent souvent des données JSON.
// ── Session Python : les segments Python d'un même script BERKIOS partagent leurs variables ─────────────────────
// Le code BERKIOS et le code Python sont écrits ensemble (sans « python: ») : chaque segment Python est exécuté dans un
// processus distinct, mais l'état (imports, fonctions, classes, variables picklables) est repris d'un segment au suivant.
const SESSION_ROOT = () => path.join(os.tmpdir(), "berkios-python-sessions");
const SESSION_TTL_MS = 15 * 60 * 1000;
const SESSION_MAX = 30;
async function sessionDirectory(sessionId) {
  if (sessionId === undefined || sessionId === null || sessionId === "") return undefined;
  if (typeof sessionId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(sessionId)) { const e=new Error("Identifiant de session Python invalide.");e.code="invalid_python_session";throw e; }
  const root = SESSION_ROOT();
  await mkdir(root, { recursive: true });
  // Nettoyage : sessions expirées, puis les plus anciennes au-delà du plafond.
  try {
    const entries = [];
    for (const name of await readdir(root)) { const info = await stat(path.join(root, name)).catch(() => null); if (info?.isDirectory()) entries.push({ name, time: info.mtimeMs }); }
    const now = Date.now();
    const stale = entries.filter((x) => x.name !== sessionId && now - x.time > SESSION_TTL_MS);
    const live = entries.filter((x) => !stale.includes(x) && x.name !== sessionId).sort((a, b) => a.time - b.time);
    const excess = live.slice(0, Math.max(0, live.length - (SESSION_MAX - 1)));
    for (const old of [...stale, ...excess]) await rm(path.join(root, old.name), { recursive: true, force: true }).catch(() => {});
  } catch {}
  const dir = path.join(root, sessionId);
  await mkdir(dir, { recursive: true });
  return dir;
}
export async function endPythonSession(sessionId) {
  if (typeof sessionId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(sessionId)) return false;
  stopLiveSession(sessionId);
  await rm(path.join(SESSION_ROOT(), sessionId), { recursive: true, force: true }).catch(() => {});
  return true;
}

// Le programme Python reçoit {code, sessionDir} sur l'entrée standard. Il s'exécute dans l'espace de noms de __main__ pour que
// les classes et fonctions définies par l'utilisateur restent « picklables » d'un segment à l'autre.
const PYTHON_WRAPPER = String.raw`import contextlib,io,json,sys,traceback,builtins,ast,os,pickle,math,types
_req=json.loads(sys.stdin.buffer.read().decode('utf-8'))
_src=_req['code']; _sdir=_req.get('sessionDir')
_out=io.StringIO(); _err=io.StringIO(); widget_outputs=[]; _builtin_print=builtins.print
def _berkios_print(*values, sep=' ', end='\n', file=None, flush=False, target=None, component=None, to=None):
 destination=target if target is not None else (component if component is not None else to)
 text=sep.join(str(value) for value in values)+end
 if destination is None:
  (file if file is not None else _out).write(text)
  if flush and file is not None: file.flush()
 else:
  widget_outputs.append({'target':str(destination),'text':text})
def berkios_set(name, value):
 """Écrit une valeur dans une variable ou un composant BERKIOS (remplace le contenu)."""
 widget_outputs.append({'target':str(name),'text':str(value),'replace':True})
_ns=sys.modules['__main__'].__dict__
_ns['print']=_berkios_print; _ns['berkios_set']=berkios_set
def _scalar(v): return isinstance(v,(str,int,float,bool)) and not (isinstance(v,float) and not math.isfinite(v))
_before={}
def _restore():
 if not _sdir: return
 p=os.path.join(_sdir,'defs.json')
 if os.path.exists(p):
  with open(p,encoding='utf-8') as f: defs=json.load(f)
  for d in defs: exec(compile(d,'<berkios-session>','exec'),_ns)
 vp=os.path.join(_sdir,'vars.pkl')
 if os.path.exists(vp):
  try:
   with open(vp,'rb') as f: _ns.update(pickle.load(f))
  except Exception: pass
def _definitions(src):
 try: tree=ast.parse(src)
 except SyntaxError: return []
 lines=src.splitlines(); found=[]
 for node in tree.body:
  if isinstance(node,(ast.Import,ast.ImportFrom,ast.FunctionDef,ast.AsyncFunctionDef,ast.ClassDef)):
   start=node.lineno
   for dec in getattr(node,'decorator_list',[]): start=min(start,dec.lineno)
   found.append('\n'.join(lines[start-1:node.end_lineno]))
 return found
def _save(src):
 if not _sdir: return
 try:
  dp=os.path.join(_sdir,'defs.json'); defs=[]
  if os.path.exists(dp):
   with open(dp,encoding='utf-8') as f: defs=json.load(f)
  for d in _definitions(src):
   if d not in defs: defs.append(d)
  with open(dp,'w',encoding='utf-8') as f: json.dump(defs[-400:],f)
  saved={}; total=0
  for k,v in list(_ns.items()):
   if k.startswith('_') or k in ('print','berkios_set','widget_outputs','contextlib','io','json','sys','traceback','builtins','ast','os','pickle','math','types'): continue
   if isinstance(v,(types.ModuleType,types.FunctionType,types.BuiltinFunctionType,type)): continue
   try: b=pickle.dumps(v,protocol=pickle.HIGHEST_PROTOCOL)
   except Exception: continue
   total+=len(b)
   if total>50_000_000: break
   saved[k]=v
  data={}
  for k,v in saved.items():
   try: pickle.dumps(v); data[k]=v
   except Exception: pass
  with open(os.path.join(_sdir,'vars.pkl'),'wb') as f: pickle.dump(data,f,protocol=pickle.HIGHEST_PROTOCOL)
 except Exception: pass
def _exports():
 out={}
 for k,v in list(_ns.items()):
  if k.startswith('_') or k in ('print','berkios_set','widget_outputs') or not _scalar(v): continue
  if k in _before and _before[k]==v and type(_before[k])==type(v): continue
  out[k]=v
 return out
_result=None
try:
 with contextlib.redirect_stdout(io.StringIO()),contextlib.redirect_stderr(io.StringIO()): _restore()
 _before={k:v for k,v in _ns.items() if not k.startswith('_') and _scalar(v)}
 with contextlib.redirect_stdout(_out),contextlib.redirect_stderr(_err): exec(compile(_src,'<berkios-component>','exec'),_ns)
 _save(_src)
 _result={'ok':True,'stdout':_out.getvalue(),'stderr':_err.getvalue(),'widget_outputs':widget_outputs,'exports':_exports()}
except BaseException as exc:
 _save('')
 _result={'ok':False,'stdout':_out.getvalue(),'stderr':_err.getvalue(),'widget_outputs':widget_outputs,'error':str(exc),'traceback':traceback.format_exc(),'exports':{}}
_builtin_print(json.dumps(_result))`;

// Sessions persistantes : les objets Python restent dans le même interpréteur (aucun pickle).
const PYTHON_SESSION_WORKER = String.raw`import sys,json,contextlib,io,traceback,math
_ns={"__name__":"__main__"}
while True:
 line=sys.stdin.buffer.readline()
 if not line: break
 try:
  req=json.loads(line.decode("utf-8")); src=req["code"]; out=io.StringIO(); err=io.StringIO(); widgets=[]; before={k:v for k,v in _ns.items() if not k.startswith("_") and isinstance(v,(str,int,float,bool))}
  def _print(*values,sep=" ",end="\n",file=None,flush=False,target=None,component=None,to=None):
   dest=target if target is not None else (component if component is not None else to); value=sep.join(str(v) for v in values)+end
   if dest is None: (file if file is not None else out).write(value)
   else: widgets.append({"target":str(dest),"text":value})
  def berkios_set(name,value): widgets.append({"target":str(name),"text":str(value),"replace":True})
  _ns["print"]=_print; _ns["berkios_set"]=berkios_set
  try:
   with contextlib.redirect_stdout(out),contextlib.redirect_stderr(err): exec(compile(src,"<berkios-component>","exec"),_ns,_ns)
   exports={k:v for k,v in _ns.items() if not k.startswith("_") and isinstance(v,(str,int,float,bool)) and (k not in before or before[k]!=v or type(before[k])!=type(v)) and not (isinstance(v,float) and not math.isfinite(v))}
   payload={"ok":True,"stdout":out.getvalue(),"stderr":err.getvalue(),"widget_outputs":widgets,"exports":exports}
  except BaseException as exc: payload={"ok":False,"stdout":out.getvalue(),"stderr":err.getvalue(),"widget_outputs":widgets,"error":str(exc),"traceback":traceback.format_exc(),"exports":{}}
 except BaseException as exc: payload={"ok":False,"stdout":"","stderr":"","widget_outputs":[],"error":str(exc),"exports":{}}
 sys.__stdout__.write(json.dumps(payload,default=str)+"\n"); sys.__stdout__.flush()
`;
const livePythonSessions = new Map();
const LIVE_SESSION_TTL = 15 * 60 * 1000;
function stopLiveSession(id, reason = new Error("Session Python terminée.")) {
  const s=livePythonSessions.get(id); if(!s)return; livePythonSessions.delete(id);
  if(s.pending){const p=s.pending;s.pending=null;clearTimeout(p.timer);p.reject(reason);} try{s.child.kill();}catch{}
}
function getLiveSession(id, py, cwd) {
  let s=livePythonSessions.get(id);
  if(s && s.cwd!==cwd) stopLiveSession(id,new Error("Le dossier de travail d'une session Python ne peut pas changer."));
  s=livePythonSessions.get(id); if(s){s.lastUsed=Date.now();return s;}
  for(const [key,value] of livePythonSessions) if(Date.now()-value.lastUsed>LIVE_SESSION_TTL) stopLiveSession(key);
  if(livePythonSessions.size>=30){const oldest=[...livePythonSessions.entries()].sort((a,b)=>a[1].lastUsed-b[1].lastUsed)[0];if(oldest)stopLiveSession(oldest[0]);}
  const child=spawn(py.command,[...(py.prefix||[]),"-u","-c",PYTHON_SESSION_WORKER],{windowsHide:true,stdio:["pipe","pipe","pipe"],env:pythonEnv(),...(cwd?{cwd}:{})});
  s={child,cwd,lastUsed:Date.now(),buffer:"",pending:null,stderr:"",queue:Promise.resolve()};livePythonSessions.set(id,s);
  child.stdout.setEncoding("utf8"); child.stdout.on("data",chunk=>{s.buffer+=chunk;let at;while((at=s.buffer.indexOf("\n"))>=0){const line=s.buffer.slice(0,at).trim();s.buffer=s.buffer.slice(at+1);if(!line||!s.pending)continue;const p=s.pending;s.pending=null;clearTimeout(p.timer);try{p.resolve(JSON.parse(line));}catch{p.reject(new Error("Réponse invalide du moteur Python persistant."));}}});
  child.stderr.setEncoding("utf8");child.stderr.on("data",chunk=>{s.stderr=(s.stderr+chunk).slice(-20000);});
  child.on("error",error=>stopLiveSession(id,error));child.on("close",code=>{if(livePythonSessions.get(id)===s)stopLiveSession(id,new Error(s.stderr||`Interpréteur Python arrêté (${code}).`));});
  return s;
}
function executeInLiveSession(id,py,code,timeoutMs,cwd){
  const s=getLiveSession(id,py,cwd);
  const task=s.queue.then(()=>new Promise((resolve,reject)=>{
    if(s.child.exitCode!==null||s.child.killed){stopLiveSession(id);reject(new Error("La session Python n'est plus active."));return;}
    s.lastUsed=Date.now();const timer=setTimeout(()=>stopLiveSession(id,Object.assign(new Error("Délai Python dépassé ; session arrêtée."),{code:"python_timeout"})),timeoutMs);s.pending={resolve,reject,timer};
    s.child.stdin.write(JSON.stringify({code})+"\n","utf8",error=>{if(error&&s.pending){const p=s.pending;s.pending=null;clearTimeout(p.timer);reject(error);stopLiveSession(id,error);}});
  }));s.queue=task.catch(()=>{});return task;
}

// Le code utilisateur est transmis par l'entrée standard (UTF-8) et non par « -c » : la ligne de commande est limitée
// (≈ 32 000 caractères sous Windows, ≈ 128 Ko sous Linux : erreur E2BIG) alors que les blocs Python reçoivent souvent des données JSON.
export async function executePython({code,timeoutMs=30000,workingDirectory,sessionId}={}){
  if(typeof code!=="string"||!code.trim()||code.length>100000){const e=new Error("Le code Python doit contenir entre 1 et 100 000 caractères.");e.code="invalid_python_source";throw e;}
  if (sessionId !== undefined && sessionId !== null && sessionId !== "" && (typeof sessionId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(sessionId))) { const e=new Error("Identifiant de session Python invalide.");e.code="invalid_python_session";throw e; }
  const py=await getInterpreter(); let cwd;
  if (workingDirectory !== undefined) {
    if (typeof workingDirectory !== "string" || !path.isAbsolute(workingDirectory)) { const e=new Error("Le dossier de travail Python doit être un chemin absolu.");e.code="invalid_python_workdir";throw e; }
    cwd=path.resolve(workingDirectory); const info=await stat(cwd).catch(()=>null);
    if (!info?.isDirectory()) { const e=new Error("Le dossier de travail du projet est introuvable.");e.code="invalid_python_workdir";throw e; }
  }
  const boundedTimeout=Math.min(Math.max(Number(timeoutMs)||30000,1000),120000);
  if (sessionId) { const payload=await executeInLiveSession(sessionId,py,code,boundedTimeout,cwd); return {...payload,exitCode:payload.ok?0:1,interpreter:py.command,sessionPersistent:true}; }
  const r=await run(py.command,[...(py.prefix||[]),"-c",PYTHON_WRAPPER],{input:JSON.stringify({code}),timeoutMs:boundedTimeout,cwd});
  let payload;try{payload=JSON.parse(r.stdout.trim().split(/\r?\n/).at(-1));}catch{payload={ok:false,stdout:r.stdout,stderr:r.stderr,error:r.stderr||"python_protocol_error"};}
  return{...payload,exitCode:r.code,interpreter:py.command,sessionPersistent:false};
}
export async function analyzePythonImports(source) {
  if (typeof source !== "string" || source.length > 500000) throw new Error("Source Python invalide ou trop volumineuse.");
  const script = "import ast,json,sys\nt=ast.parse(sys.stdin.read());m=set()\nfor n in ast.walk(t):\n if isinstance(n,ast.Import):m.update(a.name.split('.')[0] for a in n.names)\n elif isinstance(n,ast.ImportFrom) and n.module:m.add(n.module.split('.')[0])\nprint(json.dumps({'imports':sorted(m),'stdlib':sorted(sys.stdlib_module_names)}))";
  const py = await getInterpreter();
  const r = await run(py.command, [...(py.prefix || []), "-c", script], { input:source, timeoutMs:10000 });
  if (r.code !== 0) throw new Error(r.stderr || "Analyse des imports impossible.");
  const parsed = JSON.parse(r.stdout.trim());
  const imports = parsed.imports || [];
  const byImport = new Map(PYTHON_CATALOG.map(x => [x.importName, x]));
  const installed = (await pythonCatalog()).libraries;
  return {
    imports,
    standardLibrary: parsed.stdlib || [],
    libraries: imports.map(x => byImport.get(x)).filter(Boolean).map(x => ({ id:x.id, name:x.name, package:x.package, importName:x.importName, installed:installed.find(y => y.id === x.id)?.installed === true })),
  };
}
