# Abastecimiento de pedidos (Prototipo académico)

Aplicación web estática sin frameworks ni backend basada en el diagrama BPM **Abastecimiento de pedidos** (Arca Continental Ecuador, canal tradicional).

> **Aviso:** Prototipo académico. Perfiles simulados, sin autenticación real. Datos ficticios guardados solo en este navegador (`localStorage`).

## Archivos del proyecto

- `index.html`: estructura de la interfaz, pestañas de *Gestión de pedidos* y *Seguimiento e indicadores*, barra de demostración y filtros.
- `styles.css`: estilos responsivos para celular y computadora (desplazamiento horizontal acotado a las tablas en pantallas angostas).
- `app.js`: modelo de datos, persistencia en `localStorage`, control de permisos dentro de cada acción, máquina de estados completa, reglas de negocio 1–13 y cálculo dinámico de indicadores.
- `README.md`: documentación general del prototipo.

Todos los recursos usan rutas relativas para funcionar directamente en **GitHub Pages** o desde un servidor local estático.

## Cómo ejecutarlo

1. Sirve la carpeta con un servidor estático (por ejemplo, `python -m http.server 8765`).
2. Abre `http://localhost:8765/index.html` en tu navegador.

## Funcionalidades implementadas

- **Perfiles simulados** (selector visible sin contraseña): `Ventas`, `Planificación`, `Jefe de distribución`, `Bodega y Despacho`, `Reparto` y `Analítica`. Cada función valida el perfil responsable antes de ejecutarse.
- **Herramientas de demostración**:
  - Control de **Hora simulada** para adelantar el reloj (`+1 h`, `+1 día`, fecha/hora personalizada o restablecer hora real).
  - Botón **Reiniciar demostración** con confirmación para restaurar 0 pedidos y el stock inicial (`Cola 500 ml = 100`, `Naranja 1 L = 40`, `Agua 600 ml = 20`).
- **Recorrido principal y rutas alternativas**:
  - Validación de completitud, corrección antes del corte y cierre `Sin procesar` al vencer el corte.
  - Evaluación de faltante, autorización parcial con aceptación de la tienda, revalidación de stock al reservar y camino `Sin despacho` -> `Conciliado` -> `Sin entrega`.
  - Registro de diferencias y causas por línea comparando lo entregado contra lo solicitado, conciliación y cierre en `Completo`, `Parcial` o `Sin entrega`.
- **Seguimiento e indicadores**:
  - Pantalla dedicada con búsqueda por número de pedido o tienda y filtros por estado y ruta.
  - Indicadores calculados dinámicamente desde los pedidos guardados:
    - *Nivel de cumplimiento* (`cajas entregadas / cajas solicitadas × 100`) y *Pedidos completos* (`Completo / (Completo + Parcial + Sin entrega) × 100`) usando exclusivamente pedidos evaluados en Analítica (muestra `"Sin datos"` si no hay ninguno).
    - *Pedidos en curso*, *Pedidos Sin procesar* (contados aparte), *Cantidad de pedidos por estado* y *Cajas no entregadas por causa*.

## Aplicación publicada

Enlace: https://tipanandrea782-creator.github.io/abastecimiento-pedidos/

## Perfiles de prueba

No hay usuarios ni contraseñas. El perfil se elige en la lista **Perfil simulado activo**.

| Perfil | Acciones |
|---|---|
| Ventas | Registrar, validar, corregir y cerrar sin procesar |
| Planificación | Revisar ruta y stock, reservar y emitir la orden |
| Jefe de distribución | Autorizar o negar el envío parcial |
| Bodega y Despacho | Despachar, registrar diferencias y conciliar |
| Reparto | Registrar las cajas recibidas |
| Analítica | Actualizar indicadores y cerrar el pedido |

## Cómo probarlo

Pulsa **Reiniciar demostración** y ejecuta los casos en orden.

| Caso | Datos | Resultado esperado |
|---|---|---|
| P1 | 10 Cola y 5 Naranja, todo entregado | Completo |
| P2 | Pedido sin ruta; validar, corregir y validar otra vez | Se bloquea; después queda En planificación (dejarlo ahí) |
| P3 | Pedido sin ruta; validar y adelantar la hora simulada | Sin procesar. Después, pulsar **Hora real** |
| P4 | 30 Agua; autorizar 20, la tienda acepta y se entregan 20 | Parcial |
| P5 | 30 Agua; no autorizar el envío | Sin entrega |
| P6 | 10 Cola; entregar 8, causa Rechazo de la tienda | Parcial |
| P7 | Con el perfil Reparto, intentar confirmar una reserva | Acción rechazada |
| P8 | Recargar la página | Se conservan pedidos, estados y stock |

En P2 usa un corte posterior a la hora que simules en P3. Al final: cumplimiento 50,6 % (43/85) y pedidos completos 25,0 % (1/4).

## Alcance

Los datos se guardan en el navegador y no se comparten entre equipos. Los perfiles son una simulación, no una autenticación segura. No es un sistema listo para producción.

## Uso de IA

Código generado con Google Antigravity. Claude ayudó con los prompts, la revisión del código, dos correcciones en la regla del corte y las pruebas automatizadas.
