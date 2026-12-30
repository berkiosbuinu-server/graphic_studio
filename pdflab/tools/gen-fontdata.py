# Régénère src/fontdata.mjs à partir des tables de métriques de ReportLab (pip install reportlab).
# Usage : python3 tools/gen-fontdata.py > src/fontdata.mjs
import json
from reportlab.pdfbase import pdfmetrics, _fontdata
names=['Courier','Courier-Bold','Courier-Oblique','Courier-BoldOblique','Helvetica','Helvetica-Bold','Helvetica-Oblique','Helvetica-BoldOblique','Times-Roman','Times-Bold','Times-Italic','Times-BoldItalic','Symbol','ZapfDingbats']
print("// GÉNÉRÉ — métriques des 14 polices PDF standard (largeurs AFM en 1/1000 em, codes 32..255).")
print("export const STD_FONT_DATA = {")
for n in names:
    f=pdfmetrics.getFont(n); vec=f.encoding.vector; gw=f.face.glyphWidths
    w=[int(gw.get(vec[c],0)) if vec[c] and vec[c]!='.notdef' else 0 for c in range(32,256)]
    a,d=_fontdata.ascent_descent[n]
    print(f' "{n}": {{ asc: {a}, desc: {d}, enc: "{f.encoding.name}", w: {json.dumps(w,separators=(",",":"))} }},')
print("};")
