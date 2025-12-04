# API de Gestión de Tareas

API REST básica para gestionar tareas, creada con Node.js puro.

## Endpoints

### Listar tareas
```
GET /api/tareas
```
Lista todas las tareas. Parámetros opcionales:
- `completada` - Filtrar por estado (true/false)
- `prioridad` - Filtrar por prioridad (alta/media/baja)
- `q` - Buscar en título y descripción

**Ejemplo:**
```bash
curl http://localhost:3000/api/tareas?prioridad=alta
```

### Obtener tarea específica
```
GET /api/tareas/:id
```

**Ejemplo:**
```bash
curl http://localhost:3000/api/tareas/1
```

### Crear tarea
```
POST /api/tareas
```
**Requiere API Key**

Body:
```json
{
  "titulo": "Mi tarea",
  "descripcion": "Descripción opcional",
  "prioridad": "alta"
}
```

**Ejemplo:**
```bash
curl -X POST http://localhost:3000/api/tareas \
  -H "Content-Type: application/json" \
  -H "x-api-key: apikeyusopermitido" \
  -d '{"titulo":"Aprender Node.js","prioridad":"alta"}'
```

### Actualizar tarea
```
PUT /api/tareas/:id
```
**Requiere API Key**

**Ejemplo:**
```bash
curl -X PUT http://localhost:3000/api/tareas/1 \
  -H "Content-Type: application/json" \
  -H "x-api-key: apikeyusopermitido" \
  -d '{"completada":true}'
```

### Eliminar tarea
```
DELETE /api/tareas/:id
```
**Requiere API Key**

**Ejemplo:**
```bash
curl -X DELETE http://localhost:3000/api/tareas/1 \
  -H "x-api-key: apikeyusopermitido"
```

## Autenticación

Todas las operaciones de escritura (POST, PUT, DELETE) requieren API Key en el header:
```
x-api-key: apikeyusopermitido
```

## Iniciar servidor
```bash
node api-tareas.js
```

Servidor disponible en: http://localhost:3000