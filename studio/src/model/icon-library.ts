import { BERKIOS_ICON_CATALOG, type BerkiosIconRecord } from "./berkios-icon-catalog.ts";

export type BerkiosIcon = BerkiosIconRecord & { code?: number };
export const BERKIOS_ICONS: readonly BerkiosIcon[] = BERKIOS_ICON_CATALOG.filter((icon) => icon.family === "berkios");
export const ALL_BERKIOS_ICONS: readonly BerkiosIcon[] = BERKIOS_ICON_CATALOG;
export function findBerkiosIcon(name: string): BerkiosIcon | undefined {
  return ALL_BERKIOS_ICONS.find((icon) => icon.id === name || icon.name === name || icon.id.endsWith(`:${name}`));
}
