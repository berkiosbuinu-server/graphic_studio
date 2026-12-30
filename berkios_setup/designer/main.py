import sys, os, subprocess, json, shutil, re
from pathlib import Path
from PySide6.QtCore import QThread, Signal
from PySide6.QtGui import QFont
from PySide6.QtWidgets import *

STYLE = """
QWidget{background:#10141d;color:#e8edf5;font-family:'Segoe UI';font-size:10pt}
QFrame#panel{background:#191f2b;border:1px solid #2b3547;border-radius:12px}
QLabel#muted{color:#9aa8bd}
QLineEdit{background:#0d1118;border:1px solid #344157;border-radius:7px;padding:9px}
QPushButton{background:#2563eb;border:0;border-radius:7px;padding:10px 16px;font-weight:600}
QPushButton:hover{background:#3477ff}
QPushButton#secondary{background:#303b4d}
QTextEdit{background:#0d1118;border:1px solid #344157;border-radius:8px;padding:8px}
QProgressBar{border:1px solid #344157;border-radius:6px;text-align:center;background:#0d1118;height:18px}
QProgressBar::chunk{background:#2563eb;border-radius:5px}
"""
class Worker(QThread):
    line=Signal(str); finished_result=Signal(bool,str)
    def __init__(self,cmd): super().__init__(); self.cmd=cmd
    def run(self):
        try:
            p=subprocess.Popen(self.cmd,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
            for x in p.stdout: self.line.emit(x.rstrip())
            n=p.wait(); self.finished_result.emit(n==0,f"Terminé (code {n}).")
        except Exception as e: self.finished_result.emit(False,str(e))

class Window(QMainWindow):
    def __init__(self):
        super().__init__(); self.setWindowTitle("BERKIOS SETUP Designer 1.9.0")
        self.resize(900,650); self.setMinimumSize(760,540); self.setStyleSheet(STYLE)
        self.base=Path(__file__).resolve().parents[1]
        self.engine=self.base/"engine"/"target"/"release"/("bksp.exe" if os.name=="nt" else "bksp")
        central=QWidget(); outer=QVBoxLayout(central); outer.setContentsMargins(28,22,28,22)
        head=QHBoxLayout(); brand=QLabel("BERKIOS <b>SETUP</b>"); brand.setStyleSheet("font-size:21pt;font-weight:700")
        head.addWidget(brand); head.addStretch(); tag=QLabel("DESIGNER 2.0.0"); tag.setObjectName("muted"); head.addWidget(tag)
        outer.addLayout(head); self.step=QLabel(); self.step.setObjectName("muted"); outer.addWidget(self.step)
        self.pages=QStackedWidget(); outer.addWidget(self.pages,1)
        self.pages.addWidget(self.welcome()); self.pages.addWidget(self.source_page()); self.pages.addWidget(self.details_page()); self.pages.addWidget(self.build_page())
        nav=QHBoxLayout(); self.back=QPushButton("Retour"); self.back.setObjectName("secondary")
        self.next=QPushButton("Continuer"); self.back.clicked.connect(self.previous); self.next.clicked.connect(self.forward)
        nav.addWidget(self.back); nav.addStretch(); nav.addWidget(self.next); outer.addLayout(nav)
        self.setCentralWidget(central); self.update_nav()
    def panel(self):
        f=QFrame(); f.setObjectName("panel"); l=QVBoxLayout(f); l.setContentsMargins(24,22,24,22); l.setSpacing(14); return f,l
    def welcome(self):
        f,l=self.panel(); t=QLabel("Créez votre installateur Windows"); t.setStyleSheet("font-size:24pt;font-weight:700")
        l.addWidget(t); desc=QLabel("Transformez un dossier d'application en package BKSP et en Setup.exe autonome."); desc.setWordWrap(True); desc.setObjectName("muted"); l.addWidget(desc)
        for x in ["Format propriétaire .bksp","Compression Zstandard et contrôle SHA-256","Moteur Rust indépendant d'Inno Setup et NSIS"]:
            q=QLabel("✓  "+x); q.setStyleSheet("font-size:12pt"); l.addWidget(q)
        l.addStretch(); note=QLabel("Prérequis : Rust/Cargo et moteur bksp compilé avec cargo build --release."); note.setObjectName("muted"); l.addWidget(note); return f
    def source_page(self):
        f,l=self.panel(); t=QLabel("1. Source de l'application"); t.setStyleSheet("font-size:18pt;font-weight:700"); l.addWidget(t)
        self.mode=QComboBox()
        self.mode.addItems(["Dossier d'application (BKSP direct)","Projet BERKIOS GRAPHIC (.berkios / .berkios.json / .bk)"])
        self.mode.currentIndexChanged.connect(self.mode_changed)
        form=QFormLayout(); form.addRow("Mode de création :",self.mode); l.addLayout(form)
        row=QHBoxLayout(); self.source=QLineEdit(); self.source.setPlaceholderText("Dossier source ou fichier BERKIOS")
        b=QPushButton("Parcourir…"); b.clicked.connect(self.pick_source); row.addWidget(self.source,1); row.addWidget(b); l.addLayout(row)
        self.graphic_row=QHBoxLayout()
        self.graphic_root=QLineEdit(); self.graphic_root.setPlaceholderText("Dossier racine de BERKIOS GRAPHIC")
        gb=QPushButton("GRAPHIC…"); gb.clicked.connect(self.pick_graphic); self.graphic_row.addWidget(self.graphic_root,1); self.graphic_row.addWidget(gb)
        l.addLayout(self.graphic_row)
        form2=QFormLayout(); self.entry=QLineEdit("MonApplication.exe"); form2.addRow("Fichier principal (mode dossier) :",self.entry); l.addLayout(form2)
        tip=QLabel("Mode GRAPHIC : sélectionnez un package .berkios, un projet .berkios.json ou une source .bk, puis le dossier racine de BERKIOS GRAPHIC. Le moteur GRAPHIC construit l'application ; BKSP fabrique ensuite l'installateur.")
        tip.setWordWrap(True); tip.setObjectName("muted"); l.addWidget(tip)
        cfgrow=QHBoxLayout(); self.config_path=QLineEdit(); self.config_path.setPlaceholderText("Projet .bksetup (configuration déclarative)")
        cb=QPushButton("Importer .bksetup…"); cb.setObjectName("secondary"); cb.clicked.connect(self.import_config)
        cfgrow.addWidget(self.config_path,1); cfgrow.addWidget(cb); l.addLayout(cfgrow)
        cfghelp=QLabel("Importez une configuration pour préremplir les informations de l'application et compiler un plan de build.")
        cfghelp.setWordWrap(True); cfghelp.setObjectName("muted"); l.addWidget(cfghelp); l.addStretch()
        self.mode_changed()
        return f
    def import_config(self):
        p,_=QFileDialog.getOpenFileName(self,"Importer un projet BERKIOS SETUP","","Projets BERKIOS SETUP (*.bksetup);;JSON (*.json)")
        if not p: return
        try:
            compiler=self.base/"compiler"/"bksetup.py"
            check=subprocess.run([sys.executable,str(compiler),p,"--check"],capture_output=True,text=True)
            if check.returncode: raise ValueError(check.stderr or check.stdout)
            cfg=json.loads(Path(p).read_text(encoding="utf-8")); app=cfg["application"]
            self.config_path.setText(p); self.name.setText(app["name"]); self.appid.setText(app["id"])
            self.version.setText(app["version"]); self.publisher.setText(app["publisher"])
            idx=self.target.findText(app.get("target","windows-x64")); self.target.setCurrentIndex(max(0,idx))
            self.source.setText(str((Path(p).resolve().parent/ app["source"]).resolve()))
            if app.get("entrypoint"): self.entry.setText(app["entrypoint"])
            graphic=bool(cfg.get("graphic",{}).get("enabled")); self.mode.setCurrentIndex(1 if graphic else 0)
            if graphic: self.graphic_root.setText(str((Path(p).resolve().parent/cfg["graphic"].get("root","")).resolve()))
            QMessageBox.information(self,"Configuration importée",f"Projet chargé : {app['name']} {app['version']}\nVérifiez les chemins avant la génération.")
        except Exception as e: QMessageBox.critical(self,"Configuration invalide",str(e))
    def mode_changed(self):
        graphic = self.mode.currentIndex()==1
        self.graphic_root.setVisible(graphic)
        # Keep the folder-entry field visible only in direct folder mode.
        self.entry.setEnabled(not graphic)
    def details_page(self):
        f,l=self.panel(); t=QLabel("2. Informations de l'application"); t.setStyleSheet("font-size:18pt;font-weight:700"); l.addWidget(t)
        form=QFormLayout(); form.setSpacing(14)
        self.name=QLineEdit("MonApplication"); self.appid=QLineEdit("com.berkios.monapplication")
        self.version=QLineEdit("1.0.0"); self.publisher=QLineEdit("BERKIOS")
        self.target=QComboBox(); self.target.addItems(["windows-x64","windows-x86","windows-arm64"])
        for label,w in [("Nom :",self.name),("Identifiant :",self.appid),("Version :",self.version),("Éditeur :",self.publisher),("Architecture :",self.target)]: form.addRow(label,w)
        l.addLayout(form); l.addStretch(); return f
    def build_page(self):
        f,l=self.panel(); t=QLabel("3. Génération"); t.setStyleSheet("font-size:18pt;font-weight:700"); l.addWidget(t)
        row=QHBoxLayout(); self.output=QLineEdit(str(Path.home()/"Desktop")); b=QPushButton("Dossier…"); b.clicked.connect(self.pick_output); row.addWidget(self.output,1); row.addWidget(b); l.addLayout(row)
        self.exe=QCheckBox("Créer aussi le Setup.exe autonome"); self.exe.setChecked(True); l.addWidget(self.exe)
        self.progress=QProgressBar(); self.progress.setRange(0,0); self.progress.hide(); l.addWidget(self.progress)
        self.log=QTextEdit(); self.log.setReadOnly(True); self.log.setPlaceholderText("Journal de génération…"); l.addWidget(self.log,1)
        self.run=QPushButton("Générer maintenant"); self.run.clicked.connect(self.build); l.addWidget(self.run)
        self.status=QLabel(""); self.status.setObjectName("muted"); l.addWidget(self.status); return f
    def pick_source(self):
        if self.mode.currentIndex()==1:
            p,_=QFileDialog.getOpenFileName(self,"Projet BERKIOS","","Projets BERKIOS (*.berkios *.berkios.json *.bk *.json)")
        else:
            p=QFileDialog.getExistingDirectory(self,"Dossier source")
        if p:self.source.setText(p)
    def pick_graphic(self):
        p=QFileDialog.getExistingDirectory(self,"Dossier racine BERKIOS GRAPHIC")
        if p:self.graphic_root.setText(p)
    def pick_output(self):
        p=QFileDialog.getExistingDirectory(self,"Dossier de sortie")
        if p:self.output.setText(p)
    def update_nav(self):
        i=self.pages.currentIndex(); self.step.setText(f"ÉTAPE {i+1}/4 — "+["Bienvenue","Fichiers source","Informations","Génération"][i])
        self.back.setEnabled(i>0); self.next.setVisible(i<3)
    def previous(self): self.pages.setCurrentIndex(max(0,self.pages.currentIndex()-1)); self.update_nav()
    def forward(self):
        i=self.pages.currentIndex()
        if i==1:
            p=Path(self.source.text().strip())
            if self.mode.currentIndex()==1:
                if not p.is_file() or p.suffix.lower() not in [".berkios",".json",".bk"]:
                    QMessageBox.warning(self,"Projet invalide","Sélectionnez un package .berkios, un projet .berkios.json ou une source .bk."); return
                g=Path(self.graphic_root.text().strip())
                if not (g/"bridge"/"engines"/"native"/"index.mjs").is_file():
                    QMessageBox.warning(self,"BERKIOS GRAPHIC introuvable","Sélectionnez le dossier racine qui contient bridge/ et compiler/."); return
            else:
                if not p.is_dir() or not (p/self.entry.text().strip()).is_file():
                    QMessageBox.warning(self,"Source invalide","Sélectionnez un dossier contenant le fichier principal indiqué."); return
        if i==2 and (not self.name.text().strip() or not self.appid.text().strip()):
            QMessageBox.warning(self,"Champs obligatoires","Le nom et l'identifiant sont obligatoires."); return
        self.pages.setCurrentIndex(min(3,i+1)); self.update_nav()
    def launch(self,cmd,callback):
        self.progress.show(); self.run.setEnabled(False); self.worker=Worker(cmd)
        self.worker.line.connect(self.log.append); self.worker.finished_result.connect(callback); self.worker.start()
    def build(self):
        if self.config_path.text().strip():
            plan_path=Path(self.output.text().strip())/"setup-plan.json"
            compiler=self.base/"compiler"/"bksetup.py"
            result=subprocess.run([sys.executable,str(compiler),self.config_path.text().strip(),"--output",str(plan_path)],capture_output=True,text=True)
            if result.returncode:
                QMessageBox.critical(self,"Erreur .bksetup",result.stderr or result.stdout); return
            self.log.append(result.stdout.strip())
        if not self.engine.is_file():
            QMessageBox.critical(self,"Moteur absent",f"Compilez le moteur Rust :\ncd engine\ncargo build --release\n\n{self.engine}"); return
        out=Path(self.output.text().strip())
        try: out.mkdir(parents=True,exist_ok=True)
        except Exception as e: QMessageBox.critical(self,"Sortie invalide",str(e)); return
        self.log.clear()
        self.graphic_build = self.mode.currentIndex()==1
        if self.graphic_build:
            node=shutil.which("node")
            if not node:
                QMessageBox.critical(self,"Node.js absent","Le mode BERKIOS GRAPHIC exige Node.js 22.18 ou supérieur."); return
            self.meta_path=out/".berkios-setup-build-result.json"
            helper=self.base/"graphic_integration"/"build_from_graphic.mjs"
            cmd=[node,str(helper),"--graphic-root",self.graphic_root.text().strip(),
                 "--source",self.source.text().strip(),"--output-dir",str(out/"graphic-build"),
                 "--result",str(self.meta_path)]
            self.status.setText("Génération de l'application par BERKIOS GRAPHIC…")
            self.launch(cmd,self.graphic_done)
            return
        self.package=out/(self.appid.text().strip()+".bksp")
        cmd=[str(self.engine),"pack","--source",self.source.text().strip(),"--output",str(self.package),
             "--name",self.name.text().strip(),"--id",self.appid.text().strip(),"--version",self.version.text().strip(),
             "--publisher",self.publisher.text().strip(),"--entrypoint",self.entry.text().strip(),
             "--target",self.target.currentText()]
        if self.config_path.text().strip(): cmd += ["--plan", str(Path(self.output.text().strip())/"setup-plan.json")]
        self.status.setText("Création du package BKSP…")
        self.launch(cmd,self.pack_done)
    def graphic_done(self,ok,msg):
        self.log.append(msg)
        if not ok:
            self.progress.hide(); self.run.setEnabled(True); self.status.setText("Échec de génération BERKIOS GRAPHIC."); return
        try:
            meta=json.loads(self.meta_path.read_text(encoding="utf-8"))
            app_dir=Path(meta["appDirectory"])
            exe=Path(meta["entrypoint"]).name
            if not app_dir.is_dir() or not (app_dir/exe).is_file(): raise ValueError("Dossier de sortie GRAPHIC ou exécutable introuvable.")
            self.graphic_meta=meta
            safe_id=re.sub(r"[^A-Za-z0-9._-]+","_",meta["appId"]).strip("._-") or "com.berkios.application"
            self.package=Path(self.output.text().strip())/(safe_id+".bksp")
            cmd=[str(self.engine),"pack","--source",str(app_dir),"--output",str(self.package),
                 "--name",meta["appName"],"--id",meta["appId"],"--version",meta["version"],
                 "--publisher",meta["publisher"],"--entrypoint",exe,"--target","windows-x64"]
            if self.config_path.text().strip(): cmd += ["--plan", str(Path(self.output.text().strip())/"setup-plan.json")]
            self.status.setText("Application GRAPHIC prête. Création du package BKSP…")
            self.launch(cmd,self.pack_done)
        except Exception as e:
            self.progress.hide(); self.run.setEnabled(True); self.status.setText("Erreur de préparation BKSP.")
            self.log.append(str(e))
    def pack_done(self,ok,msg):
        self.progress.hide(); self.run.setEnabled(True); self.log.append(msg)
        if not ok:self.status.setText("Échec de création."); return
        if self.exe.isChecked():
            setup_name = self.graphic_meta["appName"] if getattr(self,"graphic_build",False) and hasattr(self,"graphic_meta") else self.name.text().strip()
            safe_setup_name = re.sub(r"[^A-Za-z0-9._-]+","_",setup_name).strip("._-") or "Application"
            self.setup=Path(self.output.text().strip())/(safe_setup_name+"-Setup.exe")
            cmd=[str(self.engine),"build-setup","--package",str(self.package),"--output",str(self.setup)]
            self.status.setText("Compilation de l'installateur autonome…"); self.launch(cmd,self.setup_done)
        else:self.status.setText("Package BKSP créé.")
    def setup_done(self,ok,msg):
        self.log.append(msg)
        if not ok:
            self.progress.hide(); self.run.setEnabled(True)
            self.status.setText("Package créé ; génération du Setup.exe échouée.")
            return
        if self.config_path.text().strip():
            try:
                cfg=json.loads(Path(self.config_path.text()).read_text(encoding="utf-8"))
                signing=cfg.get("signing") or {}
                if signing.get("enabled"):
                    script=self.base/"tools"/"sign_setup.ps1"
                    cmd=["powershell.exe","-NoProfile","-ExecutionPolicy","Bypass","-File",str(script),
                         "-FilePath",str(self.setup),"-Thumbprint",str(signing["certificateThumbprint"]),
                         "-TimestampUrl",str(signing.get("timestampUrl","https://timestamp.digicert.com"))]
                    self.status.setText("Signature Authenticode et vérification…")
                    self.launch(cmd,self.sign_done)
                    return
            except Exception as e:
                self.log.append("Configuration de signature : "+str(e))
                self.progress.hide(); self.run.setEnabled(True)
                self.status.setText("Setup.exe généré, mais signature non appliquée.")
                return
        self.progress.hide(); self.run.setEnabled(True)
        self.status.setText("Package et Setup.exe générés.")
    def sign_done(self,ok,msg):
        self.progress.hide(); self.run.setEnabled(True); self.log.append(msg)
        self.status.setText("Setup.exe signé et vérifié." if ok else "Setup.exe généré, mais signature échouée.")
def main():
    app=QApplication(sys.argv); app.setFont(QFont("Segoe UI",10)); w=Window(); w.show(); sys.exit(app.exec())
if __name__=="__main__": main()
