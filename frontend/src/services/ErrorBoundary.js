/**
 * ErrorBoundary - Centralized error handling and recovery
 * Catches all application errors, logs them, attempts recovery,
 * and notifies UI
 */

import eventEmitter from './EventEmitter';
import stateManager from './StateManager';

class ErrorBoundary {
  constructor() {
    this.errorHandlers = new Map();
    this.recoveryStrategies = new Map();
    this.setupDefaultHandlers();
  }

  /**
   * Handle error
   */
  handle(error, context = {}) {
    const errorId = this._generateErrorId();
    const errorInfo = this._normalizeError(error);

    eventEmitter.error('Error caught by boundary', {
      errorId,
      name: errorInfo.name,
      message: errorInfo.message,
      ...context
    });

    // Add to state
    stateManager.addError(errorInfo.message, {
      ...context,
      stack: errorInfo.stack,
      errorId
    });

    // Find and execute handler
    const handler = this.errorHandlers.get(errorInfo.name) || 
                   this.errorHandlers.get('DEFAULT');

    if (handler) {
      handler(errorInfo, context);
    }

    // Attempt recovery if strategy exists
    const strategy = this.recoveryStrategies.get(errorInfo.name);
    if (strategy) {
      this._attemptRecovery(errorInfo, strategy, context);
    }

    eventEmitter.emit('error:handled', { errorId, ...errorInfo, context });

    return errorId;
  }

  /**
   * Register custom error handler
   */
  registerHandler(errorType, handler) {
    this.errorHandlers.set(errorType, handler);
    eventEmitter.debug('Error handler registered', { errorType });
  }

  /**
   * Register recovery strategy
   */
  registerRecoveryStrategy(errorType, strategy) {
    this.recoveryStrategies.set(errorType, strategy);
    eventEmitter.debug('Recovery strategy registered', { errorType });
  }

  /**
   * Setup global error listener
   */
  setupGlobalErrorListener() {
    window.addEventListener('error', (event) => {
      this.handle(event.error, {
        source: 'global',
        filename: event.filename,
        lineno: event.lineno
      });
    });

    window.addEventListener('unhandledrejection', (event) => {
      this.handle(event.reason, {
        source: 'unhandledPromise'
      });
    });

    eventEmitter.info('Global error listeners installed');
  }

  // Private methods

  _normalizeError(error) {
    if (typeof error === 'string') {
      return {
        name: 'Error',
        message: error,
        stack: null
      };
    }

    if (error instanceof Error) {
      return {
        name: error.name,
        message: error.message,
        stack: error.stack
      };
    }

    return {
      name: 'UnknownError',
      message: String(error),
      stack: null
    };
  }

  _generateErrorId() {
    return `err-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  _attemptRecovery(error, strategy, context) {
    try {
      eventEmitter.debug('Attempting recovery', { 
        errorType: error.name, 
        strategy: strategy.name 
      });

      if (typeof strategy === 'function') {
        strategy(error, context);
      }

    } catch (recoveryError) {
      eventEmitter.error('Recovery failed', { 
        originalError: error.message,
        recoveryError: recoveryError.message 
      });
    }
  }

  setupDefaultHandlers() {
    // Permission error
    this.registerHandler('NotAllowedError', (error, context) => {
      stateManager.addNotification({
        message: 'Permission denied: ' + error.message,
        type: 'warning'
      });
    });

    // Network errors
    this.registerHandler('NetworkError', (error, context) => {
      stateManager.addNotification({
        message: 'Network error - attempting to reconnect',
        type: 'warning'
      });
    });

    // Timeout errors
    this.registerHandler('TimeoutError', (error, context) => {
      stateManager.addNotification({
        message: 'Operation timed out',
        type: 'warning'
      });
    });

    // Default handler
    this.registerHandler('DEFAULT', (error, context) => {
      stateManager.addNotification({
        message: 'An error occurred',
        type: 'error'
      });
    });

    // Microphone permission recovery
    this.registerRecoveryStrategy('NotAllowedError', (error) => {
      if (error.message.includes('microphone') || error.message.includes('audio')) {
        eventEmitter.emit('audio:request-permission');
      }
    });

    // Network disconnection recovery
    this.registerRecoveryStrategy('NetworkError', (error) => {
      eventEmitter.emit('socket:reconnect');
    });

    // ICE failure recovery
    this.registerRecoveryStrategy('ICEError', (error) => {
      eventEmitter.emit('webrtc:restart');
    });
  }
}

// Singleton instance
const errorBoundary = new ErrorBoundary();

// Setup global error listeners
errorBoundary.setupGlobalErrorListener();

export default errorBoundary;
