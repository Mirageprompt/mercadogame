/**
 * Retorna a URL base da API.
 * - Local (dev): usa EXPO_PUBLIC_API_URL (ex: http://192.168.100.14:3001)
 * - Replit (prod): usa https://$EXPO_PUBLIC_DOMAIN
 */
export function getApiUrl(): string {
  return (
    process.env.EXPO_PUBLIC_API_URL ??
    `https://${process.env.EXPO_PUBLIC_DOMAIN}`
  );
}
