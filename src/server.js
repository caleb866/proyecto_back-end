// Cargamos las variables de entorno (.env en la raíz del proyecto) antes que todo
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const pool = require('./db');
const authRoutes = require('./routes/auth.routes');
const productosRoutes = require('./routes/productos.routes');

const app = express();

// CORS: permite que la página (en otro puerto) haga peticiones a esta API
app.use(cors());

// Permite leer el body de las peticiones cuando viene en formato JSON
app.use(express.json());

app.get('/', (req, res) => {
  res.status(200).json({ mensaje: 'API de productos funcionando' });
});

// Ruta para comprobar que la conexión con MySQL funciona
app.get('/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ api: 'ok', baseDeDatos: 'conectada' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ api: 'ok', baseDeDatos: 'error de conexión' });
  }
});

// Rutas de usuarios: /auth/registro y /auth/login
app.use('/auth', authRoutes);

// Rutas de productos: /productos
app.use('/productos', productosRoutes);

// Si ninguna ruta coincidió -> 404
app.use((req, res) => {
  res.status(404).json({ mensaje: 'Ruta no encontrada' });
});

// Manejador global de errores (los 4 parámetros lo identifican como tal)
// Express 5 manda aquí los errores de las funciones async automáticamente
app.use((error, req, res, next) => {
  // JSON mal escrito en el body
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ mensaje: 'El JSON enviado no es válido' });
  }
  console.error(error);
  res.status(500).json({ mensaje: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor escuchando en http://localhost:${PORT}`);
});