# CreditPulse web

Requiere Node >= 20.

- `npm install`
- Con mock (sin API): `npm run dev:mock` y abrir http://localhost:5173
- Contra la API de Johan: levantar FastAPI en `http://localhost:8000` y correr `npm run dev`
- Otra URL de API: `VITE_API_URL=http://host:puerto npm run dev` (o en `.env.local`)
- `npm test` | `npm run build` | `npm run build:mock` | `npm run preview`
- Contrato de la API: `../equipo/ACUERDOS_FRONT_API.md`
