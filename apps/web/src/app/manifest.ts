import type { MetadataRoute } from 'next';

/** Se sirve en /manifest.webmanifest. Permite «Agregar a pantalla de inicio» (iPhone iOS 16.4+). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Community Manager Automático',
    short_name: 'Community Manager',
    description: 'Gestiona, aprueba y publica en redes sociales de tus clientes.',
    lang: 'es-MX',
    start_url: '/inicio',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icon.png', type: 'image/png', sizes: 'any', purpose: 'any' },
      { src: '/apple-icon.png', type: 'image/png', sizes: 'any', purpose: 'any' },
    ],
  };
}
