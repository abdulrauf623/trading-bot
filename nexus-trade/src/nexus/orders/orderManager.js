/**
 * Order Manager Module
 *
 * Manages composite orders (OCO and Bracket) across the trading system.
 * Tracks parent-child relationships and updates order status.
 */

import { OCOOrder, BracketOrder, OrderStatus } from './compositeOrders';

export class OrderManager {
  constructor() {
    this.compositeOrders = new Map();
    this.orderIdToComposite = new Map(); // Map order ID → composite order ID
  }

  /**
   * Submit OCO order
   *
   * @param {object} params - OCO parameters
   * @returns {string} OCO order ID
   */
  submitOCO(params, exchange) {
    const oco = new OCOOrder(params);
    oco.submit(exchange);

    this.compositeOrders.set(oco.id, oco);

    // Track relationships
    this.orderIdToComposite.set(oco.orderAId, oco.id);
    this.orderIdToComposite.set(oco.orderBId, oco.id);

    return oco.id;
  }

  /**
   * Submit Bracket order
   *
   * @param {object} params - Bracket parameters
   * @returns {string} Bracket order ID
   */
  submitBracket(params, exchange) {
    const bracket = new BracketOrder(params);
    bracket.submit(exchange);

    this.compositeOrders.set(bracket.id, bracket);

    // Track entry order relationship
    this.orderIdToComposite.set(bracket.entryOrderId, bracket.id);

    return bracket.id;
  }

  /**
   * Submit Bracket order with automatic stop/target calculation
   *
   * @param {object} params - Parameters
   * @param {string} params.symbol - Symbol
   * @param {number} params.qty - Quantity
   * @param {string} params.side - 'BUY' or 'SELL'
   * @param {number} params.entryPrice - Entry price
   * @param {number} params.stopLossPct - Stop loss percentage (e.g., 5 for 5%)
   * @param {number} params.takeProfitPct - Take profit percentage (e.g., 10 for 10%)
   * @returns {string} Bracket order ID
   */
  submitAutoBracket(params, exchange) {
    const { symbol, qty, side, entryPrice, stopLossPct, takeProfitPct } = params;

    const multiplier = side === 'BUY' ? 1 : -1;

    const stopPrice = entryPrice * (1 - (multiplier * stopLossPct / 100));
    const targetPrice = entryPrice * (1 + (multiplier * takeProfitPct / 100));

    return this.submitBracket(
      {
        symbol,
        qty,
        side,
        entry: { type: 'MARKET' },
        stopLoss: { stopPrice },
        takeProfit: { limitPrice: targetPrice },
      },
      exchange
    );
  }

  /**
   * Update all active composite orders
   *
   * Should be called after exchange.processOrders()
   */
  updateAll(exchange) {
    for (const [id, order] of this.compositeOrders.entries()) {
      if (order.status === OrderStatus.ACTIVE_ENTRY || order.status === OrderStatus.ACTIVE_EXIT) {
        order.updateStatus(exchange);

        // If bracket order just transitioned to ACTIVE_EXIT, track stop/target relationships
        if (order.type === 'BRACKET' && order.stopOrderId && order.targetOrderId) {
          if (!this.orderIdToComposite.has(order.stopOrderId)) {
            this.orderIdToComposite.set(order.stopOrderId, order.id);
            this.orderIdToComposite.set(order.targetOrderId, order.id);
          }
        }
      }
    }
  }

  /**
   * Cancel a composite order
   */
  cancelOrder(compositeOrderId, exchange) {
    const order = this.compositeOrders.get(compositeOrderId);
    if (!order) {
      throw new Error(`Composite order ${compositeOrderId} not found`);
    }

    order.cancel(exchange);
  }

  /**
   * Get composite order by ID
   */
  getOrder(compositeOrderId) {
    return this.compositeOrders.get(compositeOrderId);
  }

  /**
   * Get composite order for a child order ID
   */
  getCompositeForOrder(orderId) {
    const compositeId = this.orderIdToComposite.get(orderId);
    return compositeId ? this.compositeOrders.get(compositeId) : null;
  }

  /**
   * Get all orders with optional filter
   */
  getOrders(filter = {}) {
    const orders = Array.from(this.compositeOrders.values());

    if (filter.status) {
      return orders.filter(o => o.status === filter.status);
    }

    if (filter.type) {
      return orders.filter(o => o.type === filter.type);
    }

    if (filter.symbol) {
      return orders.filter(o => o.symbol === filter.symbol);
    }

    return orders;
  }

  /**
   * Get active orders (ACTIVE_ENTRY or ACTIVE_EXIT)
   */
  getActiveOrders() {
    return this.getOrders().filter(
      o => o.status === OrderStatus.ACTIVE_ENTRY || o.status === OrderStatus.ACTIVE_EXIT
    );
  }

  /**
   * Get filled orders
   */
  getFilledOrders() {
    return this.getOrders({ status: OrderStatus.FILLED });
  }

  /**
   * Calculate aggregate statistics
   */
  getStatistics() {
    const all = Array.from(this.compositeOrders.values());
    const brackets = all.filter(o => o.type === 'BRACKET');
    const ocos = all.filter(o => o.type === 'OCO');

    const filledBrackets = brackets.filter(o => o.status === OrderStatus.FILLED);
    const exitedViaStop = filledBrackets.filter(o => o.exitReason === 'STOP').length;
    const exitedViaTarget = filledBrackets.filter(o => o.exitReason === 'TARGET').length;

    // Calculate total P&L from filled brackets
    const totalPnL = filledBrackets.reduce((sum, order) => {
      const pnl = order.getPnL();
      return sum + (pnl?.pnl || 0);
    }, 0);

    return {
      total: all.length,
      brackets: {
        total: brackets.length,
        active: brackets.filter(
          o => o.status === OrderStatus.ACTIVE_ENTRY || o.status === OrderStatus.ACTIVE_EXIT
        ).length,
        filled: filledBrackets.length,
        exitedViaStop,
        exitedViaTarget,
        stopRate: filledBrackets.length > 0 ? exitedViaStop / filledBrackets.length : 0,
        totalPnL,
      },
      ocos: {
        total: ocos.length,
        active: ocos.filter(o => o.status === OrderStatus.ACTIVE_EXIT).length,
        filled: ocos.filter(o => o.status === OrderStatus.FILLED).length,
      },
    };
  }

  /**
   * Serialize state for persistence
   */
  serializeState() {
    const orders = Array.from(this.compositeOrders.values()).map(o => o.toJSON());
    const relationships = Array.from(this.orderIdToComposite.entries());

    return {
      orders,
      relationships,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Deserialize state from storage
   */
  deserializeState(state) {
    if (!state || !state.orders) {
      return;
    }

    // Restore orders
    for (const orderJson of state.orders) {
      let order;
      if (orderJson.type === 'OCO') {
        order = OCOOrder.fromJSON(orderJson);
      } else if (orderJson.type === 'BRACKET') {
        order = BracketOrder.fromJSON(orderJson);
      }

      if (order) {
        this.compositeOrders.set(order.id, order);
      }
    }

    // Restore relationships
    if (state.relationships) {
      for (const [orderId, compositeId] of state.relationships) {
        this.orderIdToComposite.set(orderId, compositeId);
      }
    }
  }

  /**
   * Clear all orders
   */
  clear() {
    this.compositeOrders.clear();
    this.orderIdToComposite.clear();
  }

  /**
   * Remove completed orders older than threshold
   *
   * @param {number} daysOld - Days threshold (default: 7)
   */
  cleanupOldOrders(daysOld = 7) {
    const threshold = Date.now() - daysOld * 24 * 60 * 60 * 1000;

    const toRemove = [];

    for (const [id, order] of this.compositeOrders.entries()) {
      const isCompleted =
        order.status === OrderStatus.FILLED || order.status === OrderStatus.CANCELLED;

      if (isCompleted) {
        const updatedAt = new Date(order.updatedAt).getTime();
        if (updatedAt < threshold) {
          toRemove.push(id);
        }
      }
    }

    // Remove old orders
    for (const id of toRemove) {
      const order = this.compositeOrders.get(id);

      // Remove relationships
      if (order.type === 'OCO') {
        this.orderIdToComposite.delete(order.orderAId);
        this.orderIdToComposite.delete(order.orderBId);
      } else if (order.type === 'BRACKET') {
        this.orderIdToComposite.delete(order.entryOrderId);
        if (order.stopOrderId) this.orderIdToComposite.delete(order.stopOrderId);
        if (order.targetOrderId) this.orderIdToComposite.delete(order.targetOrderId);
      }

      this.compositeOrders.delete(id);
    }

    return toRemove.length;
  }
}

// Singleton instance
let orderManagerInstance = null;

/**
 * Get global order manager instance
 */
export function getOrderManager() {
  if (!orderManagerInstance) {
    orderManagerInstance = new OrderManager();
  }
  return orderManagerInstance;
}

/**
 * Reset global order manager (for testing)
 */
export function resetOrderManager() {
  orderManagerInstance = null;
}
