import { translateVba } from './vba-translator.mjs';
import { compile as compileBerkios } from '../../compiler/src/compile.mjs';

/**
 * Prépare un module VBA pour la chaîne de compilation BERKIOS.
 * La source VBA est traduite en candidat BERKIOS et accompagnée d'un manifeste
 * typé consommable par les étapes de validation/compilation. Aucun code n'est exécuté ici.
 */
export function compileVbaModule(source = '', options = {}) {
  const translated = translateVba(source, options);
  const diagnostics = [...translated.diagnostics];
  const candidate = translated.berkios.split('\n').filter(Boolean);
  const operations = candidate.map((line, index) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) return { index, kind: 'manual-review', source: trimmed };
    if (/^fonction\s+/i.test(trimmed)) return { index, kind: 'procedure', source: trimmed };
    if (/^fin fonction$/i.test(trimmed)) return { index, kind: 'end-procedure', source: trimmed };
    if (/^si\s+/i.test(trimmed)) return { index, kind: 'condition', source: trimmed };
    if (/^sinon(?:_si)?\b/i.test(trimmed)) return { index, kind: 'branch', source: trimmed };
    if (/^fin si$/i.test(trimmed)) return { index, kind: 'end-condition', source: trimmed };
    if (/^pour\s+/i.test(trimmed)) return { index, kind: 'loop', source: trimmed };
    if (/^fin pour$/i.test(trimmed)) return { index, kind: 'end-loop', source: trimmed };
    if (/^cellule(?:_ligne_colonne)?\b/i.test(trimmed)) return { index, kind: 'excel-cell-operation', source: trimmed };
    if (/^afficher\b/i.test(trimmed)) return { index, kind: 'ui-message', source: trimmed };
    if (/^demander_saisie\(/i.test(trimmed)) return { index, kind: 'ui-input', source: trimmed };
    if (/^definir\s+/i.test(trimmed)) return { index, kind: 'assignment', source: trimmed };
    return { index, kind: 'berkios-candidate', source: trimmed };
  });
  const unsupported = diagnostics.filter(d => ['VBA_UNSUPPORTED', 'VBA_UNSAFE_OR_CONTROL_FLOW', 'VBA_CALL_REVIEW'].includes(d.code)).length;
  // Raccordement réel au compilateur BERKIOS : on valide la source candidate, sans exécuter le projet.
  // La syntaxe procédurale produite par le traducteur peut ne pas encore être prise en charge par le DSL.
  let compilerResult;
  try {
    compilerResult = compileBerkios(translated.berkios, { mode: 'vba-translated', language: 'fr', sourceName: options.sourceName || 'module-vba-traduit.bk' });
  } catch (error) {
    compilerResult = { ok: false, diagnostics: [{ severity: 'error', code: 'BERKIOS_COMPILER_EXCEPTION', line: 1, col: 1, message: String(error?.message || error) }] };
  }
  const compilerDiagnostics = (compilerResult.diagnostics || []).map(d => ({ severity: d.severity || 'error', code: d.code || 'BERKIOS_COMPILER_DIAGNOSTIC', line: d.line || 1, col: d.col || 1, message: d.message || 'Diagnostic du compilateur BERKIOS.' }));
  const compilerPassed = compilerResult.ok === true;
  const pipeline = {
    version: 1,
    sourceLanguage: 'vba',
    targetLanguage: 'berkios',
    sourceName: options.sourceName || null,
    candidateSource: translated.berkios,
    operations,
    procedures: translated.procedures,
    events: translated.events,
    diagnostics,
    status: diagnostics.length === 0 && compilerPassed ? 'compiler-validated-awaiting-dart-backend' : 'needs-review',
    compiler: { validation: compilerPassed ? 'passed' : 'failed', compilerName: 'berkios-code', diagnostics: compilerDiagnostics, dartFlutterGeneration: compilerResult.dartFlutter?.generated ? 'generated-dart-source' : 'blocked-by-diagnostics', dartFlutterSource: compilerResult.dartFlutter?.source || null, dartFlutterFileName: compilerResult.dartFlutter?.fileName || null, runtimeAdaptersRequired: compilerResult.dartFlutter?.requiresRuntimeAdapters ?? false, executable: false, generatedProject: Boolean(compilerResult.project), generatedCli: Boolean(compilerResult.cli), proceduralProgram: Boolean(compilerResult.procedural), programKind: compilerResult.procedural?.kind || null, proceduralProgram: compilerResult.procedural || null },
    summary: { sourceLines: String(source).replace(/\r\n?/g, '\n').split('\n').length, translatedOperations: operations.filter(o => !['manual-review'].includes(o.kind)).length, manualReviewOperations: operations.filter(o => o.kind === 'manual-review').length, unsupportedInstructions: unsupported },
    safety: { executesSource: false, autoEnableEvents: false, requiresExplicitValidation: true, dartFlutterGenerated: Boolean(compilerResult.dartFlutter?.generated), runtimeAdaptersRequired: compilerResult.dartFlutter?.requiresRuntimeAdapters ?? false }
  };
  return { ...translated, pipeline };
}
