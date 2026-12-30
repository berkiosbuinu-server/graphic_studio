/**
 * Moteur de scénarios visuels BERKIOS.
 * Le modèle est manipulé par l'éditeur sous forme d'objets typés ; la sérialisation
 * éventuelle reste une responsabilité interne du projet.
 */
export type ComparisonOperator =
  | "equals" | "not-equals" | "contains" | "gt" | "gte" | "lt" | "lte"
  | "truthy" | "empty";
export type ConditionNode =
  | { kind: "rule"; widgetId: string; operator: ComparisonOperator; value?: unknown }
  | { kind: "group"; operator: "AND" | "OR"; children: ConditionNode[] };

export interface ScenarioAction {
  id: string;
  type: string;
  [key: string]: unknown;
}
export interface ScenarioBranch {
  condition: ConditionNode;
  actions: ScenarioStep[];
}
export interface ScenarioIf {
  kind: "if";
  branches: ScenarioBranch[];
  elseActions: ScenarioStep[];
}
export interface ScenarioActionStep { kind: "action"; action: ScenarioAction }
export type ScenarioStep = ScenarioIf | ScenarioActionStep;
export interface VisualScenario {
  id: string;
  name: string;
  trigger: "click" | "change" | "submit" | "load" | "focus" | "blur";
  steps: ScenarioStep[];
}
export type ScenarioValues = Readonly<Record<string, unknown>>;

const asNumber = (value: unknown): number => {
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  const parsed = Number(String(value ?? "").trim());
  return Number.isFinite(parsed) ? parsed : Number.NaN;
};

export function evaluateCondition(node: ConditionNode, values: ScenarioValues): boolean {
  if (node.kind === "group") {
    if (!node.children.length) return node.operator === "AND";
    return node.operator === "AND"
      ? node.children.every((child) => evaluateCondition(child, values))
      : node.children.some((child) => evaluateCondition(child, values));
  }
  const actual = values[node.widgetId];
  const expected = node.value;
  switch (node.operator) {
    case "equals": return String(actual ?? "") === String(expected ?? "");
    case "not-equals": return String(actual ?? "") !== String(expected ?? "");
    case "contains":
      return Array.isArray(actual) ? actual.includes(expected) : String(actual ?? "").toLocaleLowerCase().includes(String(expected ?? "").toLocaleLowerCase());
    case "gt": return asNumber(actual) > asNumber(expected);
    case "gte": return asNumber(actual) >= asNumber(expected);
    case "lt": return asNumber(actual) < asNumber(expected);
    case "lte": return asNumber(actual) <= asNumber(expected);
    case "truthy": return Boolean(actual);
    case "empty": return actual == null || actual === "" || (Array.isArray(actual) && actual.length === 0);
  }
}

export function validateScenario(scenario: VisualScenario): string[] {
  const errors: string[] = [];
  if (!scenario.name.trim()) errors.push("Le scénario doit avoir un nom.");
  const visitCondition = (condition: ConditionNode, path: string) => {
    if (condition.kind === "group") {
      if (!condition.children.length) errors.push(`${path} : le groupe ${condition.operator} est vide.`);
      condition.children.forEach((child, i) => visitCondition(child, `${path}.${i + 1}`));
    } else {
      if (!condition.widgetId) errors.push(`${path} : choisissez un composant à vérifier.`);
      if (!["truthy", "empty"].includes(condition.operator) && condition.value === undefined)
        errors.push(`${path} : indiquez une valeur de comparaison.`);
    }
  };
  const visitSteps = (steps: ScenarioStep[], path: string) => steps.forEach((step, i) => {
    const current = `${path}.${i + 1}`;
    if (step.kind === "action") {
      if (!step.action.type) errors.push(`${current} : choisissez une action.`);
    } else {
      if (!step.branches.length) errors.push(`${current} : ajoutez au moins une branche SI.`);
      step.branches.forEach((branch, j) => {
        visitCondition(branch.condition, `${current} SI ${j + 1}`);
        visitSteps(branch.actions, `${current} SI ${j + 1}`);
      });
      visitSteps(step.elseActions, `${current} SINON`);
    }
  });
  visitSteps(scenario.steps, "Scénario");
  return errors;
}

/** Exécute les étapes dans l'ordre. Une seule branche SI/SINON SI est retenue. */
export async function executeScenario(
  scenario: VisualScenario,
  values: ScenarioValues,
  runAction: (action: ScenarioAction) => void | Promise<void>,
): Promise<void> {
  const executeSteps = async (steps: ScenarioStep[]): Promise<void> => {
    for (const step of steps) {
      if (step.kind === "action") {
        await runAction(step.action);
        continue;
      }
      const branch = step.branches.find((candidate) => evaluateCondition(candidate.condition, values));
      await executeSteps(branch ? branch.actions : step.elseActions);
    }
  };
  const errors = validateScenario(scenario);
  if (errors.length) throw new Error(errors.join("\n"));
  await executeSteps(scenario.steps);
}

/** Génère un identifiant local sans dépendance à une API du navigateur. */
export function createScenarioId(): string {
  return `scenario_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
