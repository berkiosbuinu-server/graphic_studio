import { resolveSystemCommand } from './system-command-registry.mjs';

/** Les permissions sont accordées explicitement par l'appelant, jamais par le registre seul. */
export function authorizeSystemCommand(commandId, grantedPermissions = []) {
  const command = resolveSystemCommand(commandId);
  if (!command) return { ok: false, status: 404, error: 'system_command_not_found', message: 'Commande système inconnue.' };
  if (!Array.isArray(grantedPermissions) || grantedPermissions.some(p => typeof p !== 'string')) {
    return { ok: false, status: 400, error: 'invalid_permissions', message: 'Les permissions accordées doivent être une liste de chaînes.' };
  }
  if (!grantedPermissions.includes(command.permission)) {
    return { ok: false, status: 403, error: 'permission_denied', message: `Autorisation requise : ${command.permission}.`, requiredPermission: command.permission };
  }
  return { ok: true, command };
}
