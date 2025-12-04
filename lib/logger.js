class Logger {
  constructor(nivel = "info") {
    this.nivel = nivel;
    this.mensajes = [];
  }

  log(mensaje, nivel = "info") {
    const entrada = {
      mensaje,
      nivel,
      timestamp: new Date(),
      pid: process.pid,
    };

    this.mensajes.push(entrada);

    // Solo mostrar si el nivel es apropiado
    if (this.nivelPrioridad(nivel) >= this.nivelPrioridad(this.nivel)) {
      console.log(
        `[${entrada.timestamp.toISOString()}] ${nivel.toUpperCase()}: ${mensaje}`
      );
    }
  }

  nivelPrioridad(nivel) {
    const prioridades = { error: 0, warn: 1, info: 2, debug: 3 };
    return prioridades[nivel] || 2;
  }

  obtenerHistorial() {
    return [...this.mensajes];
  }
}

const loggerSingleton = new Logger();
module.exports = loggerSingleton;

// Uso:
// const crearLogger = require('./logger');
// const logger = crearLogger({ nivel: 'debug', persistir: true });