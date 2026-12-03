import {
  createSolidMetroClient,
  httpUrl,
  requireOk
} from '@muze-labs/solid-app-data';

export const PHOTO_MEDIA_TYPES = Object.freeze([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/avif'
]);

const ALLOWED_IMAGE_TYPES = new Set(PHOTO_MEDIA_TYPES);

export async function loadPhotoUrl(value, onPhoto, session = null) {
  const url = httpUrl(value);
  const headers = { Accept: 'image/*' };
  const read = async (client) => requireOk(await client.get(url, { headers }));
  let response;
  if (session?.client && !session.disconnected) {
    try {
      response = await (session.perform
        ? session.perform(() => read(session.client))
        : read(session.client));
    }
    catch (error) {
      // Fall back to an anonymous read for public third-party hosts that
      // reject authenticated requests.
      try {
        response = await read(
          createSolidMetroClient(url, { oidc: false, oldm: false })
        );
      }
      catch {
        throw error;
      }
    }
  }
  else {
    response = await read(
      createSolidMetroClient(url, { oidc: false, oldm: false })
    );
  }
  const blob = await response.blob();
  const mediaType = (blob.type || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(mediaType)) {
    throw new Error(
      'solid-profile: Choose a PNG, JPEG, GIF, WebP or AVIF photo.'
    );
  }
  onPhoto?.(blob);
  return URL.createObjectURL(blob);
}
