#!/usr/bin/env python3
"""Fabrique ooxml-rich.xlsm : un classeur riche (graphique, image, formes, ActiveX, contrôle de formulaire,
zone d'impression, mise en page, formats conditionnels, validation, tableau, volets figés, projet VBA binaire).
Usage : python3 make-ooxml-rich.py  (nécessite openpyxl, Pillow et, pour vbaProject.bin, node + la bibliothèque cfb)."""
import io, re, subprocess, sys, zipfile, pathlib
from openpyxl import Workbook
from openpyxl.chart import BarChart, Reference
from openpyxl.drawing.image import Image
from openpyxl.formatting.rule import CellIsRule, ColorScaleRule
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.table import Table
from PIL import Image as PILImage

here = pathlib.Path(__file__).parent
wb = Workbook()
ws = wb.active; ws.title = 'Ventes'
ws.append(['Mois', 'Produit', 'Montant'])
for i, (m, p, a) in enumerate([('Jan', 'A', 120), ('Fév', 'B', 90), ('Mar', 'A', 150), ('Avr', 'C', 80)], 2):
    ws.append([m, p, a])
ws['E1'] = 'Total'; ws['F1'] = '=SUM(C2:C5)'
ws.freeze_panes = 'A2'
ws.print_area = 'A1:F20'
ws.print_title_rows = '1:1'
ws.page_setup.orientation = 'landscape'; ws.page_setup.paperSize = 9; ws.page_setup.fitToWidth = 1; ws.page_setup.fitToHeight = 0
ws.sheet_properties.pageSetUpPr = __import__('openpyxl').worksheet.properties.PageSetupProperties(fitToPage=True)
ws.page_margins.left = 0.5; ws.oddHeader.center.text = 'Rapport'
ws.conditional_formatting.add('C2:C5', CellIsRule(operator='greaterThan', formula=['100'], fill=__import__('openpyxl').styles.PatternFill(bgColor='FFC7CE')))
ws.conditional_formatting.add('C2:C5', ColorScaleRule(start_type='min', start_color='FFFFFF', end_type='max', end_color='63BE7B'))
dv = DataValidation(type='list', formula1='"A,B,C"', allow_blank=True); ws.add_data_validation(dv); dv.add('B2:B5')
ws.add_table(Table(displayName='TabVentes', ref='A1:C5'))
chart = BarChart(); chart.title = 'Ventes par mois'; chart.type = 'col'
chart.add_data(Reference(ws, min_col=3, min_row=1, max_row=5), titles_from_data=True)
chart.set_categories(Reference(ws, min_col=1, min_row=2, max_row=5))
ws.add_chart(chart, 'H2')
buf = io.BytesIO(); PILImage.new('RGB', (40, 20), (200, 30, 30)).save(buf, 'PNG'); buf.seek(0)
img = Image(buf); ws.add_image(img, 'H20')
ws2 = wb.create_sheet('Tableau de bord'); ws2['A1'] = 'Synthèse'; ws2['B1'] = '=Ventes!F1'
raw = io.BytesIO(); wb.save(raw)

zin = zipfile.ZipFile(io.BytesIO(raw.getvalue()))
parts = {n: zin.read(n) for n in zin.namelist()}
XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing'
# --- formes et groupe ajoutés au dessin existant
shape = ('<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>22</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>'
         '<xdr:to><xdr:col>3</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>26</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>'
         '<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="50" name="Rectangle arrondi 1"/><xdr:cNvSpPr/></xdr:nvSpPr>'
         '<xdr:spPr><a:xfrm xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:off x="0" y="0"/><a:ext cx="100" cy="100"/></a:xfrm><a:prstGeom xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" prst="roundRect"><a:avLst/></a:prstGeom></xdr:spPr>'
         '<xdr:txBody><a:bodyPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"/><a:p xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:r><a:t>Attention &amp; contrôle</a:t></a:r></a:p></xdr:txBody></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>')
group = ('<xdr:oneCellAnchor><xdr:from><xdr:col>5</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>22</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="1200000" cy="600000"/>'
         '<xdr:grpSp><xdr:nvGrpSpPr><xdr:cNvPr id="60" name="Groupe 1"/><xdr:cNvGrpSpPr/></xdr:nvGrpSpPr><xdr:grpSpPr/>'
         '<xdr:sp macro="" textlink=""><xdr:nvSpPr><xdr:cNvPr id="61" name="Ovale 1"/><xdr:cNvSpPr/></xdr:nvSpPr><xdr:spPr><a:prstGeom xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" prst="ellipse"><a:avLst/></a:prstGeom></xdr:spPr></xdr:sp>'
         '<xdr:cxnSp macro=""><xdr:nvCxnSpPr><xdr:cNvPr id="62" name="Connecteur 1"/><xdr:cNvCxnSpPr/></xdr:nvCxnSpPr><xdr:spPr><a:prstGeom xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" prst="line"><a:avLst/></a:prstGeom></xdr:spPr></xdr:cxnSp>'
         '</xdr:grpSp><xdr:clientData/></xdr:oneCellAnchor>')
d = parts['xl/drawings/drawing1.xml'].decode('utf8')
d = d.replace('</xdr:wsDr>', shape + group + '</xdr:wsDr>') if '</xdr:wsDr>' in d else re.sub(r'</(\w+:)?wsDr>', lambda m: shape + group + m.group(0), d)
parts['xl/drawings/drawing1.xml'] = d.encode('utf8')

# --- ActiveX (CommandButton) + contrôle de formulaire (Button) + VML hérité
parts['xl/activeX/activeX1.xml'] = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  '<ocx:ocx xmlns:ocx="http://schemas.microsoft.com/office/2006/activeX" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ocx:classid="{D7053240-CE69-11CD-A777-00DD01143C57}" ocx:persistence="persistStorage" r:id="rId1"/>').encode()
parts['xl/activeX/_rels/activeX1.xml.rels'] = b'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.microsoft.com/office/2006/relationships/activeXControlBinary" Target="activeX1.bin"/></Relationships>'
parts['xl/activeX/activeX1.bin'] = b'\xd0\xcf\x11\xe0placeholder-activex-binary'
parts['xl/ctrlProps/ctrlProp1.xml'] = b'<?xml version="1.0" encoding="UTF-8"?><formControlPr xmlns="http://schemas.microsoft.com/office/spreadsheetml/2009/9/main" objectType="Drop" fmlaLink="$B$2" fmlaRange="$A$2:$A$5" val="0"/>'
parts['xl/drawings/vmlDrawing1.vml'] = ('<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">'
  '<v:shape id="_x0000_s1025" type="#_x0000_t201"><x:ClientData ObjectType="Pict"><x:Anchor>0,0,0,0,2,0,3,0</x:Anchor></x:ClientData></v:shape>'
  '<v:shape id="_x0000_s1026" type="#_x0000_t201"><x:ClientData ObjectType="Drop"><x:Anchor>0,0,5,0,2,0,6,0</x:Anchor></x:ClientData></v:shape></xml>').encode()
s1 = parts['xl/worksheets/sheet1.xml'].decode('utf8')
if 'xmlns:r=' not in s1.split('>', 2)[1]:
    s1 = s1.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ', 1)
s1 = s1.replace('<worksheet ', '<worksheet xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" ', 1) if 'xmlns:mc=' not in s1 else s1
controls = ('<legacyDrawing r:id="rIdVml"/><controls>'
  '<mc:AlternateContent><mc:Choice Requires="x14"><control shapeId="1025" r:id="rIdAx" name="BoutonExporter"/></mc:Choice></mc:AlternateContent>'
  '<mc:AlternateContent><mc:Choice Requires="x14"><control shapeId="1026" r:id="rIdCp" name="ListeProduits"/></mc:Choice></mc:AlternateContent></controls>')
s1 = s1.replace('<tableParts', controls + '<tableParts', 1) if '<tableParts' in s1 else s1.replace('</worksheet>', controls + '</worksheet>')
parts['xl/worksheets/sheet1.xml'] = s1.encode('utf8')
rel1 = parts['xl/worksheets/_rels/sheet1.xml.rels'].decode('utf8')
extra = ('<Relationship Id="rIdVml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="../drawings/vmlDrawing1.vml"/>'
  '<Relationship Id="rIdAx" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/control" Target="../activeX/activeX1.xml"/>'
  '<Relationship Id="rIdCp" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/ctrlProp" Target="../ctrlProps/ctrlProp1.xml"/>')
parts['xl/worksheets/_rels/sheet1.xml.rels'] = rel1.replace('</Relationships>', extra + '</Relationships>').encode('utf8')

# --- projet VBA binaire (conteneur CFB réel produit par la bibliothèque cfb)
cfb_js = "const CFB=require('cfb');const c=CFB.utils.cfb_new();CFB.utils.cfb_add(c,'/VBA/dir',Buffer.from([1,2,3]));CFB.utils.cfb_add(c,'/PROJECT',Buffer.from('ID=\"{00000000-0000-0000-0000-000000000000}\"\\r\\nModule=Module1\\r\\n'));process.stdout.write(Buffer.from(CFB.write(c,{type:'buffer'})).toString('base64'))"
import base64
vba = base64.b64decode(subprocess.run(['node', '-e', cfb_js], cwd=here.parent.parent, capture_output=True, check=True).stdout)
parts['xl/vbaProject.bin'] = vba
wbx = parts['xl/workbook.xml'].decode('utf8')
wr = parts['xl/_rels/workbook.xml.rels'].decode('utf8')
parts['xl/_rels/workbook.xml.rels'] = wr.replace('</Relationships>', '<Relationship Id="rIdVba" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>').encode()
ct = parts['[Content_Types].xml'].decode('utf8')
ct = ct.replace('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml', 'application/vnd.ms-excel.sheet.macroEnabled.main+xml')
adds = ''
if 'Extension="bin"' not in ct: adds += '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/>'
if 'Extension="vml"' not in ct: adds += '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>'
adds += '<Override PartName="/xl/activeX/activeX1.xml" ContentType="application/vnd.ms-office.activeX+xml"/><Override PartName="/xl/ctrlProps/ctrlProp1.xml" ContentType="application/vnd.ms-excel.controlproperties+xml"/>'
parts['[Content_Types].xml'] = ct.replace('</Types>', adds + '</Types>').encode()

out = here / 'ooxml-rich.xlsm'
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml', parts.pop('[Content_Types].xml'))
    for n, b in parts.items(): z.writestr(n, b)
print('écrit', out, out.stat().st_size, 'octets')
