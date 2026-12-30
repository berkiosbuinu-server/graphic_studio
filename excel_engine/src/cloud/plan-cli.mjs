#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { buildCloudSchemaPlan } from './cloud-engine.mjs';

const args = process.argv.slice(2);
const input = args.find(arg => !arg.startsWith('--'));
if (!input || args.includes('--help') || args.includes('-h')) {
  console.log('Usage: node src/cloud/plan-cli.mjs <rapport.cloud-analysis.json> (--tenant entreprise-id | --schema schema-validé) [--mapping mapping.json] [--out plan.json] [--sql-out schema.sql]');
  process.exit(input ? 0 : 2);
}
const value = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
try {
  const report = JSON.parse(fs.readFileSync(path.resolve(input), 'utf8'));
  const mappingPath = value('--mapping');
  let mapping = {};
  if (mappingPath) {
    const absoluteMappingPath = path.resolve(mappingPath);
    if (fs.existsSync(absoluteMappingPath)) {
      const parsed = JSON.parse(fs.readFileSync(absoluteMappingPath, 'utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Le mapping doit être un objet JSON indexé par identifiant de feuille.');
      mapping = parsed;
    } else {
      // Un mapping absent est un point de départ à valider, pas un blocage :
      // le plan reste explicite sur les clés détectées et les clés générées.
      mapping = Object.fromEntries(report.tables.map(source => [source.id, {
        table: source.name,
        ...(source.fields.some(field => field.primaryKeyCandidate)
          ? { primaryKeyField: source.fields.find(field => field.primaryKeyCandidate).field }
          : {}),
        fields: Object.fromEntries(source.fields.map(field => [field.field, {
          name: field.field,
          type: field.recommendedPostgresType || (field.inferredTypes?.length === 1
            ? ({ number: 'NUMERIC', boolean: 'BOOLEAN', date: 'TIMESTAMPTZ' }[field.inferredTypes[0]] || 'TEXT')
            : 'TEXT'),
          nullable: field.nullable
        }]))
      }]));
      fs.mkdirSync(path.dirname(absoluteMappingPath), { recursive: true });
      fs.writeFileSync(absoluteMappingPath, `${JSON.stringify(mapping, null, 2)}\n`, 'utf8');
      console.warn(`Mapping initial créé : ${absoluteMappingPath}`);
      console.warn('Vérifiez les noms, types et clés primaires avant tout provisionnement en production.');
    }
  }
  const plan = buildCloudSchemaPlan(report, { schema: value('--schema'), mapping, tenantId: value('--tenant') });
  const output = path.resolve(value('--out') || `${input}.cloud-plan.json`);
  fs.writeFileSync(output, `${JSON.stringify(plan, null, 2)}\n`, 'utf8');
  if (value('--sql-out')) fs.writeFileSync(path.resolve(value('--sql-out')), `${plan.statements.join('\n\n')}\n`, 'utf8');
  console.log(`Plan PostgreSQL généré : ${plan.tables.length} table(s), ${plan.statements.length} instruction(s).`);
  console.log(`Schéma : ${plan.schema}`);
  console.log(`Plan : ${output}`);
  console.log('Aucune connexion PostgreSQL et aucune modification de base n’ont été effectuées.');
} catch (error) {
  console.error(`Génération du plan impossible : ${error.message}`);
  process.exitCode = 1;
}
