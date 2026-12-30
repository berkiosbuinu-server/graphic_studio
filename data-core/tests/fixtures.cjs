"use strict";
const models = [
  { id: "m_clients", name: "Clients", persistence: "sqlite", fields: [
    { name: "id", type: "AUTONUMBER" },
    { name: "Prénom", type: "TEXT", required: true },
    { name: "Email", type: "EMAIL" },
    { name: "Actif", type: "BOOLEAN", defaultValue: true },
    { name: "Solde", type: "CURRENCY", defaultValue: 0 },
    { name: "Statut", type: "DROPDOWN", options: ["nouveau", "vip"], defaultValue: "nouveau" },
  ] },
  { id: "m_cmd", name: "Commandes", persistence: "sqlite", fields: [
    { name: "id", type: "AUTONUMBER" },
    { name: "client_id", type: "INTEGER", required: true },
    { name: "Total", type: "DECIMAL" },
    { name: "Date", type: "DATE" },
  ] },
];
const relations = [
  { id: "r1", name: "Clients_Commandes", parentModelId: "m_clients", parentField: "id", childModelId: "m_cmd", childField: "client_id", type: "one-to-many", enforceIntegrity: true, cascadeUpdate: true, cascadeDelete: false, joinType: 1 },
];
module.exports = { models, relations };
