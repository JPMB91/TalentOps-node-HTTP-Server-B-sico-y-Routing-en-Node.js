function esquemaValidadorTareas(data, esActualizacion = false) {
  const errores = [];

   if (!esActualizacion && !data.titulo) {
    errores.push("El titulo no puede quedar en blanco");
  }

  if (data.titulo && data.titulo.length > 100) {
    errores.push("El titulo no puede exceder 100 caracteres");
  }

  if (data.descripcion && data.descripcion.length > 300) {
    errores.push("Las descripciones no deben exceder los 300 caracteres");
  }

  if (data.prioridad && !["alta", "baja", "media"].includes(data.prioridad)) {
    errores.push("Prioridad debe ser marcada como baja, alta o media");
  }

  return {
    valido: errores.length === 0,
    errores,
  };
}

module.exports = esquemaValidadorTareas;
