/**
 * Composite Orders Module
 *
 * Implements advanced order types:
 * - OCO (One-Cancels-Other): Two orders where filling one cancels the other
 * - Bracket Orders: Entry order with attached stop-loss and take-profit
 */

/**
 * Order status enum
 */
export const OrderStatus = {
  PENDING: 'PENDING',
  ACTIVE_ENTRY: 'ACTIVE_ENTRY',
  ACTIVE_EXIT: 'ACTIVE_EXIT',
  FILLED: 'FILLED',
  CANCELLED: 'CANCELLED',
  REJECTED: 'REJECTED',
  PARTIALLY_FILLED: 'PARTIALLY_FILLED',
};

/**
 * OCO (One-Cancels-Other) Order
 *
 * Two orders where filling one automatically cancels the other.
 * Common use: Stop-loss and take-profit on an existing position.
 */
export class OCOOrder {
  constructor({ symbol, orderA, orderB }) {
    this.id = `OCO-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.type = 'OCO';
    this.symbol = symbol;
    this.status = OrderStatus.PENDING;

    this.orderA = orderA;
    this.orderB = orderB;

    this.orderAId = null;
    this.orderBId = null;

    this.filledOrder = null;
    this.cancelledOrder = null;

    this.createdAt = new Date().toISOString();
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Submit both orders to exchange
   */
  submit(exchange) {
    if (this.status !== OrderStatus.PENDING) {
      throw new Error(`OCO order ${this.id} is not in PENDING state`);
    }

    // Submit both orders
    this.orderAId = exchange.submitOrder({
      ...this.orderA,
      compositeOrderId: this.id,
      compositeType: 'OCO',
    });

    this.orderBId = exchange.submitOrder({
      ...this.orderB,
      compositeOrderId: this.id,
      compositeType: 'OCO',
    });

    this.status = OrderStatus.ACTIVE_EXIT;
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Check status and handle fill/cancel logic
   */
  updateStatus(exchange) {
    if (this.status !== OrderStatus.ACTIVE_EXIT) {
      return;
    }

    const orderAStatus = exchange.getOrderStatus(this.orderAId);
    const orderBStatus = exchange.getOrderStatus(this.orderBId);

    // Check if Order A filled
    if (orderAStatus === 'FILLED') {
      this.filledOrder = 'A';
      this.cancelledOrder = 'B';
      exchange.cancelOrder(this.orderBId);
      this.status = OrderStatus.FILLED;
      this.updatedAt = new Date().toISOString();
      return;
    }

    // Check if Order B filled
    if (orderBStatus === 'FILLED') {
      this.filledOrder = 'B';
      this.cancelledOrder = 'A';
      exchange.cancelOrder(this.orderAId);
      this.status = OrderStatus.FILLED;
      this.updatedAt = new Date().toISOString();
      return;
    }

    // Check if both cancelled/rejected
    if (
      (orderAStatus === 'CANCELLED' || orderAStatus === 'REJECTED') &&
      (orderBStatus === 'CANCELLED' || orderBStatus === 'REJECTED')
    ) {
      this.status = OrderStatus.CANCELLED;
      this.updatedAt = new Date().toISOString();
    }
  }

  /**
   * Cancel both orders
   */
  cancel(exchange) {
    if (this.orderAId) exchange.cancelOrder(this.orderAId);
    if (this.orderBId) exchange.cancelOrder(this.orderBId);
    this.status = OrderStatus.CANCELLED;
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Serialize for storage
   */
  toJSON() {
    return {
      id: this.id,
      type: this.type,
      symbol: this.symbol,
      status: this.status,
      orderA: this.orderA,
      orderB: this.orderB,
      orderAId: this.orderAId,
      orderBId: this.orderBId,
      filledOrder: this.filledOrder,
      cancelledOrder: this.cancelledOrder,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  /**
   * Deserialize from storage
   */
  static fromJSON(json) {
    const oco = new OCOOrder({
      symbol: json.symbol,
      orderA: json.orderA,
      orderB: json.orderB,
    });

    oco.id = json.id;
    oco.status = json.status;
    oco.orderAId = json.orderAId;
    oco.orderBId = json.orderBId;
    oco.filledOrder = json.filledOrder;
    oco.cancelledOrder = json.cancelledOrder;
    oco.createdAt = json.createdAt;
    oco.updatedAt = json.updatedAt;

    return oco;
  }
}

/**
 * Bracket Order
 *
 * Three-legged order: Entry + Stop-Loss + Take-Profit
 * When entry fills, submits stop and target as OCO
 */
export class BracketOrder {
  constructor({
    symbol,
    qty,
    side, // 'BUY' or 'SELL'
    entry, // { type: 'MARKET' | 'LIMIT', price?: number }
    stopLoss, // { stopPrice: number, limitPrice?: number }
    takeProfit, // { limitPrice: number }
  }) {
    this.id = `BRACKET-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.type = 'BRACKET';
    this.symbol = symbol;
    this.qty = qty;
    this.side = side;
    this.status = OrderStatus.PENDING;

    this.entry = entry;
    this.stopLoss = stopLoss;
    this.takeProfit = takeProfit;

    this.entryOrderId = null;
    this.stopOrderId = null;
    this.targetOrderId = null;
    this.ocoOrder = null;

    this.entryFillPrice = null;
    this.exitFillPrice = null;
    this.exitReason = null; // 'STOP' or 'TARGET'

    this.createdAt = new Date().toISOString();
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Submit entry order to exchange
   */
  submit(exchange) {
    if (this.status !== OrderStatus.PENDING) {
      throw new Error(`Bracket order ${this.id} is not in PENDING state`);
    }

    // Submit entry order
    const entryOrder = {
      symbol: this.symbol,
      side: this.side,
      qty: this.qty,
      type: this.entry.type,
      compositeOrderId: this.id,
      compositeType: 'BRACKET_ENTRY',
    };

    if (this.entry.type === 'LIMIT') {
      entryOrder.limitPrice = this.entry.price;
    }

    this.entryOrderId = exchange.submitOrder(entryOrder);
    this.status = OrderStatus.ACTIVE_ENTRY;
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Check status and handle entry fill → OCO submission
   */
  updateStatus(exchange) {
    // Entry phase: waiting for entry to fill
    if (this.status === OrderStatus.ACTIVE_ENTRY) {
      const entryStatus = exchange.getOrderStatus(this.entryOrderId);

      if (entryStatus === 'FILLED') {
        // Get fill price
        const entryFill = exchange.getOrderDetails(this.entryOrderId);
        this.entryFillPrice = entryFill?.fillPrice || this.entry.price;

        // Submit stop and target as OCO
        this._submitExitOrders(exchange);

        this.status = OrderStatus.ACTIVE_EXIT;
        this.updatedAt = new Date().toISOString();
      } else if (entryStatus === 'CANCELLED' || entryStatus === 'REJECTED') {
        this.status = OrderStatus.CANCELLED;
        this.updatedAt = new Date().toISOString();
      }
    }

    // Exit phase: waiting for stop or target to fill
    else if (this.status === OrderStatus.ACTIVE_EXIT) {
      if (this.ocoOrder) {
        this.ocoOrder.updateStatus(exchange);

        if (this.ocoOrder.status === OrderStatus.FILLED) {
          this.exitReason = this.ocoOrder.filledOrder === 'A' ? 'STOP' : 'TARGET';

          const exitOrderId =
            this.exitReason === 'STOP' ? this.stopOrderId : this.targetOrderId;
          const exitFill = exchange.getOrderDetails(exitOrderId);
          this.exitFillPrice = exitFill?.fillPrice;

          this.status = OrderStatus.FILLED;
          this.updatedAt = new Date().toISOString();
        }
      }
    }
  }

  /**
   * Submit stop-loss and take-profit as OCO
   */
  _submitExitOrders(exchange) {
    // Determine exit side (opposite of entry)
    const exitSide = this.side === 'BUY' ? 'SELL' : 'BUY';

    // Stop-loss order
    const stopOrder = {
      symbol: this.symbol,
      side: exitSide,
      qty: this.qty,
      type: 'STOP',
      stopPrice: this.stopLoss.stopPrice,
      limitPrice: this.stopLoss.limitPrice, // Optional limit price
    };

    // Take-profit order
    const targetOrder = {
      symbol: this.symbol,
      side: exitSide,
      qty: this.qty,
      type: 'LIMIT',
      limitPrice: this.takeProfit.limitPrice,
    };

    // Create OCO
    this.ocoOrder = new OCOOrder({
      symbol: this.symbol,
      orderA: stopOrder,
      orderB: targetOrder,
    });

    this.ocoOrder.submit(exchange);

    this.stopOrderId = this.ocoOrder.orderAId;
    this.targetOrderId = this.ocoOrder.orderBId;
  }

  /**
   * Cancel entire bracket
   */
  cancel(exchange) {
    if (this.entryOrderId && this.status === OrderStatus.ACTIVE_ENTRY) {
      exchange.cancelOrder(this.entryOrderId);
    }

    if (this.ocoOrder && this.status === OrderStatus.ACTIVE_EXIT) {
      this.ocoOrder.cancel(exchange);
    }

    this.status = OrderStatus.CANCELLED;
    this.updatedAt = new Date().toISOString();
  }

  /**
   * Calculate P&L (if filled)
   */
  getPnL() {
    if (this.status !== OrderStatus.FILLED) {
      return null;
    }

    const multiplier = this.side === 'BUY' ? 1 : -1;
    const pnl = multiplier * (this.exitFillPrice - this.entryFillPrice) * this.qty;
    const pnlPct = multiplier * (this.exitFillPrice / this.entryFillPrice - 1);

    return {
      pnl,
      pnlPct,
      entryPrice: this.entryFillPrice,
      exitPrice: this.exitFillPrice,
      exitReason: this.exitReason,
    };
  }

  /**
   * Calculate risk/reward ratio
   */
  getRiskRewardRatio() {
    const entryPrice = this.entry.price || this.entryFillPrice;
    if (!entryPrice) return null;

    const riskPerShare = Math.abs(entryPrice - this.stopLoss.stopPrice);
    const rewardPerShare = Math.abs(this.takeProfit.limitPrice - entryPrice);

    return rewardPerShare / riskPerShare;
  }

  /**
   * Serialize for storage
   */
  toJSON() {
    return {
      id: this.id,
      type: this.type,
      symbol: this.symbol,
      qty: this.qty,
      side: this.side,
      status: this.status,
      entry: this.entry,
      stopLoss: this.stopLoss,
      takeProfit: this.takeProfit,
      entryOrderId: this.entryOrderId,
      stopOrderId: this.stopOrderId,
      targetOrderId: this.targetOrderId,
      ocoOrder: this.ocoOrder?.toJSON(),
      entryFillPrice: this.entryFillPrice,
      exitFillPrice: this.exitFillPrice,
      exitReason: this.exitReason,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  /**
   * Deserialize from storage
   */
  static fromJSON(json) {
    const bracket = new BracketOrder({
      symbol: json.symbol,
      qty: json.qty,
      side: json.side,
      entry: json.entry,
      stopLoss: json.stopLoss,
      takeProfit: json.takeProfit,
    });

    bracket.id = json.id;
    bracket.status = json.status;
    bracket.entryOrderId = json.entryOrderId;
    bracket.stopOrderId = json.stopOrderId;
    bracket.targetOrderId = json.targetOrderId;
    bracket.entryFillPrice = json.entryFillPrice;
    bracket.exitFillPrice = json.exitFillPrice;
    bracket.exitReason = json.exitReason;
    bracket.createdAt = json.createdAt;
    bracket.updatedAt = json.updatedAt;

    if (json.ocoOrder) {
      bracket.ocoOrder = OCOOrder.fromJSON(json.ocoOrder);
    }

    return bracket;
  }
}
