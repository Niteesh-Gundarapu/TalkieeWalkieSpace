/**
 * EventEmitter - Central event bus and logging system
 * Handles application-level events, logging, and metrics
 */

class EventEmitter {
  constructor() {
    this.events = {};
    this.logs = [];
    this.metrics = {};
    this.maxLogs = 500;
    this.debugMode = localStorage.getItem('wt_debug') === 'true';
  }

  /**
   * Subscribe to events
   */
  on(event, handler) {
    if (!this.events[event]) {
      this.events[event] = [];
    }
    this.events[event].push(handler);
    
    // Return unsubscribe function
    return () => this.off(event, handler);
  }

  /**
   * Subscribe to event once
   */
  once(event, handler) {
    const wrapper = (...args) => {
      handler(...args);
      this.off(event, wrapper);
    };
    this.on(event, wrapper);
  }

  /**
   * Unsubscribe from event
   */
  off(event, handler) {
    if (!this.events[event]) return;
    this.events[event] = this.events[event].filter(h => h !== handler);
  }

  /**
   * Emit event to all listeners
   */
  emit(event, data) {
    if (!this.events[event]) return;
    this.events[event].forEach(handler => {
      try {
        handler(data);
      } catch (error) {
        this.error(`Error in event handler for "${event}"`, { error: error.message, data });
      }
    });
  }

  /**
   * Structured logging - DEBUG level
   */
  debug(message, context = {}) {
    if (this.debugMode) {
      console.debug(`[DEBUG] ${message}`, context);
      this._addLog('DEBUG', message, context);
    }
  }

  /**
   * Structured logging - INFO level
   */
  info(message, context = {}) {
    console.log(`[INFO] ${message}`, context);
    this._addLog('INFO', message, context);
  }

  /**
   * Structured logging - WARN level
   */
  warn(message, context = {}) {
    console.warn(`[WARN] ${message}`, context);
    this._addLog('WARN', message, context);
  }

  /**
   * Structured logging - ERROR level
   */
  error(message, context = {}) {
    console.error(`[ERROR] ${message}`, context);
    this._addLog('ERROR', message, context);
    this.emit('error', { message, context, timestamp: Date.now() });
  }

  /**
   * Track metrics
   */
  metric(name, value, context = {}) {
    if (!this.metrics[name]) {
      this.metrics[name] = [];
    }
    this.metrics[name].push({ value, timestamp: Date.now(), ...context });
    
    // Keep only last 1000 metrics per name
    if (this.metrics[name].length > 1000) {
      this.metrics[name] = this.metrics[name].slice(-1000);
    }

    this.emit('metric', { name, value, context });
  }

  /**
   * Start operation tracing
   */
  startTrace(operation, data = {}) {
    const traceId = `${operation}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const startTime = performance.now();
    
    this.debug(`[TRACE START] ${operation}`, { traceId, ...data });

    return {
      traceId,
      end: (data = {}) => {
        const duration = performance.now() - startTime;
        this.debug(`[TRACE END] ${operation}`, { traceId, duration, ...data });
        this.metric(`trace.${operation}`, duration, { traceId });
        return duration;
      },
      error: (error, data = {}) => {
        const duration = performance.now() - startTime;
        this.error(`[TRACE ERROR] ${operation}`, { traceId, duration, error: error.message, ...data });
        this.metric(`trace.${operation}.error`, duration, { traceId });
      }
    };
  }

  /**
   * Get all logs
   */
  getLogs() {
    return this.logs;
  }

  /**
   * Get metrics
   */
  getMetrics(name) {
    return name ? this.metrics[name] || [] : this.metrics;
  }

  /**
   * Clear all logs
   */
  clearLogs() {
    this.logs = [];
  }

  /**
   * Clear all metrics
   */
  clearMetrics() {
    this.metrics = {};
  }

  /**
   * Get diagnostic information
   */
  getDiagnostics() {
    return {
      timestamp: Date.now(),
      logsCount: this.logs.length,
      metricsCount: Object.keys(this.metrics).length,
      debugMode: this.debugMode,
      events: Object.keys(this.events).length,
      recentLogs: this.logs.slice(-20),
      metrics: this._aggregateMetrics()
    };
  }

  /**
   * Toggle debug mode
   */
  setDebugMode(enabled) {
    this.debugMode = enabled;
    localStorage.setItem('wt_debug', enabled.toString());
    this.info(`Debug mode ${enabled ? 'enabled' : 'disabled'}`);
  }

  // Private methods

  _addLog(level, message, context) {
    const log = {
      timestamp: Date.now(),
      level,
      message,
      context
    };
    this.logs.push(log);
    
    // Keep only last N logs
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(-this.maxLogs);
    }
  }

  _aggregateMetrics() {
    const aggregated = {};
    
    Object.entries(this.metrics).forEach(([name, values]) => {
      if (values.length === 0) return;
      
      const nums = values.map(v => v.value).filter(v => typeof v === 'number');
      if (nums.length === 0) return;

      aggregated[name] = {
        count: nums.length,
        min: Math.min(...nums),
        max: Math.max(...nums),
        avg: nums.reduce((a, b) => a + b, 0) / nums.length,
        latest: nums[nums.length - 1]
      };
    });

    return aggregated;
  }
}

// Singleton instance
const eventEmitter = new EventEmitter();

export default eventEmitter;
