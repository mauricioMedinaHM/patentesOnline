# Texturas de las tarjetas

Los cuatro WebP de [public/texturas/tarjetas](../public/texturas/tarjetas) tienen fondo transparente y están exportados a escala 3×.

| Archivo | Píxeles | Uso |
| --- | --- | --- |
| `frente.webp` | 1440 × 498 | Chapa esmaltada con el campo de la patente vacío. |
| `dorso-dia.webp` | 1440 × 498 | Ruta por la cordillera de día. |
| `dorso-noche.webp` | 1440 × 498 | La misma ruta de noche. |
| `caracteres.webp` | 2040 × 1200 | Grilla de 10 columnas y 4 filas. Cada celda mide 204 × 300 px e incluye el relieve y la sombra. |

El frente y los dorsos comparten el mismo contorno. Usá la proporción `480 / 166` para que coincidan al girar la tarjeta. La grilla se lee de izquierda a derecha, de arriba abajo: `0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ`. Las patentes no usan la Ñ. Las últimas cuatro celdas están vacías.

## Ejemplo en React

Este ejemplo para `app/plate.tsx` recibe la patente de la ronda. `digits` es una cadena para conservar los ceros iniciales, como en `RTA 040`.

```tsx
import type { Plate } from "../lib/protocol";

const caracteres = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ruta = "/texturas/tarjetas";

export function Patente({ plate }: { plate: Plate }) {
  const { letters, digits } = plate;
  return (
    <svg className="plate" viewBox="0 0 480 166" role="img" aria-label={`Patente ${letters} ${digits}`}>
      <image href={`${ruta}/frente.webp`} width="480" height="166" />
      {Array.from(letters.toUpperCase() + digits, (caracter, i) => {
        const n = caracteres.indexOf(caracter);
        const x = 21 + 68 * i + (i >= 3 ? 30 : 0);
        const recorte = `${(n % 10) * 68} ${Math.floor(n / 10) * 100} 68 100`;
        return (
          <svg key={i} x={x} y="37" width="68" height="100" viewBox={recorte} overflow="hidden">
            <image href={`${ruta}/caracteres.webp`} width="680" height="400" />
          </svg>
        );
      })}
    </svg>
  );
}
```
