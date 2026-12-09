export type OrderStatus =
  | "PLACED"
  | "PAID"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

export const ORDER_STATUSES: OrderStatus[] = [
  "PLACED",
  "PAID",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ["PAID", "CANCELLED"],
  PAID: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const TRANSITION_NOTES: Record<OrderStatus, string> = {
  PLACED: "Order placed from storefront",
  PAID: "Payment confirmed by staff",
  SHIPPED: "Order handed to carrier",
  DELIVERED: "Delivery confirmed by staff",
  CANCELLED: "Order cancelled - stock returned to inventory",
};

export function canTransition(from: string, to: string): boolean {
  const allowed = ORDER_TRANSITIONS[from as OrderStatus];
  return Boolean(allowed && allowed.includes(to as OrderStatus));
}

export function nextTransitions(from: string): OrderStatus[] {
  return ORDER_TRANSITIONS[from as OrderStatus] ?? [];
}
