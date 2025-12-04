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

      if (!validadorApiKey(request)) {
        enviarJSON(response, { error: "Api Key inválida" }, 401);
        logger.log("Error de válidacion de API KEY", "warn");
        return;
      }

      // Pasar true para indicar que es actualización
      const validacion = validadorTareas(data, true);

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
      <title>Gestor de Tareas</title>
      <style>
        body { 
          font-family: Arial, sans-serif; 
          max-width: 800px; 
          margin: 0 auto; 
          padding: 20px;
          background: #f5f5f5;
        }
        .container {
          background: white;
          padding: 20px;
          border-radius: 8px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        h1 { color: #333; }
        
        .form-group {
          margin-bottom: 15px;
        }
        
        label {
          display: block;
          margin-bottom: 5px;
          font-weight: bold;
        }
        
        input, textarea, select {
          width: 100%;
          padding: 8px;
          border: 1px solid #ddd;
          border-radius: 4px;
          box-sizing: border-box;
        }
        
        button {
          background: #007acc;
          color: white;
          padding: 10px 20px;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-size: 16px;
        }
        
        button:hover {
          background: #005a9e;
        }
        
        .tarea {
          background: #f9f9f9;
          padding: 15px;
          margin: 10px 0;
          border-radius: 4px;
          border-left: 4px solid #007acc;
        }
        
        .tarea.completada {
          opacity: 0.6;
          border-left-color: #28a745;
        }
        
        .tarea h3 {
          margin: 0 0 10px 0;
        }
        
        .tarea p {
          margin: 5px 0;
          color: #666;
        }
        
        .badge {
          display: inline-block;
          padding: 3px 8px;
          border-radius: 3px;
          font-size: 12px;
          font-weight: bold;
        }
        
        .badge.alta { background: #dc3545; color: white; }
        .badge.media { background: #ffc107; color: black; }
        .badge.baja { background: #28a745; color: white; }
        
        .acciones {
          margin-top: 10px;
        }
        
        .acciones button {
          margin-right: 5px;
          padding: 5px 10px;
          font-size: 14px;
        }
        
        .btn-completar { background: #28a745; }
        .btn-eliminar { background: #dc3545; }
        
        .error {
          background: #f8d7da;
          color: #721c24;
          padding: 10px;
          border-radius: 4px;
          margin: 10px 0;
        }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>📝 Gestor de Tareas</h1>
        
        <div id="error" class="error" style="display: none;"></div>
        
        <h2>Nueva Tarea</h2>
        <form id="formTarea">
          <div class="form-group">
            <label>Título:</label>
            <input type="text" id="titulo" required maxlength="100">
          </div>
          
          <div class="form-group">
            <label>Descripción:</label>
            <textarea id="descripcion" rows="3" maxlength="300"></textarea>
          </div>
          
          <div class="form-group">
            <label>Prioridad:</label>
            <select id="prioridad">
              <option value="baja">Baja</option>
              <option value="media" selected>Media</option>
              <option value="alta">Alta</option>
            </select>
          </div>
          
          <button type="submit">Crear Tarea</button>
        </form>
        
        <h2>Mis Tareas</h2>
        <div id="listaTareas">Cargando...</div>
      </div>
      
      <script>
        const API_KEY = "apikeyusopermitido";
        const API_URL = '/api/tareas';
        
        function mostrarError(mensaje) {
          const errorDiv = document.getElementById('error');
          errorDiv.textContent = mensaje;
          errorDiv.style.display = 'block';
          setTimeout(() => errorDiv.style.display = 'none', 5000);
        }
        
        async function cargarTareas() {
          try {
            const res = await fetch(API_URL);
            const data = await res.json();
            
            const listaTareas = document.getElementById('listaTareas');
            
            if (data.tareas.length === 0) {
              listaTareas.innerHTML = '<p>No hay tareas aún.</p>';
              return;
            }
            
            listaTareas.innerHTML = data.tareas.map(tarea => \`
              <div class="tarea \${tarea.completada ? 'completada' : ''}">
                <h3>\${tarea.titulo}</h3>
                <p>\${tarea.descripcion}</p>
                <span class="badge \${tarea.prioridad}">\${tarea.prioridad.toUpperCase()}</span>
                <div class="acciones">
                  \${!tarea.completada ? 
                    \`<button class="btn-completar" onclick="completarTarea(\${tarea.id})">✓ Completar</button>\` : 
                    '<span>✅ Completada</span>'
                  }
                  <button class="btn-eliminar" onclick="eliminarTarea(\${tarea.id})">🗑 Eliminar</button>
                </div>
              </div>

              
            \`).join('');
            
          } catch (error) {
            mostrarError('Error al cargar tareas');
          }
        }
        
        document.getElementById('formTarea').addEventListener('submit', async (e) => {
          e.preventDefault();
          
          const tarea = {
            titulo: document.getElementById('titulo').value,
            descripcion: document.getElementById('descripcion').value,
            prioridad: document.getElementById('prioridad').value
          };
          
          try {
            const res = await fetch(API_URL, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': API_KEY
              },
              body: JSON.stringify(tarea)
            });
            
            if (!res.ok) {
              const error = await res.json();
              mostrarError(error.errores?.join(', ') || error.error);
              return;
            }
            
            document.getElementById('formTarea').reset();
            cargarTareas();
          } catch (error) {
            mostrarError('Error al crear tarea');
          }
        });
        
        async function completarTarea(id) {
          try {
            const res = await fetch(\`\${API_URL}/\${id}\`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'x-api-key': API_KEY
              },
              body: JSON.stringify({ completada: true })
            });
            
            if (res.ok) cargarTareas();
          } catch (error) {
            mostrarError('Error al completar tarea', error.message);
          }
        }
        
        async function eliminarTarea(id) {
          if (!confirm('¿Eliminar esta tarea?')) return;
          
          try {
            const res = await fetch(\`\${API_URL}/\${id}\`, {
              method: 'DELETE',
              headers: {
                'x-api-key': API_KEY
              }
            });
            
            if (res.ok) cargarTareas();
          } catch (error) {
            mostrarError('Error al eliminar tarea');
          }
        }
        
        cargarTareas();
      </script>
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
