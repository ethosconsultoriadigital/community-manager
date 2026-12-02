import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout';

export const metadata: Metadata = {
  title: 'Términos de uso',
  description:
    'Términos de uso de Community Manager Automático, la plataforma de Ethos Consultoría Digital para planificar, aprobar y publicar en redes sociales.',
  alternates: { canonical: '/terminos' },
};

const UPDATED = '2 de diciembre de 2026';

export default function TerminosPage() {
  return (
    <LegalPageLayout title="Términos de uso" updated={UPDATED}>
      <LegalSection>
        <p>
          Estos términos regulan el uso de <strong>Community Manager Automático</strong>{' '}
          (el «servicio»), disponible en{' '}
          <a href="https://ethoscommunitymanager.com">ethoscommunitymanager.com</a> y
          operado por <strong>Ethos Consultoría Digital</strong>. Al crear una cuenta o
          usar el servicio, aceptas estas condiciones. Si no estás de acuerdo, no
          utilices la plataforma.
        </p>
        <p>
          La <Link href="/privacidad">Política de privacidad</Link> explica qué datos se
          tratan y cómo puedes pedir su borrado. Si actualizamos estos términos,
          publicaremos la nueva fecha en esta página.
        </p>
      </LegalSection>

      <LegalSection title="1. El servicio">
        <p>
          Community Manager Automático es una plataforma para agencias y marcas que
          permite crear, revisar, aprobar, programar y publicar contenido en redes
          sociales desde un solo lugar. También puedes conectar fuentes de contenido,
          generar textos, imágenes o videos con herramientas de inteligencia artificial
          cuando lo solicites, y consultar métricas de lo publicado.
        </p>
        <p>
          Nada se publica sin una aprobación humana previa en el servicio. El sistema
          publica solo en las cuentas y redes que hayas conectado y en la fecha que
          hayas programado.
        </p>
      </LegalSection>

      <LegalSection title="2. Cuentas y responsabilidades">
        <p>
          Para usar el servicio necesitas un usuario asignado por Ethos Consultoría
          Digital o por el administrador de tu organización. Eres responsable de:
        </p>
        <ul>
          <li>
            mantener la confidencialidad de tu contraseña y de los accesos que se te
            asignen;
          </li>
          <li>
            usar el servicio solo para fines lícitos y de acuerdo con las reglas de cada
            red social;
          </li>
          <li>
            el contenido que creas, subes, apruebas o programas (textos, imágenes,
            videos y demás materiales), incluida la autorización para usarlo y
            publicarlo;
          </li>
          <li>
            no suplantar a terceros, no publicar contenido ilícito, engañoso, ofensivo o
            que infrinja derechos de autor, marcas u otros derechos;
          </li>
          <li>
            elegir el cliente (marca o negocio) correcto antes de conectar redes o
            publicar, para no mezclar cuentas de distintas marcas.
          </li>
        </ul>
        <p>
          Si detectas un uso no autorizado de tu cuenta, avísanos de inmediato desde tu
          cuenta en la plataforma o por los canales de contacto del sitio. Podemos
          suspender o cancelar el acceso si se incumplen estos términos o si es
          necesario para proteger el servicio o a terceros.
        </p>
      </LegalSection>

      <LegalSection title="3. Conexión con redes sociales">
        <p>
          Puedes conectar tus propias cuentas o las de tus clientes mediante el inicio
          de sesión oficial (OAuth) de cada plataforma. El servicio puede integrarse con
          Meta (Facebook, Instagram y Threads), X, TikTok y YouTube, según las
          conexiones que estén habilitadas en cada momento. No te pedimos la contraseña
          de esas redes: la autorización se hace en el sitio de cada plataforma y nos
          otorga permisos para actuar en tu nombre, por ejemplo para publicar el
          contenido que apruebes.
        </p>
        <p>
          Tú (o el titular de cada cuenta) debes tener derecho a autorizar esa conexión.
          Las redes sociales son servicios de terceros: se rigen por sus propios
          términos y pueden cambiar permisos, límites o disponibilidad. Si una red
          revoca el acceso, deja de estar vigente o falla, es posible que no podamos
          publicar hasta que vuelvas a conectar la cuenta.
        </p>
        <p>
          Puedes desconectar una red en cualquier momento desde la sección Cuentas del
          servicio, y también revocar el acceso desde la propia plataforma (por ejemplo,
          en la configuración de aplicaciones de Meta, X, TikTok o Google). Al
          desconectar, dejaremos de usarla para publicar.
        </p>
      </LegalSection>

      <LegalSection title="4. Contenido e inteligencia artificial">
        <p>
          Conservas los derechos sobre el contenido que introduces en el servicio. Nos
          otorgas una licencia limitada para almacenarlo, procesarlo y enviarlo a las
          redes que indiques, solo con el fin de prestar el servicio.
        </p>
        <p>
          Si usas las funciones de inteligencia artificial, el texto, la imagen o el
          video generados son una ayuda: debes revisarlos y aprobarlos antes de
          publicar. No garantizamos que el resultado esté libre de errores, sea único o
          no afecte derechos de terceros. El logo de una marca se aplica sobre las
          imágenes según la configuración del servicio, sin alterarlo.
        </p>
      </LegalSection>

      <LegalSection title="5. Disponibilidad">
        <p>
          Prestamos el servicio con cuidado razonable, pero puede haber interrupciones,
          mantenimientos o fallos de terceros (redes sociales, alojamiento o proveedores
          de inteligencia artificial). No prometemos una disponibilidad ininterrumpida
          ni un resultado concreto de publicación cuando la red destino rechaza o limita
          el contenido.
        </p>
      </LegalSection>

      <LegalSection title="6. Contacto">
        <p>
          Para dudas sobre estos términos, el servicio o para ejercer derechos sobre tus
          datos, puedes escribir por los canales de contacto del sitio o desde tu cuenta
          en la plataforma.
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
}
