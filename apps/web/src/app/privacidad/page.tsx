import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPageLayout, LegalSection } from '@/components/legal/LegalPageLayout';

export const metadata: Metadata = {
  title: 'Política de privacidad',
  description:
    'Política de privacidad de Community Manager Automático: qué datos se tratan, para qué se usan, cómo desconectar cuentas y cómo pedir el borrado.',
  alternates: { canonical: '/privacidad' },
};

const UPDATED = '2 de diciembre de 2026';

export default function PrivacidadPage() {
  return (
    <LegalPageLayout title="Política de privacidad" updated={UPDATED}>
      <LegalSection>
        <p>
          Esta política describe cómo <strong>Ethos Consultoría Digital</strong> trata
          los datos personales cuando usas <strong>Community Manager Automático</strong>
          , disponible en{' '}
          <a href="https://ethoscommunitymanager.com">ethoscommunitymanager.com</a>.
          Complementa los <Link href="/terminos">Términos de uso</Link>. Si la
          actualizamos, publicaremos la nueva fecha en esta página.
        </p>
      </LegalSection>

      <LegalSection title="1. Responsable">
        <p>
          El responsable del tratamiento es Ethos Consultoría Digital. Para ejercer tus
          derechos o hacer preguntas sobre privacidad, puedes escribir por los canales
          de contacto del sitio o desde tu cuenta en la plataforma.
        </p>
      </LegalSection>

      <LegalSection title="2. Qué datos tratamos">
        <p>Según cómo uses el servicio, podemos tratar:</p>
        <ul>
          <li>
            <strong>Datos de la cuenta</strong>: nombre, correo electrónico, rol,
            cliente o clientes asignados y datos necesarios para iniciar sesión
            (incluida la contraseña, que se guarda de forma cifrada).
          </li>
          <li>
            <strong>Conexiones con redes sociales</strong>: identificadores de las
            cuentas que conectas (por ejemplo Facebook, Instagram, Threads, X, TikTok o
            YouTube), el nombre o usuario visible y los permisos concedidos. Los tokens
            de acceso que emite cada plataforma se almacenan cifrados. No pedimos ni
            guardamos la contraseña de esas redes.
          </li>
          <li>
            <strong>Contenido y medios</strong>: textos, imágenes, videos y demás
            materiales que creas, subes, generas o programas para publicar, junto con el
            estado de la publicación (borrador, aprobación, fecha programada, resultado
            o error).
          </li>
          <li>
            <strong>Uso del servicio</strong>: registros técnicos necesarios para
            operar, proteger y diagnosticar la plataforma (por ejemplo, fecha de acceso
            o mensajes de error de publicación), sin vender esta información.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Para qué los usamos">
        <p>Utilizamos estos datos únicamente para:</p>
        <ul>
          <li>crear y administrar tu usuario y el acceso de cada cliente;</li>
          <li>
            conectar las redes que autorizas y publicar en ellas el contenido que
            apruebes;
          </li>
          <li>
            generar texto, imagen o video con inteligencia artificial cuando tú lo
            solicitas;
          </li>
          <li>
            mostrar el calendario, las aprobaciones, la biblioteca y las métricas
            disponibles;
          </li>
          <li>enviarte correos operativos, como el restablecimiento de contraseña;</li>
          <li>
            mantener la seguridad del servicio y cumplir obligaciones legales
            aplicables.
          </li>
        </ul>
        <p>
          La base del tratamiento es la prestación del servicio que contrataste o que te
          asignaron, tu consentimiento al conectar una red social, y, cuando
          corresponda, nuestro interés legítimo en operar y proteger la plataforma.
        </p>
      </LegalSection>

      <LegalSection title="4. No vendemos tus datos">
        <p>
          No vendemos datos personales ni los cedemos para que terceros te envíen
          publicidad. Solo los compartimos con quienes es necesario para prestar el
          servicio, como se indica más abajo, o cuando la ley lo exija.
        </p>
      </LegalSection>

      <LegalSection title="5. Conexiones OAuth con redes sociales">
        <p>
          Cuando pulsas «Conectar» en Facebook, Instagram, Threads, X, TikTok o YouTube
          (según las integraciones habilitadas), eres redirigido al sitio oficial de esa
          plataforma para autorizar el acceso. Guardamos el token que nos entrega, de
          forma cifrada, y lo usamos solo para las acciones que el servicio necesita
          (por ejemplo, publicar un video aprobado o renovar la sesión).
        </p>
        <p>
          Cada plataforma es responsable de los datos que trata en su propio servicio,
          de acuerdo con su política de privacidad.
        </p>
      </LegalSection>

      <LegalSection title="6. Conservación">
        <p>
          Conservamos los datos mientras la cuenta y el servicio estén activos, y el
          tiempo adicional que sea necesario para atender una solicitud, resolver
          incidencias o cumplir una obligación legal. El contenido publicado en las
          redes sociales permanece en esas plataformas según sus propias reglas, aunque
          lo borremos de Community Manager Automático.
        </p>
      </LegalSection>

      <LegalSection title="7. Cómo desconectar o revocar el acceso">
        <p>
          En la sección <strong>Cuentas</strong> puedes desconectar una red. A partir de
          ese momento no publicaremos en ella. También puedes revocar el permiso desde
          la configuración de aplicaciones o conexiones de Meta, X, TikTok o Google. Si
          una plataforma cancela el permiso, dejaremos de tener acceso válido y, en su
          caso, te pediremos que vuelvas a conectar la cuenta.
        </p>
      </LegalSection>

      <LegalSection title="8. Cómo pedir el acceso o el borrado de tus datos">
        <p>
          Puedes solicitar acceso, corrección o borrado de tus datos personales, o la
          desactivación de tu usuario, desde tu cuenta en la plataforma o por los
          canales de contacto del sitio. Para el borrado de las conexiones con redes
          sociales, desconecta primero esas cuentas en <strong>Cuentas</strong> y, si
          hace falta, pide el resto del borrado desde ahí. Atenderemos la solicitud en
          un plazo razonable y, si no fuera posible borrar algún dato de inmediato (por
          ejemplo, por una obligación legal), te lo explicaremos.
        </p>
        <p>
          El administrador de tu organización también puede desactivar usuarios o dejar
          de usar el servicio para un cliente; en ese caso coordinaremos el cierre o el
          borrado que corresponda.
        </p>
      </LegalSection>

      <LegalSection title="9. Encargados y terceros">
        <p>
          Para operar la plataforma utilizamos proveedores que tratan datos siguiendo
          nuestras instrucciones o, en el caso de las redes sociales, como servicios
          independientes a los que tú autorizas el envío de contenido:
        </p>
        <ul>
          <li>alojamiento, base de datos y entrega del sitio web;</li>
          <li>almacenamiento de archivos (imágenes y videos de las publicaciones);</li>
          <li>envío de correo transaccional, como el de restablecer contraseña;</li>
          <li>
            proveedores de inteligencia artificial, cuando pides generar texto, imagen o
            video;
          </li>
          <li>
            las propias redes sociales (Meta, X, TikTok, YouTube/Google) para conectar
            cuentas y publicar.
          </li>
        </ul>
        <p>
          Estos proveedores pueden estar fuera de México. Elegimos servicios habituales
          de cómputo en la nube y les exigimos medidas razonables de seguridad. No
          autorizamos que usen tus datos para fines ajenos a este servicio.
        </p>
      </LegalSection>

      <LegalSection title="10. Seguridad">
        <p>
          Aplicamos medidas técnicas y organizativas razonables, incluido el cifrado de
          los tokens de las redes sociales y de las contraseñas. Ningún sistema es
          completamente invulnerable; si tuvieras conocimiento de un incidente que
          afecte tus datos, avísanos por los canales de contacto del sitio o desde tu
          cuenta en la plataforma.
        </p>
      </LegalSection>

      <LegalSection title="11. Contacto">
        <p>
          Ethos Consultoría Digital — Community Manager Automático. Puedes escribir por
          los canales de contacto del sitio o desde tu cuenta en la plataforma.
        </p>
        <p>
          Sitio:{' '}
          <a href="https://ethoscommunitymanager.com">ethoscommunitymanager.com</a>
        </p>
      </LegalSection>
    </LegalPageLayout>
  );
}
