// Datos del currículum (fuente: CV IKER ESCARTÍN.pdf). Sin teléfono; solo correo.
export const CARDS = [
  {
    id: 'perfil', label: 'Perfil', parada: 'raices',
    title: 'Desarrollador web y multiplataforma', meta: '',
    lines: [
      'Soy una persona responsable y constante con buena capacidad para la organización. Motivación por seguir aprendiendo y formándome dentro del sector. Flexibilidad y gran capacidad de adaptación.',
      'Formado en Introducción a la IA; Desarrollo de Aplicaciones Multiplataforma y Desarrollo de Aplicaciones Web.',
    ],
  },
  {
    id: 'daw', label: 'DAW', parada: 'tronco',
    title: 'G. S. Desarrollo de Aplicaciones Web', meta: 'CPIFP Los Enlaces · sept 2025 – jun 2026',
    lines: [
      'Desarrollar apps web de gestión mediante la estructuración de componentes y clases con Vue y Laravel.',
      'Elaborar nuevos diseños con las herramientas CSS y Figma.',
      'Desplegar, gestionar y mantener aplicaciones web y sistemas de gestión de contenidos.',
    ],
  },
  {
    id: 'dam', label: 'DAM', parada: 'tronco',
    title: 'G. S. Desarrollo en Aplicaciones Multiplataforma', meta: 'MEDAC Formacciona Centro Oficial de FP · sept 2023 – jun 2025',
    lines: [
      'Desarrollar apps mediante la herramienta de Android Studio.',
      'Familiarizarse con la gestión de una empresa gracias a la herramienta de Odoo.',
      'Familiarizarse con el lenguaje de Java.',
    ],
  },
  {
    id: 'bachillerato', label: 'Bachillerato', parada: 'tronco',
    title: 'Bachillerato', meta: 'O. D. Santo Domingo de Silos · sept 2021 – jun 2023',
    lines: [],
  },
  {
    id: 'conservatorio', label: 'Conservatorio', parada: 'copa',
    title: 'Conservatorio Superior de Música de Aragón (Zaragoza)', meta: 'marzo 2026 – junio 2026',
    lines: [
      'Manejo de la herramienta de WordPress.',
      'Uso de funciones para automatizar la gestión de datos.',
      'Documentación técnica para facilitar el mantenimiento de las funcionalidades desarrolladas.',
    ],
  },
  {
    id: 'ecomputer', label: 'eComputer', parada: 'copa',
    title: 'eComputer (Zaragoza)', meta: 'marzo 2025 – junio 2025',
    lines: [
      'Familiarizado con el lenguaje PHP y el entorno de trabajo de la empresa.',
      'Creación de scripts para mayor automatización.',
      'Coordinación y seguimiento de tareas mediante Trello.',
      'Gestión de versiones del código utilizando GitHub.',
    ],
  },
];

// Habilidades: constelaciones del cielo (parada «cielo»). Las frases son borradores a revisar; el CV solo da los nombres.
export const SKILLS = [
  { id: 'personas', name: 'Personas', skills: [
    { id: 'escucha', label: 'Escucha activa', text: 'Primero entiendo lo que se necesita y después respondo.' },
    { id: 'empatia', label: 'Empatía', text: 'Me pongo en el lugar de la otra persona antes de decidir.' },
    { id: 'equipo', label: 'Trabajo en equipo', text: 'Cuento con los demás y celebro lo que sumamos.' },
  ] },
  { id: 'metodo', name: 'Método', skills: [
    { id: 'organizado', label: 'Organizado', text: 'Planifico y sigo las tareas con orden.' },
    { id: 'iniciativa', label: 'Iniciativa', text: 'Propongo y empiezo sin esperar a que me lo pidan.' },
    { id: 'flexible', label: 'Adaptable', text: 'Me adapto a los cambios de plan y de herramientas.' },
  ] },
  { id: 'curiosidad', name: 'Curiosidad', skills: [
    { id: 'aprender', label: 'Interés por aprender', text: 'Siempre estoy aprendiendo algo nuevo.' },
    { id: 'creativo', label: 'Creativo e innovador', text: 'Busco ideas distintas para cada problema.' },
  ] },
  { id: 'idiomas', name: 'Idiomas', skills: [
    { id: 'espanol', label: 'Español', text: 'Nativo' },
    { id: 'ingles', label: 'Inglés', text: 'Nivel B1' },
  ] },
];

// Contacto: la hoja que cae al final del recorrido (js/leaf.js).
export const CONTACT = { title: 'Escríbeme', email: 'ikeree2005@gmail.com', linkedin: 'https://www.linkedin.com/in/iker-escart%C3%ADn-escanero/' };

// Proyectos: las dos tarjetas de la parada «proyectos» (js/projects.js). `tools` son ids de js/icons.js; `repo` solo se usa como destino del enlace, nunca se muestra.
export const PROJECTS = [
  { id: 'filmness', name: 'FilmNess', kind: 'Proyecto final · DAW', logo: 'assets/proyectos/filmness.webp',
    tools: ['php', 'laravel', 'vue', 'inertia', 'tailwind', 'vite', 'docker', 'mysql', 'stripe'],
    summary: 'Gestor de películas con recordatorios automáticos y generador de códigos QR para las entradas.',
    repo: 'https://github.com/IkerEscartinEscanero/filmness' },
  { id: 'nutritech', name: 'NutriTech', kind: 'Proyecto final · DAM', logo: 'assets/proyectos/nutritech.png',
    tools: ['php', 'laravel', 'vite', 'axios', 'jwt'],
    summary: 'Aplicación web multiplataforma que pretende proponer platos a partir de una foto de tus ingredientes (más saludables, equilibrados, para celíacos…) y mostrar todo lo necesario para cocinarlos.',
    repo: 'https://github.com/IkerEscartinEscanero/nutritech-tfg' },
];
