import { createClient } from 'npm:@supabase/supabase-js@2';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3/files';
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type GoogleServiceAccount = {
  client_email?: string;
  private_key?: string;
  token_uri?: string;
};

type TokenCache = { value: string; expiresAt: number };
let cachedToken: TokenCache | null = null;

function json(body: Record<string, unknown>, status = 200): Response {
  return Response.json(body, { status, headers: CORS_HEADERS });
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}

function pemToDer(pem: string): ArrayBuffer {
  const normalized = pem.replaceAll('\\n', '\n');
  const base64 = normalized
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s/g, '');
  const binary = atob(base64);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return bytes.buffer;
}

async function obtenerTokenDrive(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;

  const serviceAccountJson = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
  if (!serviceAccountJson) {
    throw new Error('Falta configurar el secreto GOOGLE_SERVICE_ACCOUNT_JSON en Supabase.');
  }

  let account: GoogleServiceAccount;
  try {
    account = JSON.parse(serviceAccountJson) as GoogleServiceAccount;
  } catch {
    throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON no contiene JSON válido.');
  }
  if (!account.client_email || !account.private_key) {
    throw new Error('La cuenta de servicio debe incluir client_email y private_key.');
  }

  const ahora = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = base64Url(new TextEncoder().encode(JSON.stringify({
    iss: account.client_email,
    scope: DRIVE_SCOPE,
    aud: account.token_uri || GOOGLE_TOKEN_URL,
    iat: ahora,
    exp: ahora + 3600,
  })));
  const unsigned = `${header}.${claims}`;
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(account.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, new TextEncoder().encode(unsigned)),
  );
  const assertion = `${unsigned}.${base64Url(signature)}`;
  const tokenResponse = await fetch(account.token_uri || GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const tokenPayload = await tokenResponse.json() as { access_token?: string; expires_in?: number };
  if (!tokenResponse.ok || !tokenPayload.access_token) {
    throw new Error('Google no aceptó las credenciales de la cuenta de servicio.');
  }

  cachedToken = {
    value: tokenPayload.access_token,
    expiresAt: Date.now() + Math.max(60, tokenPayload.expires_in ?? 3600) * 1000,
  };
  return cachedToken.value;
}

/** Elimina los caracteres de control ASCII (U+0000 a U+001F). */
function quitarCaracteresControl(texto: string): string {
  let resultado = '';
  for (let i = 0; i < texto.length; i += 1) {
    if (texto.charCodeAt(i) > 0x1f) resultado += texto[i];
  }
  return resultado;
}

function nombreSeguro(input: string): string {
  const cleaned = quitarCaracteresControl(input.replace(/[\\/]/g, '_'))
    .trim()
    .slice(0, 160);
  return cleaned || `foto-bien-${Date.now()}.jpg`;
}

async function validarGestor(authorization: string, apiKey: string): Promise<string | null> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  if (!supabaseUrl) throw new Error('Falta SUPABASE_URL en el entorno de la función.');

  const token = authorization.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  const callerClient = createClient(supabaseUrl, apiKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: authData, error: authError } = await callerClient.auth.getUser(token);
  const email = authData.user?.email?.trim().toLowerCase();
  if (authError || !email) return null;

  const { data: profile, error: profileError } = await callerClient
    .from('usuarios')
    .select('activo, roles(nombre)')
    .ilike('email', email)
    .maybeSingle();
  if (profileError) throw new Error('No se pudo validar el rol del usuario autenticado.');
  if (!profile || profile.activo === false) return null;

  const roleValue = profile.roles;
  const role = Array.isArray(roleValue) ? roleValue[0] : roleValue;
  const normalizedRole = String(role?.nombre ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return normalizedRole === 'administrador' || normalizedRole === 'admin' || normalizedRole === 'secretaria'
    ? email
    : null;
}

async function subirArchivoDrive(file: File, fileName: string, accessToken: string): Promise<{
  id: string;
  webViewLink?: string;
}> {
  const folderId = Deno.env.get('DRIVE_FOLDER_ID')?.trim();
  const metadata: Record<string, unknown> = { name: fileName, mimeType: file.type };
  if (folderId) metadata.parents = [folderId];

  const startUrl = new URL(DRIVE_UPLOAD_URL);
  startUrl.searchParams.set('uploadType', 'resumable');
  startUrl.searchParams.set('supportsAllDrives', 'true');
  startUrl.searchParams.set('fields', 'id,name,webViewLink,mimeType');
  const startResponse = await fetch(startUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': file.type,
      'X-Upload-Content-Length': String(file.size),
    },
    body: JSON.stringify(metadata),
  });
  if (!startResponse.ok) {
    throw new Error(`Google Drive rechazó la creación del archivo (HTTP ${startResponse.status}).`);
  }

  const uploadUrl = startResponse.headers.get('Location');
  if (!uploadUrl) throw new Error('Google Drive no devolvió la URL de carga reanudable.');
  const uploadResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': file.type,
      'Content-Length': String(file.size),
    },
    body: await file.arrayBuffer(),
  });
  const uploaded = await uploadResponse.json() as { id?: string; webViewLink?: string };
  if (!uploadResponse.ok || !uploaded.id) {
    throw new Error(`No se pudo cargar la foto en Google Drive (HTTP ${uploadResponse.status}).`);
  }
  return { id: uploaded.id, webViewLink: uploaded.webViewLink };
}

async function compartirSiSeSolicita(fileId: string, accessToken: string): Promise<void> {
  if (Deno.env.get('DRIVE_PUBLIC_READ')?.trim().toLowerCase() !== 'true') return;
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions`);
  url.searchParams.set('supportsAllDrives', 'true');
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'anyone', role: 'reader' }),
  });
  if (!response.ok) {
    throw new Error(`No se pudo aplicar el permiso de lectura configurado (HTTP ${response.status}).`);
  }
}

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS });
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405);

  try {
    const apiKey = request.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    const authorization = request.headers.get('Authorization') || '';
    if (!apiKey || !authorization) return json({ error: 'Inicia sesión para subir una fotografía.' }, 401);

    const actorEmail = await validarGestor(authorization, apiKey);
    if (!actorEmail) return json({ error: 'Solo Administración y Secretaría pueden subir fotos de bienes.' }, 403);

    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) return json({ error: 'Falta el archivo de imagen.' }, 400);
    if (!file.type.startsWith('image/')) return json({ error: 'El archivo debe ser una imagen.' }, 415);
    if (file.size === 0 || file.size > MAX_FILE_BYTES) {
      return json({ error: 'La imagen debe tener un tamaño mayor que 0 y no superar 10 MB.' }, 413);
    }

    const fileName = nombreSeguro(String(form.get('fileName') || file.name));
    const accessToken = await obtenerTokenDrive();
    const uploaded = await subirArchivoDrive(file, fileName, accessToken);
    await compartirSiSeSolicita(uploaded.id, accessToken);

    const publicRead = Deno.env.get('DRIVE_PUBLIC_READ')?.trim().toLowerCase() === 'true';
    const imageUrl = publicRead
      ? `https://drive.google.com/uc?export=view&id=${encodeURIComponent(uploaded.id)}`
      : uploaded.webViewLink || `https://drive.google.com/file/d/${encodeURIComponent(uploaded.id)}/view`;
    return json({ imagen_ruta: imageUrl, url: imageUrl, webViewLink: uploaded.webViewLink, id: uploaded.id });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'No se pudo guardar la imagen en Google Drive.';
    console.error('upload-bien-drive:', message);
    return json({ error: message }, 500);
  }
});
