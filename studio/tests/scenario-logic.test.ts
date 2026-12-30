import { describe, expect, it, vi } from "vitest";
import { evaluateCondition, executeScenario, validateScenario, type VisualScenario } from "../src/model/scenario-logic";

describe("moteur des scénarios visuels", () => {
  it("combine plusieurs règles avec ET et OU, y compris des groupes imbriqués", () => {
    const condition = {
      kind: "group" as const, operator: "AND" as const, children: [
        { kind: "rule" as const, widgetId: "age", operator: "gte" as const, value: 18 },
        { kind: "group" as const, operator: "OR" as const, children: [
          { kind: "rule" as const, widgetId: "status", operator: "equals" as const, value: "actif" },
          { kind: "rule" as const, widgetId: "admin", operator: "truthy" as const },
        ] },
      ],
    };
    expect(evaluateCondition(condition, { age: 21, status: "actif" })).toBe(true);
    expect(evaluateCondition(condition, { age: 16, status: "actif" })).toBe(false);
  });

  it("exécute plusieurs actions dans l'ordre et sélectionne SI/SINON", async () => {
    const scenario: VisualScenario = {
      id: "test", name: "Validation commande", trigger: "click",
      steps: [{
        kind: "if",
        branches: [{
          condition: { kind: "group", operator: "AND", children: [
            { kind: "rule", widgetId: "total", operator: "gte", value: 100 },
            { kind: "rule", widgetId: "stock", operator: "truthy" },
          ] },
          actions: [
            { kind: "action", action: { id: "a1", type: "message", message: "Acceptée" } },
            { kind: "action", action: { id: "a2", type: "save" } },
          ],
        }],
        elseActions: [{ kind: "action", action: { id: "a3", type: "message", message: "Refusée" } }],
      }],
    };
    const run = vi.fn();
    await executeScenario(scenario, { total: 150, stock: true }, run);
    expect(run.mock.calls.map(([a]) => a.id)).toEqual(["a1", "a2"]);
    run.mockClear();
    await executeScenario(scenario, { total: 20, stock: true }, run);
    expect(run.mock.calls.map(([a]) => a.id)).toEqual(["a3"]);
  });

  it("valide les conditions et refuse un scénario incomplet", () => {
    const scenario: VisualScenario = {
      id: "x", name: "", trigger: "click",
      steps: [{ kind: "if", branches: [], elseActions: [] }],
    };
    expect(validateScenario(scenario)).toEqual(expect.arrayContaining([
      "Le scénario doit avoir un nom.",
      expect.stringContaining("ajoutez au moins une branche SI"),
    ]));
    expect(executeScenario(scenario, {}, () => undefined)).rejects.toThrow();
  });
});
