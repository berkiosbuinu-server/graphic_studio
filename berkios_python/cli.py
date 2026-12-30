import argparse, json, sys
from .core import inspect_project, import_project, validate_manifest, run_project, ProjectError

def main(argv=None):
    parser=argparse.ArgumentParser(prog='berkios-python',description='Importer et piloter un projet Python depuis BERKIOS Studio.')
    sub=parser.add_subparsers(dest='command',required=True)
    for name in ('inspect','import','validate','run'):
        p=sub.add_parser(name)
        p.add_argument('path',help='Dossier du projet ou manifest')
        if name=='import': p.add_argument('--output',help='Dossier de sortie du projet BERKIOS')
        if name=='run': p.add_argument('args',nargs=argparse.REMAINDER)
    a=parser.parse_args(argv)
    try:
        if a.command=='inspect': result=inspect_project(a.path)
        elif a.command=='import': result=import_project(a.path,a.output)
        elif a.command=='validate': result=validate_manifest(a.path)
        else: return run_project(a.path,a.args)
        print(json.dumps(result,ensure_ascii=False,indent=2)); return 0
    except (ProjectError,OSError,ValueError) as exc:
        print(f'Erreur: {exc}',file=sys.stderr); return 2
if __name__=='__main__': raise SystemExit(main())
