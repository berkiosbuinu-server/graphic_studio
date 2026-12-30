// Composants « Site web » : blocs prêts à l'emploi pour les projets de site (bannière, services, tarifs, FAQ, WhatsApp, carte, pied de page…).
// Chaque composant est un seul composant du projet (panneau ou bouton) dont le contenu vient de `text` et `options` (une option par ligne).
// Le moteur « Site web (HTML) » les publie en HTML sémantique : bridge/engines/site/site-components.mjs (les deux listes d'identifiants doivent rester identiques).
import type { CatalogComponent } from "./component-catalog.ts";

export const SITE_CATEGORY = "Site web";
export const DEFAULT_WHATSAPP = "243820586551";

export interface SiteComponentDef {
  id: string; label: string; name: string; icon: string; base: "panel" | "button"; description: string;
  text: string; options: string[]; width: number; height: number;
  style?: Partial<{ color: string; background: string; fontSize: number; fontWeight: "normal" | "bold"; align: "left" | "center" | "right"; radius: number; borderColor: string; borderWidth: number }>;
  /** Aide affichée sous la liste d'options dans les propriétés. */
  help: string;
}

const TARGET_HELP = "Une cible peut être une page du site (@Nom de la page), une adresse https://…, mailto:…, tel:… ou une ancre (#identifiant).";
const SOFT = { background: "#eef4ff", radius: 12, align: "center" as const, color: "#0f172a", fontWeight: "bold" as const, borderWidth: 0 };

export const SITE_COMPONENTS: SiteComponentDef[] = [
  { id: "site.hero", label: "Bannière d'accueil (Hero)", name: "Bannière d'accueil du site (Hero)", icon: "🏁", base: "panel", description: "Grand bandeau d'accueil : titre principal, sous-titre et bouton d'action.",
    text: "Bienvenue sur notre site", options: ["Une phrase qui présente votre activité en quelques mots.", "Nous contacter|@Contact"], width: 760, height: 220, style: { ...SOFT, fontSize: 30 },
    help: `Ligne 1 : sous-titre. Ligne 2 (facultative) : « Libellé du bouton|cible ». ${TARGET_HELP}` },
  { id: "site.cta", label: "Appel à l'action", name: "Appel à l'action (CTA)", icon: "📢", base: "panel", description: "Bandeau coloré qui invite le visiteur à agir : titre, phrase et bouton.",
    text: "Prêt à démarrer votre projet ?", options: ["Parlons-en dès aujourd'hui.", `Écrire sur WhatsApp|https://wa.me/${DEFAULT_WHATSAPP}`], width: 760, height: 170, style: { ...SOFT, background: "#1f6feb", color: "#ffffff", fontSize: 24 },
    help: `Ligne 1 : phrase d'accroche. Ligne 2 : « Libellé du bouton|cible ». ${TARGET_HELP}` },
  { id: "site.features", label: "Services / avantages", name: "Grille de services ou d'avantages", icon: "🎁", base: "panel", description: "Cartes en grille : un titre et une courte description par carte.",
    text: "Nos services", options: ["Conception|Des interfaces claires et modernes.", "Développement|Des solutions fiables et évolutives.", "Accompagnement|Une équipe à votre écoute."], width: 760, height: 240, style: { ...SOFT, align: "left", fontSize: 22 },
    help: "Une carte par ligne : « Titre|Description »." },
  { id: "site.stats", label: "Chiffres clés", name: "Chiffres clés", icon: "🏆", base: "panel", description: "Quelques chiffres marquants affichés en grand avec leur légende.",
    text: "Nos chiffres clés", options: ["120+|Projets livrés", "15|Pays", "98 %|Clients satisfaits"], width: 760, height: 150, style: { ...SOFT, fontSize: 20 },
    help: "Un chiffre par ligne : « Valeur|Légende »." },
  { id: "site.testimonial", label: "Témoignage client", name: "Témoignage client", icon: "🙋", base: "panel", description: "Citation d'un client avec son nom et sa fonction.",
    text: "« Un outil simple et puissant : notre site était en ligne en quelques heures. »", options: ["Awa K.", "Directrice, Boutique Wax"], width: 600, height: 150, style: { ...SOFT, align: "left", fontWeight: "normal", fontSize: 18 },
    help: "Le texte du composant est la citation. Ligne 1 : auteur. Ligne 2 : fonction ou entreprise." },
  { id: "site.pricing", label: "Tableau de tarifs", name: "Tableau de tarifs", icon: "🪙", base: "panel", description: "Offres et prix côte à côte, avec avantages et bouton.",
    text: "Nos offres", options: ["Découverte|Gratuit|1 projet; Export Web|Commencer|@Contact", "Pro|15 $/mois|Projets illimités; PWA; Support prioritaire|Choisir Pro|@Contact"], width: 760, height: 300, style: { ...SOFT, align: "left", fontSize: 22 },
    help: "Une offre par ligne : « Nom|Prix|Avantages séparés par ;|Libellé du bouton|cible »." },
  { id: "site.faq", label: "Questions fréquentes (FAQ)", name: "Questions fréquentes (FAQ)", icon: "❔", base: "panel", description: "Liste de questions dont la réponse se déplie au clic.",
    text: "Questions fréquentes", options: ["Faut-il savoir programmer ?|Non, l'éditeur visuel suffit pour créer un site complet.", "Puis-je publier sur mon hébergement ?|Oui, le site généré se dépose sur n'importe quel hébergement de fichiers."], width: 760, height: 220, style: { ...SOFT, align: "left", fontSize: 22 },
    help: "Une question par ligne : « Question|Réponse »." },
  { id: "site.whatsapp", label: "Bouton WhatsApp", name: "Bouton WhatsApp (message prêt)", icon: "WA", base: "button", description: "Bouton qui ouvre WhatsApp avec un message prérempli vers votre numéro.",
    text: "Discuter sur WhatsApp", options: [DEFAULT_WHATSAPP, "Bonjour, je souhaite en savoir plus."], width: 260, height: 50, style: { background: "#25d366", color: "#ffffff", radius: 25, fontWeight: "bold", fontSize: 17, align: "center", borderWidth: 0 },
    help: "Ligne 1 : numéro avec l'indicatif du pays, sans + ni espaces (ex. 243820586551). Ligne 2 : message prérempli." },
  { id: "site.call", label: "Bouton Appeler", name: "Bouton d'appel téléphonique", icon: "☎️", base: "button", description: "Bouton qui lance un appel téléphonique sur mobile.",
    text: "Appeler", options: ["+243820586551"], width: 180, height: 50, style: { background: "#1f6feb", color: "#ffffff", radius: 25, fontWeight: "bold", align: "center", borderWidth: 0 },
    help: "Ligne 1 : numéro de téléphone avec l'indicatif du pays." },
  { id: "site.contact.whatsapp", label: "Formulaire de contact WhatsApp", name: "Formulaire de contact (envoi vers WhatsApp)", icon: "📇", base: "panel", description: "Formulaire nom + message : à l'envoi, WhatsApp s'ouvre avec le message prêt (aucun serveur nécessaire).",
    text: "Écrivez-nous", options: [DEFAULT_WHATSAPP, "Envoyer sur WhatsApp"], width: 520, height: 280, style: { ...SOFT, align: "left", fontSize: 22 },
    help: "Ligne 1 : numéro WhatsApp avec indicatif. Ligne 2 (facultative) : libellé du bouton d'envoi." },
  { id: "site.social", label: "Réseaux sociaux", name: "Liens de réseaux sociaux", icon: "🤝", base: "panel", description: "Rangée de liens vers vos pages de réseaux sociaux.",
    text: "Suivez-nous", options: ["Facebook|https://www.facebook.com/", "LinkedIn|https://www.linkedin.com/", "YouTube|https://www.youtube.com/"], width: 520, height: 100, style: { ...SOFT, align: "left", fontSize: 20 },
    help: "Un lien par ligne : « Nom|https://adresse »." },
  { id: "site.map", label: "Carte (OpenStreetMap)", name: "Carte d'adresse (OpenStreetMap)", icon: "🏠", base: "panel", description: "Carte intégrée centrée sur votre adresse, sans clé d'API.",
    text: "Notre adresse", options: ["-4.3276,15.3136", "Kinshasa, RDC"], width: 760, height: 340, style: { ...SOFT, align: "left", fontSize: 22 },
    help: "Ligne 1 : coordonnées « latitude,longitude ». Ligne 2 : nom du lieu (texte alternatif et lien)." },
  { id: "site.footer", label: "Pied de page", name: "Pied de page du site", icon: "⎯", base: "panel", description: "Pied de page : mention de droits et liens utiles.",
    text: "© 2026 Mon entreprise. Tous droits réservés.", options: ["Accueil|@Accueil", "Contact|@Contact", "Mentions légales|https://exemple.com/mentions"], width: 760, height: 110, style: { background: "#0f172a", color: "#e2e8f0", radius: 0, align: "center", fontSize: 15, borderWidth: 0 },
    help: `Le texte du composant est la mention. Une ligne par lien : « Libellé|cible ». ${TARGET_HELP}` },
];

const BY_ID = new Map(SITE_COMPONENTS.map((c) => [c.id, c]));
export const siteComponentDef = (id: string | undefined): SiteComponentDef | undefined => (id ? BY_ID.get(id) : undefined);
export const isSiteComponentId = (id: string | undefined): boolean => Boolean(id && BY_ID.has(id));

/** Entrées du catalogue (catégorie « Site web »). */
export const SITE_CATALOG: CatalogComponent[] = SITE_COMPONENTS.map((c) => ({
  id: c.id, category: SITE_CATEGORY, name: c.name, label: c.label, base: c.base, icon: c.icon, status: "ready", description: c.description,
}));
