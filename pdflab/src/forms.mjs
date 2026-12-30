// pdfLab — champs de formulaire (AcroForm) utilisables dans un récit platypus.
import { Flowable } from "./flowables.mjs";

export class FormField extends Flowable {
  /** new FormField("texte", "nom", 200, 20, { value }) — kind : "texte" | "case" | "liste" ; pour « liste », options: [...] */
  constructor(kind, name, width, height, options = {}) {
    super(); this.kind = kind; this.name = name; this.width = width; this.height = height; this.o = options; this.hAlign = "LEFT";
  }
  wrap() { return [this.width, this.height]; }
  draw() {
    const r = [0, 0, this.width, this.height], c = this.canv;
    if (this.kind === "case") c.checkBox(this.name, r, this.o);
    else if (this.kind === "liste") c.comboBox(this.name, r, this.o.options || [], this.o);
    else c.textField(this.name, r, this.o);
  }
}
