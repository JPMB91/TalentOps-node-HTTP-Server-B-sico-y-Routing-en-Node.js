const http = require("http");
const url = require("url");
const fs = require("fs").promises;
const path = require("path");
const validadorTareas = require("./utils/validador-tareas");
const validadorApiKey = require("./utils/validador-apikey");
const logger = require("./lib/logger");

// Base de datos en memoria
let tareas = [
  {
    id: 1,
    titulo: "Aprender Node.js",
    descripcion: "Completar tutoriales básicos",
    completada: false,
    prioridad: "alta",
  },
  {
    id: 2,
    titulo: "Practicar HTTP",
    descripcion: "Crear servidor básico",
    completada: true,
    prioridad: "media",
  },
];

let siguienteId = 3;

// Funciones helper
function enviarJSON(response, data, statusCode = 200) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  response.end(JSON.stringify(data, null, 2));
}

function enviarHTML(response, html, statusCode = 200) {
  response.writeHead(statusCode, {
    "Content-Type": "text/html",
    "Access-Control-Allow-Origin": "*",
  });
  response.end(html);
}

function obtenerCuerpo(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk.toString();
    });

    request.on("end", () => {
      try {
        resolve(JSON.parse(body));
      } catch (error) {
        reject(new Error("JSON inválido"));
      }
    });

    request.on("error", reject);
  });
}

// Servidor principal
const servidor = http.createServer(async (request, response) => {
  const { method } = request;
  const parsedUrl = url.parse(request.url, true);
  const { pathname, query } = parsedUrl;

  try {
    // Rutas de la API REST

    // GET /api/tareas - Listar tareas
    if (method === "GET" && pathname === "/api/tareas") {
      let resultados = [...tareas];

      // Filtros
      if (query.completada !== undefined) {
        const completada = query.completada === "true";
        resultados = resultados.filter((t) => t.completada === completada);
      }

      if (query.prioridad) {
        resultados = resultados.filter((t) => t.prioridad === query.prioridad);
      }

      // Búsqueda
      if (query.q) {
        const termino = query.q.toLowerCase();
        resultados = resultados.filter(
          (t) =>
            t.titulo.toLowerCase().includes(termino) ||
            t.descripcion.toLowerCase().includes(termino)
        );
      }

      enviarJSON(response, {
        total: resultados.length,
        tareas: resultados,
      });

      logger.log("Obteniendo todas las tareas");
      return;
    }

    // GET /api/tareas/estadisticas/- Obtener estadisticas
    if (method === "GET" && pathname === "/api/tareas/estadisticas") {
      const hoy = new Date().getDate();
      const tareasPorPrioridad = {
        alta: tareas.filter((t) => t.prioridad === "alta").length,
        media: tareas.filter((t) => t.prioridad === "media").length,
        baja: tareas.filter((t) => t.prioridad === "baja").length,
      };

      const estadisticas = {
        total: tareas.length,
        completadas: tareas.filter((t) => t.completada).length,
        pendientes: tareas.filter((t) => !t.completada).length,
        tareasPorPrioridad,
      };

      enviarJSON(response, estadisticas, 200);

      logger.log(`Obteniendo estadisticas`);
      return;
    }

    // GET /api/tareas/:id - Obtener tarea específica
    if (method === "GET" && pathname.startsWith("/api/tareas/")) {
      const id = parseInt(pathname.split("/")[3]);
      const tarea = tareas.find((t) => t.id === id);

      if (!tarea) {
        enviarJSON(response, { error: "Tarea no encontrada" }, 404);
        return;
      }

      enviarJSON(response, tarea);

      logger.log(`Obteniendo informacion de tarea con id ${id}`);
      return;
    }

    // POST /api/tareas - Crear nueva tarea
    if (method === "POST" && pathname === "/api/tareas") {
      const data = await obtenerCuerpo(request);

      // validacion apikey presente y válida
      if (!validadorApiKey(request)) {
        enviarJSON(response, { error: "Api Key inválida" }, 401);
        return;
      }

      // validacion
      const validacion = validadorTareas(data);

      if (!validacion.valido) {
        enviarJSON(
          response,
          { error: "Datos invalidos", errores: validacion.errores },
          400
        );
        return;
      }
      const nuevaTarea = {
        id: siguienteId++,
        titulo: data.titulo,
        descripcion: data.descripcion || "",
        completada: false,
        prioridad: data.prioridad || "media",
        fechaCreacion: new Date().toISOString(),
      };

      tareas.push(nuevaTarea);
      enviarJSON(response, nuevaTarea, 201);
      logger.log(`Tarea creada con id ${nuevaTarea.id}`);
      return;
    }

    // PUT /api/tareas/:id - Actualizar tarea
    if (method === "PUT" && pathname.startsWith("/api/tareas/")) {
      const id = parseInt(pathname.split("/")[3]);
      const data = await obtenerCuerpo(request);

      // validacion apikey presente y válida
      if (!validadorApiKey(request)) {
        enviarJSON(response, { error: "Api Key inválida" }, 401);
        logger.log("Error de válidacion de API KEY", "warn");
        return;
      }

      // validacion
      const validacion = validadorTareas(data);

      if (!validacion.valido) {
        enviarJSON(
          response,
          { error: "Datos invalidos", errores: validacion.errores },
          400
        );

        return;
      }

      const indice = tareas.findIndex((t) => t.id === id);
      if (indice === -1) {
        enviarJSON(response, { error: "Tarea no encontrada" }, 404);
        return;
      }

      // Actualizar solo los campos proporcionados
      const tareaActualizada = { ...tareas[indice], ...data };
      tareas[indice] = tareaActualizada;

      enviarJSON(response, tareaActualizada);
      logger.log(`Tarea actualizada con id ${id}`);
      return;
    }

    // DELETE /api/tareas/:id - Eliminar tarea
    if (method === "DELETE" && pathname.startsWith("/api/tareas/")) {
      const id = parseInt(pathname.split("/")[3]);
      const indice = tareas.findIndex((t) => t.id === id);

      if (indice === -1) {
        enviarJSON(response, { error: "Tarea no encontrada" }, 404);
        return;
      }

      const tareaEliminada = tareas.splice(indice, 1)[0];
      enviarJSON(response, {
        mensaje: "Tarea eliminada",
        tarea: tareaEliminada,
      });

      logger.log(`Tarea borrada con id ${id}`);
      return;
    }

    // GET / - Interfaz web
    if (method === "GET" && pathname === "/") {
      const html = `
        <!DOCTYPE html>
        <html lang="es">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>API de Tareas - Node.js</title>
          <style>
            body { font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; }
            .endpoint { background: #f5f5f5; padding: 10px; margin: 10px 0; border-radius: 5px; }
            .method { font-weight: bold; color: #007acc; }
            code { background: #e8e8e8; padding: 2px 4px; border-radius: 3px; }
            pre { background: #f8f8f8; padding: 10px; border-radius: 5px; overflow-x: auto; }
          </style>
        </head>
        <body>
          <h1>🚀 API de Gestión de Tareas</h1>
          <p>Servidor HTTP creado con Node.js puro</p>

          <h2>📋 Endpoints Disponibles</h2>

          <div class="endpoint">
            <span class="method">GET</span> <code>/api/tareas</code>
            <p>Listar todas las tareas. Parámetros opcionales: <code>completada</code>, <code>prioridad</code>, <code>q</code> (búsqueda)</p>
          </div>

          <div class="endpoint">
            <span class="method">GET</span> <code>/api/tareas/:id</code>
            <p>Obtener tarea específica por ID</p>
          </div>

          <div class="endpoint">
            <span class="method">POST</span> <code>/api/tareas</code>
            <p>Crear nueva tarea</p>
            <pre>{
  "titulo": "Mi nueva tarea",
  "descripcion": "Descripción opcional",
  "prioridad": "alta|media|baja"
}</pre>
          </div>

          <div class="endpoint">
            <span class="method">PUT</span> <code>/api/tareas/:id</code>
            <p>Actualizar tarea existente</p>
          </div>

          <div class="endpoint">
            <span class="method">DELETE</span> <code>/api/tareas/:id</code>
            <p>Eliminar tarea</p>
          </div>

          <h2>🧪 Ejemplos de Uso</h2>
          <h3>Listar tareas:</h3>
          <pre>curl http://localhost:3000/api/tareas</pre>

          <h3>Crear tarea:</h3>
          <pre>curl -X POST -H "Content-Type: application/json" \
  -d '{"titulo":"Aprender HTTP","descripcion":"Estudiar protocolos web"}' \
  http://localhost:3000/api/tareas</pre>

          <h3>Buscar tareas:</h3>
          <pre>curl "http://localhost:3000/api/tareas?q=aprender"</pre>

          <h3>Filtrar por estado:</h3>
          <pre>curl "http://localhost:3000/api/tareas?completada=false"</pre>

          <p><strong>Estado actual:</strong> ${tareas.length} tareas registradas</p>
        </body>
        </html>
      `;

      enviarHTML(response, html);
      return;
    }

    // 404 - Ruta no encontrada
    enviarJSON(
      response,
      {
        error: "Ruta no encontrada",
        metodo: method,
        ruta: pathname,
        disponibles: [
          "GET /",
          "GET /api/tareas",
          "POST /api/tareas",
          "GET /api/tareas/:id",
          "PUT /api/tareas/:id",
          "DELETE /api/tareas/:id",
        ],
      },
      404
    );
  } catch (error) {
    console.error("Error en el servidor:", error);
    logger.log(`Ha ocurrido un error en el servidor: ${error.message}`, "warn");
    enviarJSON(
      response,
      { error: "Error interno del servidor", detalle: error.message },
      500
    );
  }
});

servidor.listen(3000, () => {
  console.log("🚀 API REST de Tareas ejecutándose en http://localhost:3000");
  console.log("📖 Documentación en http://localhost:3000");
  console.log("🔧 Prueba los endpoints con curl o tu navegador");
  logger.log(`Servidor iniciado en puerto ${3000}`);
});

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\n👋 Cerrando servidor...");
  servidor.close(() => {
    console.log("✅ Servidor cerrado correctamente");
    logger.log("Servidor cerrado correctamente");
    process.exit(0);
  });
});
