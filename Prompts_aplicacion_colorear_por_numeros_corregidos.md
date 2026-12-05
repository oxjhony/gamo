# FASE 1 — Arquitectura de una aplicación móvil de coloreado digital

Actúa como arquitecto de software especializado en aplicaciones móviles con Ionic, Angular y Capacitor.

Quiero desarrollar una aplicación móvil de coloreado digital por regiones, similar a los juegos comerciales de Color by Number y los libros digitales de colorear.

## 1. Objetivo del producto

Desarrollar una aplicación móvil donde los usuarios puedan colorear ilustraciones de animales, personajes, objetos, naturaleza y otros elementos.

Cada ilustración estará dividida en regiones independientes y numeradas. Cada número estará asociado a un color específico de la paleta. El usuario deberá identificar el número de una región y seleccionar el color que le corresponde para rellenarla.

El modo principal será **Color by Number (colorear por números)**: no se permitirá aplicar cualquier color libremente a una región. El sistema deberá validar la correspondencia entre número y color, ofrecer retroalimentación cuando se elija un color incorrecto y permitir localizar fácilmente todas las regiones que correspondan al número seleccionado.

La experiencia debe ser fluida, intuitiva y optimizada principalmente para pantallas táctiles.

## 2. Tecnologías obligatorias

- Ionic Framework.
- Angular.
- TypeScript.
- Capacitor.
- SVG como tecnología principal para las ilustraciones interactivas.
- SQLite o almacenamiento local apropiado para conservar el progreso.

## 3. Funcionalidades previstas

- Pantalla principal.
- Catálogo de ilustraciones.
- Categorías de dibujos.
- Editor de coloreado.
- Paleta de colores numerada, con una correspondencia fija entre número y color para cada ilustración.
- Números visibles dentro de las regiones que todavía no se han completado.
- Selección de un número/color para localizar las regiones correspondientes.
- Validación de la selección: una región solo se colorea cuando se utiliza el color asociado a su número.
- Indicador de progreso por número y progreso total de la ilustración.
- Selección individual de regiones SVG.
- Zoom y desplazamiento del lienzo.
- Deshacer y rehacer.
- Guardado automático.
- Galería de dibujos terminados.
- Sistema de progreso.
- Niveles y recompensas.
- Funcionamiento sin conexión a Internet.

## 4. Requisitos arquitectónicos

Propón una arquitectura modular que separe:

- Componentes visuales.
- Lógica del motor de coloreado.
- Gestión de ilustraciones.
- Gestión de paletas numeradas y correspondencia número-color.
- Gestión de etiquetas numéricas dentro de las regiones SVG.
- Validación de número y color.
- Persistencia de datos.
- Sistema de progreso.
- Navegación.

Evita concentrar toda la lógica en componentes demasiado grandes.

Define interfaces TypeScript, modelos de datos, servicios, responsabilidades y relaciones entre módulos.

## 5. Entregable

Antes de programar, analiza los requisitos y genera un documento técnico que incluya:

1. Arquitectura propuesta.
2. Estructura de carpetas.
3. Descripción de módulos.
4. Modelos e interfaces.
5. Flujo de funcionamiento.
6. Estrategia para gestionar los archivos SVG.
7. Estrategia de persistencia.
8. Dependencias necesarias.
9. Riesgos técnicos.
10. Plan de implementación por fases.
11. Diseño del sistema Color by Number: definición de números, paletas, reglas de validación, representación de números en el SVG y cálculo del progreso.

Incluye interfaces TypeScript para ilustraciones, regiones, paletas y colores. Como mínimo, cada región debe almacenar un ID único, el número que la identifica para colorear, el ID del color asociado y su estado de completado. La paleta de cada ilustración debe definir la relación inequívoca entre número, color y valor hexadecimal.

Define también cómo se calculará y mostrará el progreso: regiones completadas sobre regiones obligatorias, además del avance de cada número/color.

No implementes todavía todas las funcionalidades.

Si ya existe un proyecto, inspecciona primero su estructura y respeta las tecnologías y configuraciones existentes. No sobrescribas archivos ni cambies versiones de dependencias sin justificarlo.

La arquitectura debe estar pensada para una aplicación móvil real y escalable, no solamente para una demostración web.















# FASE 2 — Desarrollo del motor interactivo de coloreado SVG

Actúa como desarrollador senior especializado en Angular, TypeScript, SVG y aplicaciones móviles táctiles.

Implementa el motor principal de coloreado de la aplicación.

## 1. Funcionamiento

El usuario debe poder abrir una ilustración dividida en múltiples regiones independientes.

Cada región SVG debe poder identificarse individualmente y rellenarse únicamente con el color asociado al número que contiene. El usuario podrá seleccionar un color/número de la paleta y después tocar una o varias regiones que tengan ese mismo número. También podrá tocar una región para identificar el número que necesita y seleccionar el color correspondiente.

El motor debe validar la correspondencia antes de aplicar el relleno. Si el color seleccionado no corresponde al número de la región, no debe modificarla y debe mostrar una indicación visual o táctil discreta. No debe considerarse completada una región por haber recibido un color incorrecto.

Ejemplo:

Una ilustración de un gato puede contener:

- Cabeza.
- Orejas.
- Ojos.
- Nariz.
- Cuerpo.
- Patas.
- Cola.

Cada región debe tener un identificador único y un número de coloreado. Varias regiones pueden compartir el mismo número y, por tanto, el mismo color asignado.

## 2. Funcionalidades obligatorias

### Selección y coloreado

- Detectar toques sobre regiones SVG.
- Identificar correctamente cada región.
- Aplicar el color seleccionado.
- Mantener los colores de las demás regiones.
- Impedir que se apliquen colores que no correspondan al número de la región.
- Permitir corregir o restablecer una región, conservando siempre la regla número-color.
- Al completar una región correctamente, actualizar su estado y ocultar su número o mostrarlo como completado.
- Permitir resaltar todas las regiones pendientes que correspondan al número/color seleccionado.
- Evitar que una región ya completada vuelva a contabilizarse en el progreso.

### Paleta numerada

- Mostrar cada color junto con su número correspondiente.
- Indicar claramente el número/color seleccionado.
- Mostrar cuántas regiones faltan por completar para cada número.
- Permitir seleccionar rápidamente un número/color.
- Resaltar las regiones pendientes asociadas al número/color seleccionado.
- Diferenciar visualmente los números completados, pendientes y seleccionados.
- La paleta y su correspondencia número-color serán definidas por cada ilustración; no se deben asignar colores arbitrarios durante una partida.
- Si se permite personalizar la apariencia de la paleta en el futuro, esa personalización no debe alterar la relación lógica entre número y región.

### Reglas de coloreado por números

- Cada ilustración debe incluir su propia paleta numerada, definida en sus metadatos.
- Cada región SVG debe tener un número y una referencia al color correspondiente de esa paleta.
- El número mostrado en la región debe coincidir siempre con el número del color que la completa.
- Al seleccionar un número/color, el sistema debe permitir localizar y resaltar las regiones pendientes que lo necesitan.
- Al tocar una región, el sistema debe poder indicar qué número/color necesita.
- Si el usuario selecciona un color incorrecto, la región debe permanecer sin cambios y se debe ofrecer retroalimentación breve, accesible y no intrusiva.
- Cuando una región se coloree correctamente, se debe actualizar su estado, ocultar su número (o marcarlo como completado), actualizar el contador de ese número y recalcular el progreso.
- La misma regla debe aplicarse después de deshacer, rehacer, restablecer y recuperar una partida guardada.
- No se debe inferir el número a partir del color visual: el número y el ID de color deben estar almacenados explícitamente en los datos de la región.

### Interacción táctil

- Zoom mediante gestos de dos dedos.
- Desplazamiento del lienzo.
- Evitar conflictos entre el zoom y la selección de regiones.
- Adaptar el lienzo a diferentes resoluciones.

### Historial

- Deshacer la última acción.
- Rehacer una acción.
- Restablecer la ilustración.

### Persistencia

- Guardar el progreso de cada ilustración.
- Recuperar los colores al volver a abrirla.
- Evitar perder el progreso al cerrar la aplicación.

## 3. Arquitectura del motor

Implementa el motor de manera independiente de las pantallas.

Separa:

- Servicio de gestión de ilustraciones.
- Servicio de selección de regiones.
- Servicio de gestión de colores.
- Servicio de historial.
- Servicio de persistencia.
- Componente visual del lienzo.

Define interfaces TypeScript para las ilustraciones, regiones, paletas y colores. Incluye, como mínimo, una estructura equivalente a la siguiente y ajústala a la arquitectura existente:

```typescript
interface ColoringColor {
  id: string;
  number: number;
  name?: string;
  hex: string;
}

interface ColoringPalette {
  id: string;
  illustrationId: string;
  colors: ColoringColor[];
}

interface ColoringRegion {
  id: string;
  illustrationId: string;
  number: number;
  colorId: string;
  initialColor: string;
  currentColor: string;
  isCompleted: boolean;
  labelPosition?: { x: number; y: number };
}
```

La propiedad `number` identifica el número que debe ver el usuario; `colorId` debe apuntar al color de la paleta que corresponde a ese número. Valida que no existan números duplicados con colores incompatibles dentro de una misma paleta, ni regiones que hagan referencia a colores inexistentes.

## 4. Formato de ilustraciones

Utiliza SVG con regiones cerradas e independientes.

Cada región debe disponer de:

- ID único.
- Identificador de ilustración.
- Número visible de coloreado.
- ID del color asociado en la paleta.
- Color inicial y color actual.
- Estado de completado.
- Posición de la etiqueta numérica, o un mecanismo fiable para calcularla dentro de la región.
- Información de accesibilidad cuando corresponda.

Cada ilustración debe contar con una paleta numerada propia. Las etiquetas numéricas deben formar parte de una capa visual independiente de los contornos y rellenos del SVG, para poder mostrarlas, ocultarlas o actualizarlas sin alterar la geometría de las regiones. Deben ubicarse dentro de los límites de cada región, ser legibles en distintos tamaños y no interceptar los eventos táctiles destinados a seleccionar la región.

No conviertas las ilustraciones en imágenes planas.

## 5. Pruebas

Crea una ilustración de prueba de un animal con al menos 15 regiones independientes.

Verifica:

- Selección individual de regiones.
- Relleno únicamente cuando el número y el color coincidan.
- Rechazo de colores incorrectos sin alterar la región.
- Visualización y actualización de números dentro de las regiones.
- Correspondencia entre números y colores de la paleta.
- Resaltado de todas las regiones asociadas al número seleccionado.
- Actualización del contador de regiones pendientes por número.
- Cálculo correcto del progreso total.
- Recuperación del estado y de la paleta al reabrir la ilustración.
- Zoom.
- Desplazamiento.
- Deshacer y rehacer.
- Guardado y recuperación del progreso.

## 6. Restricciones

No implementes todavía sistemas de monedas, niveles o compras.

Prioriza el rendimiento y la precisión del coloreado.

No simules funcionalidades que no estén implementadas. Ejecuta las pruebas y corrige los errores antes de considerar terminada esta fase.



















































# FASE 3 — Interfaz y experiencia de usuario de la aplicación

Actúa como diseñador UX/UI y desarrollador senior de aplicaciones móviles con Ionic y Angular.

Diseña e implementa una interfaz moderna para una aplicación de coloreado digital.

## Identidad visual

La aplicación debe transmitir:

- Creatividad.
- Relajación.
- Entretenimiento.
- Accesibilidad.
- Simplicidad.

Utiliza una estética moderna, amigable y visualmente atractiva.

Evita una interfaz excesivamente infantil. Debe funcionar tanto para niños como para adultos.

## Pantallas

### 1. Inicio

- Logotipo y nombre de la aplicación.
- Ilustraciones destacadas.
- Acceso a categorías.
- Dibujos recientes.
- Dibujos recomendados.

### 2. Categorías

Organiza las ilustraciones en:

- Animales.
- Personajes.
- Naturaleza.
- Fantasía.
- Vehículos.
- Objetos.
- Paisajes.

### 3. Editor de coloreado

Debe incluir:

- Lienzo central.
- Ilustración SVG.
- Paleta numerada inferior, con número y muestra del color.
- Número/color seleccionado y cantidad de regiones pendientes asociadas.
- Botón de deshacer.
- Botón de rehacer.
- Botón para restablecer.
- Botón para guardar.
- Controles de zoom.

El lienzo debe ocupar la mayor parte de la pantalla. Las etiquetas numéricas deben permanecer legibles durante el zoom y el desplazamiento, sin desalinearse respecto a sus regiones.

### 4. Galería

- Dibujos terminados.
- Dibujos pendientes.
- Porcentaje de progreso.
- Fecha de última edición.

### 5. Perfil

- Estadísticas.
- Dibujos completados.
- Progreso general.
- Preferencias.

## Requisitos de diseño

- Diseño mobile-first.
- Navegación inferior.
- Componentes reutilizables.
- Animaciones discretas.
- Transiciones suaves.
- Soporte para diferentes tamaños de pantalla.
- Interfaz adaptable a Android y iOS.

Implementa las pantallas utilizando componentes Angular e Ionic.

Conecta la interfaz con los servicios reales del motor de coloreado.

No utilices datos ficticios para simular funcionalidades que ya deberían estar conectadas.

Mantén una separación clara entre presentación y lógica de negocio.

# FASE 4 — Sistema de gamificación y progresión

Actúa como desarrollador de videojuegos casuales y especialista en aplicaciones móviles con Angular.

Implementa un sistema de progresión para la aplicación de coloreado.

## Funcionalidades

### Colecciones

- Crear colecciones de ilustraciones.
- Clasificar dibujos por categorías.
- Identificar dibujos bloqueados y disponibles.
- Mostrar el porcentaje de avance de cada colección.

### Recompensas

- Otorgar estrellas al completar dibujos.
- Sistema de logros.
- Recompensas por completar colecciones.
- Historial de dibujos terminados.

### Niveles

- Experiencia acumulada.
- Nivel del usuario.
- Progreso hacia el siguiente nivel.
- Desbloqueo progresivo de contenido.

### Persistencia

Todos los datos deben guardarse localmente.

La información debe mantenerse al cerrar y abrir la aplicación.

## Reglas

El sistema debe integrarse con el motor de coloreado existente.

Una ilustración solamente debe considerarse terminada cuando se hayan completado correctamente todas sus regiones obligatorias según la correspondencia número-color. Una región coloreada con un color incorrecto nunca debe incrementar el progreso ni activar recompensas.

Evita otorgar recompensas repetidas por completar varias veces una misma ilustración.

Diseña el sistema de manera modular para permitir incorporar posteriormente cuentas de usuario y sincronización en la nube.

Implementa y prueba todas las funcionalidades.























































































# FASE 5 — Validación, optimización y compilación móvil

Actúa como ingeniero senior especializado en Ionic, Angular, Capacitor y optimización de aplicaciones Android.

Analiza el proyecto completo y prepara una versión funcional para dispositivos móviles.

## 1. Auditoría técnica

Revisa:

- Arquitectura.
- Componentes.
- Servicios.
- Gestión de estados.
- Persistencia.
- Motor SVG.
- Integridad de las paletas numeradas y correspondencia número-color.
- Posición, legibilidad y sincronización de las etiquetas numéricas.
- Validación de colores correctos e incorrectos.
- Cálculo del progreso por número y progreso total.
- Navegación.
- Dependencias.

Identifica errores, código duplicado y problemas de rendimiento.

## 2. Pruebas funcionales

Comprueba:

- Navegación entre pantallas.
- Apertura de ilustraciones.
- Selección de regiones.
- Validación de la correspondencia número-color.
- Relleno correcto y rechazo de colores incorrectos.
- Visualización de números en regiones pendientes.
- Actualización de contadores por número y del progreso total.
- Zoom y desplazamiento.
- Deshacer y rehacer.
- Guardado automático.
- Recuperación de partidas.
- Desbloqueo de dibujos.
- Actualización del progreso.

## 3. Optimización móvil

Verifica:

- Rendimiento del SVG.
- Consumo de memoria.
- Respuesta táctil.
- Adaptación a diferentes resoluciones.
- Comportamiento sin conexión.
- Persistencia ante el cierre inesperado.

## 4. Capacitor y Android

Configura correctamente:

- Capacitor.
- Proyecto Android.
- Identificador de aplicación.
- Recursos e iconos.
- Pantalla de inicio.
- Permisos necesarios.

Prepara la generación de un APK de prueba y documenta cómo generar posteriormente un Android App Bundle (AAB).

## 5. Entregables

Genera un informe técnico que incluya:

- Problemas encontrados.
- Correcciones realizadas.
- Pruebas ejecutadas.
- Resultado de cada prueba.
- Dependencias utilizadas.
- Instrucciones para ejecutar el proyecto.
- Instrucciones para compilar Android.

No declares que una prueba fue exitosa si no la ejecutaste realmente.

Verifica también que las etiquetas numéricas no bloqueen los toques sobre las regiones y que sigan correctamente alineadas al aplicar zoom, desplazamiento y cambios de resolución. Comprueba que el guardado conserve los estados de las regiones, la paleta de la ilustración y el progreso por número.

No elimines funcionalidades existentes durante la optimización.
