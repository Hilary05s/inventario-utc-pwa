# Google Drive para fotos de bienes

La Edge Function `upload-bien-drive` recibe la foto desde una sesión autenticada de Supabase, permite la carga solo a usuarios activos con rol Administración o Secretaría y la sube a Drive con una cuenta de servicio. No modifica tablas ni el esquema de Supabase.

## Requisitos de Google

1. Habilita Google Drive API en el proyecto de Google Cloud y crea una cuenta de servicio.
2. Crea una carpeta dentro de una unidad compartida de Google Workspace y comparte esa carpeta con el correo de la cuenta de servicio con permiso para agregar archivos. Configura su ID como `DRIVE_FOLDER_ID`.
3. Guarda el JSON de credenciales de la cuenta de servicio como secreto `GOOGLE_SERVICE_ACCOUNT_JSON` en Supabase. No lo agregues a Git ni a variables `VITE_*`.

La función carga por protocolo reanudable y admite imágenes de hasta 10 MB. Por defecto deja los archivos privados y devuelve `webViewLink`. Para que `<img>` de la PWA pueda mostrar la foto directamente sin autenticación de Google, el secreto `DRIVE_PUBLIC_READ=true` habilita compartirla como “cualquiera con el enlace”. Eso hace pública la foto para quien obtenga ese enlace; mantén el valor en `false` salvo que la institución autorice esa exposición.

## Despliegue

Configura secretos desde un archivo local ignorado por Git, basándote en `supabase/functions/.env.example`, y enlaza el proyecto correcto:

```powershell
supabase link --project-ref jajfwiwgcznfpeoaplta
supabase secrets set --env-file supabase/functions/.env
supabase functions deploy upload-bien-drive
```

En `.env.local` de Vite configura `VITE_DRIVE_EDGE_FUNCTION=upload-bien-drive` y reinicia Vite. El nombre de función es público; las credenciales de Google permanecen únicamente en secretos de Supabase.

La función requiere una sesión de Supabase Auth. El modo alternativo de acceso local basado en la tabla `usuarios` no proporciona un JWT válido para una función Edge protegida, así que no se concede acceso a Drive en ese modo.
