const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { validarRegistro, validarLogin } = require('../validaciones');

const router = express.Router();

// Cuántas "vueltas" de cifrado usa bcrypt: más alto = más seguro pero más lento (10 es el estándar)
const SALT_ROUNDS = 10;

// Respuesta de error para correo repetido (en formato por campo)
const errorCorreoRepetido = (res) =>
  res.status(400).json({
    mensaje: 'Datos inválidos',
    errores: { email: 'Este correo ya está registrado' }
  });

// Crea el token JWT: guarda id, email y rol, y lo firmamos con el secreto del .env
const crearToken = (usuario) =>
  jwt.sign(
    { id: usuario.id, email: usuario.email, rol: usuario.rol },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '2h' }
  );

// POST /auth/registro -> crea un usuario (201) y devuelve el token para entrar de una
router.post('/registro', validarRegistro, async (req, res) => {
  const nombre = req.body.nombre.trim();
  const email = req.body.email.trim().toLowerCase(); // guardamos el correo en minúsculas
  const { password } = req.body;

  // El rol NUNCA se acepta desde el body. Solo se vuelve admin quien conozca el ADMIN_CODE del .env
    // El body solo PIDE el rol. Para obtener 'admin' hay que traer el ADMIN_CODE correcto del .env
  const quiereAdmin = req.body.rol === 'admin';
  let rol = 'usuario';

  if (quiereAdmin) {
    const codigoAdmin = typeof req.body.codigoAdmin === 'string' ? req.body.codigoAdmin.trim() : '';

    if (codigoAdmin === '') {
      return res.status(400).json({
        mensaje: 'Datos inválidos',
        errores: { codigoAdmin: 'El código de administrador es obligatorio' }
      });
    }
    if (!process.env.ADMIN_CODE || codigoAdmin !== process.env.ADMIN_CODE) {
      return res.status(400).json({
        mensaje: 'Datos inválidos',
        errores: { codigoAdmin: 'Código de administrador incorrecto' }
      });
    }
    rol = 'admin';
  }

  // ¿Ya existe un usuario con ese correo?
  const [existentes] = await pool.query('SELECT id FROM usuarios WHERE email = ?', [email]);
  if (existentes.length > 0) {
    return errorCorreoRepetido(res);
  }

  // Ciframos la contraseña: en la BD se guarda el hash, NUNCA la clave real
  const hash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const [resultado] = await pool.query(
      'INSERT INTO usuarios (nombre, email, password, rol) VALUES (?, ?, ?, ?)',
      [nombre, email, hash, rol]
    );

    const usuario = { id: resultado.insertId, nombre, email, rol };

    res.status(201).json({
      mensaje: 'Usuario registrado correctamente',
      token: crearToken(usuario),
      usuario
    });
  } catch (error) {
    // Si dos peticiones llegan a la vez con el mismo correo, el UNIQUE de MySQL lo detiene aquí
    if (error.code === 'ER_DUP_ENTRY') {
      return errorCorreoRepetido(res);
    }
    throw error;
  }
});

// POST /auth/login -> verifica credenciales y entrega un token JWT (200) o 401
router.post('/login', validarLogin, async (req, res) => {
  const email = req.body.email.trim().toLowerCase();
  const { password } = req.body;

  const [filas] = await pool.query('SELECT * FROM usuarios WHERE email = ?', [email]);
  const usuario = filas[0];

  // bcrypt.compare compara la clave escrita contra el hash guardado
  const claveCorrecta = usuario ? await bcrypt.compare(password, usuario.password) : false;

  // Mismo mensaje si el correo no existe o la clave está mal (no damos pistas a un atacante)
  if (!claveCorrecta) {
    return res.status(401).json({ mensaje: 'Correo o contraseña incorrectos' });
  }

  res.status(200).json({
    mensaje: 'Inicio de sesión exitoso',
    token: crearToken(usuario),
    usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol }
  });
});

module.exports = router;