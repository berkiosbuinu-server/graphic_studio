#!/usr/bin/env python3
"""Génère libraries-repo/libraries/golib.bkl à partir du tableau ci-dessous (golib 1.0.0).
Chaque commande est une macro vers une commande intégrée « Chemins » du Studio (studio/src/model/component-script-commands.ts)."""
import json, os

# id, [python, fr, es, sw], commande intégrée, usage, résumé, minArgs, maxArgs
C = [
 ("name",["name","nom","nombre","jina"],"chemin-element",'name "Résultat" "Chemin"',"Dernier élément du chemin (Path.name) : « c.txt » pour a/b/c.txt ; vide pour la racine.",2,2),
 ("stem",["stem","radical","nombre-base","jina-msingi"],"chemin-radical",'stem "Résultat" "Chemin"',"Nom sans son dernier suffixe (Path.stem) : « archive.tar » pour archive.tar.gz.",2,2),
 ("suffix",["suffix","suffixe","sufijo","kiambishi"],"chemin-suffixe",'suffix "Résultat" "Chemin"',"Dernier suffixe avec son point (Path.suffix) : « .gz » ; vide pour .bashrc.",2,2),
 ("suffixes",["suffixes","tous-suffixes","sufijos","viambishi"],"chemin-suffixes",'suffixes "Résultat" "Chemin"',"Tous les suffixes, séparés par des virgules (Path.suffixes) : « .tar, .gz ».",2,2),
 ("parent",["parent","dossier-parent","padre","mzazi"],"chemin-parent",'parent "Résultat" "Chemin"',"Dossier parent (Path.parent) : a/b pour a/b/c ; « . » pour un nom seul.",2,2),
 ("parents",["parents","dossiers-parents","padres","wazazi"],"chemin-parents",'parents "Résultat" "Chemin"',"Tous les ancêtres, du plus proche au plus lointain (Path.parents).",2,2),
 ("parts",["parts","parties","partes","sehemu"],"chemin-parties",'parts "Résultat" "Chemin"',"Parties du chemin séparées par des virgules (Path.parts) ; l'ancre vient en premier.",2,2),
 ("part_at",["part_at","partie-numero","parte-numero","sehemu-namba"],"chemin-partie",'part_at "Résultat" "Chemin" position',"Une partie du chemin (Path.parts[i]) : 1 = la première, -1 = la dernière.",3,3),
 ("drive",["drive","lecteur","unidad","diski"],"chemin-lecteur",'drive "Résultat" "Chemin"',"Lecteur Windows (« C: » ou partage UNC) ; vide en POSIX (Path.drive).",2,2),
 ("root",["root","racine-chemin","raiz-ruta","mzizi"],"chemin-racine",'root "Résultat" "Chemin"',"Racine du chemin (Path.root) : « / » ou « \\ » ; vide pour un chemin relatif.",2,2),
 ("anchor",["anchor","ancre","ancla","nanga"],"chemin-ancre",'anchor "Résultat" "Chemin"',"Lecteur + racine (Path.anchor) : « C:\\ », « / ».",2,2),
 ("depth",["depth","profondeur","profundidad","kina"],"chemin-profondeur",'depth "Résultat" "Chemin"',"Nombre d'éléments du chemin sans l'ancre (a/b/c donne 3).",2,2),
 ("is_absolute",["is_absolute","est-absolu","es-absoluta","ni-kamili"],"chemin-est-absolu",'is_absolute "Résultat" "Chemin"',"true si le chemin est absolu (Path.is_absolute) ; sous Windows : lecteur ET racine.",2,2),
 ("is_reserved",["is_reserved","est-reserve","es-reservada","imehifadhiwa"],"chemin-est-reserve",'is_reserved "Résultat" "Chemin"',"true si le nom est réservé par Windows (NUL, CON, COM1…) ; toujours false en POSIX.",2,2),
 ("as_posix",["as_posix","en-posix","como-posix","kama-posix"],"chemin-en-posix",'as_posix "Résultat" "Chemin"',"Chemin avec des / (Path.as_posix) : C:\\a\\b devient C:/a/b.",2,2),
 ("as_windows",["as_windows","en-windows","como-windows","kama-windows"],"chemin-en-windows",'as_windows "Résultat" "Chemin"',"Chemin au format Windows (a/b devient a\\b).",2,2),
 ("as_uri",["as_uri","en-uri","como-uri","kama-uri"],"chemin-uri",'as_uri "Résultat" "Chemin"',"Adresse file:// d'un chemin absolu (Path.as_uri), encodée en UTF-8.",2,2),
 ("joinpath",["joinpath","joindre","unir-ruta","unganisha-njia"],"chemin-assembler",'joinpath "Résultat" "a" "b" ["c" …]',"Assemble jusqu'à 8 morceaux (Path.joinpath ou opérateur /) : un morceau absolu remplace ce qui précède.",2,9),
 ("with_name",["with_name","avec-nom","con-nombre","na-jina"],"chemin-avec-nom",'with_name "Résultat" "Chemin" "nom.ext"',"Remplace le dernier élément (Path.with_name).",3,3),
 ("with_stem",["with_stem","avec-radical","con-nombre-base","na-jina-msingi"],"chemin-avec-radical",'with_stem "Résultat" "Chemin" "radical"',"Remplace le nom en gardant l'extension (Path.with_stem).",3,3),
 ("with_suffix",["with_suffix","avec-suffixe","con-sufijo","na-kiambishi"],"chemin-avec-suffixe",'with_suffix "Résultat" "Chemin" ".ext"',"Remplace, ajoute ou retire (texte vide) le suffixe (Path.with_suffix).",3,3),
 ("relative_to",["relative_to","relatif-a","relativa-a","jamaa-na"],"chemin-relatif-a",'relative_to "Résultat" "Chemin" "Base" [remonter]',"Chemin relatif à Base (Path.relative_to) ; « remonter » (walk_up) autorise les « .. ».",3,4),
 ("is_relative_to",["is_relative_to","est-relatif-a","es-relativa-a","ni-jamaa-na"],"chemin-est-sous",'is_relative_to "Résultat" "Chemin" "Base"',"true si le chemin est Base ou se trouve dessous (Path.is_relative_to).",3,3),
 ("match",["match","motif-correspond","coincide","lingana"],"chemin-correspond",'match "Résultat" "Chemin" "*.txt"',"Motif comparé depuis la droite (Path.match) : * ? [abc] [!abc].",3,3),
 ("full_match",["full_match","motif-complet","coincide-total","lingana-kamili"],"chemin-correspond-tout",'full_match "Résultat" "Chemin" "**/*.py"',"Motif sur le chemin entier (Path.full_match, Python 3.13) ; ** = zéro ou plusieurs éléments.",3,3),
 ("equals",["equals","egaux","iguales","sawa"],"chemin-egaux",'equals "Résultat" "A" "B"',"true si les deux chemins sont identiques (sans casse sous Windows).",3,3),
 ("normpath",["normpath","normaliser","normalizar","sawazisha"],"chemin-normaliser",'normpath "Résultat" "Chemin"',"Réduit « . », « .. » et les séparateurs répétés (os.path.normpath).",2,2),
 ("abspath",["abspath","rendre-absolu","ruta-absoluta","njia-kamili"],"chemin-absolu",'abspath "Résultat" "Chemin" ["Base"]',"Chemin absolu normalisé (os.path.abspath) depuis Base ou le répertoire courant virtuel.",2,3),
 ("relpath",["relpath","relatif-de","ruta-relativa","njia-jamaa"],"chemin-relatif-de",'relpath "Résultat" "Chemin" ["Début"]',"Chemin relatif depuis Début (os.path.relpath).",2,3),
 ("commonpath",["commonpath","commun","ruta-comun","njia-ya-pamoja"],"chemin-commun",'commonpath "Résultat" "a" "b" ["c" …]',"Plus long dossier commun de 2 à 8 chemins (os.path.commonpath).",2,9),
 ("splitext",["splitext","scinder-ext","dividir-ext","gawa-kiambishi"],"chemin-scinder-ext",'splitext "$racine" "$extension" "Chemin"',"Sépare racine et extension (os.path.splitext).",3,3),
 ("split",["split","scinder","dividir-ruta","gawa-njia"],"chemin-scinder",'split "$tete" "$queue" "Chemin"',"Sépare dossier et dernier élément (os.path.split).",3,3),
 ("basename",["basename","queue","ultimo","wa-mwisho"],"chemin-queue",'basename "Résultat" "Chemin"',"Dernier élément (os.path.basename) ; vide si le chemin finit par un séparateur.",2,2),
 ("dirname",["dirname","tete","cabeza","kichwa"],"chemin-tete",'dirname "Résultat" "Chemin"',"Tout sauf le dernier élément (os.path.dirname).",2,2),
 ("set_style",["set_style","style-chemin","estilo-ruta","mtindo-njia"],"chemin-style",'set_style auto/posix/windows',"Choisit la lecture des chemins : auto (défaut), posix ou windows.",1,1),
 ("getcwd",["getcwd","dossier-courant","directorio-actual","saraka-ya-sasa"],"chemin-courant",'getcwd "Résultat"',"Répertoire courant virtuel (os.getcwd) : « / » au départ.",1,1),
 ("chdir",["chdir","aller-dans","ir-a","nenda"],"chemin-aller",'chdir "Chemin"',"Change le répertoire courant virtuel (os.chdir, sans disque).",1,1),
]
cmds=[]
for cid,names,builtin,usage,summary,mn,mx in C:
    cmds.append({"id":cid,"names":names,"usage":usage,"summary":summary,"minArgs":mn,"maxArgs":mx,"body":[builtin+" %*"]})
lib={"format":"berkios-library/1","id":"golib","version":"1.0.0","title":"Golib",
 "description":"Clone de pathlib (PurePath) et d'os.path de Python : name, stem, suffix, parent, parts, joinpath, with_suffix, relative_to, match, normpath, relpath, commonpath… Chemins POSIX et Windows, calcul lexical sans toucher au disque. %d commandes en français, anglais, espagnol et swahili."%len(cmds),
 "author":"BERKIOS","license":"MIT","permissions":[],"commands":cmds}
dst=os.path.join(os.path.dirname(__file__),"..","libraries-repo","libraries","golib.bkl")
open(dst,"w",encoding="utf8").write(json.dumps(lib,ensure_ascii=False,indent=2)+"\n")
print("écrit",dst,len(cmds),"commandes")
