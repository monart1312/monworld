# MONWORLD
App de vida de Sergi (MONART). Local-first: funciona sin conexión y sincroniza al instante entre dispositivos.

- `js/sync.js` motor de sync (cola de cambios + tiempo real + pull incremental)
- `js/data.js` Supabase + login por código
- `js/views/` pestañas Hoy · Proyectos · Yo
- Demo sin red: `index.html?demo=1`

Tests: `npm test` (sync) · `python3 test/layout_test.py` (diseño a 360/390/768/1024/1440 px)
