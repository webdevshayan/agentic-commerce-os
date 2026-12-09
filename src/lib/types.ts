import type { OrderStatus } from "./transitions";

export type { OrderStatus };

export interface CategoryDTO {
  id: string;
  name: string;
  slug: string;
  productCount?: number;
}

export interface ProductDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  priceCents: number;
  costCents?: number;
  stock: number;
  leadTimeDays?: number;
  active?: boolean;
  unitsSold?: number;
  category: CategoryDTO;
}

export interface RecommendationDTO {
  id: string;
  name: string;
  slug: string;
  priceCents: number;
  categorySlug: string;
  coPurchaseCount: number;
}

export interface ProductDetailDTO {
  product: ProductDTO;
  recommendations: RecommendationDTO[];
}

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  priceCents: number;
  qty: number;
  stock: number;
  categorySlug: string;
}

export interface OrderItemDTO {
  id: string;
  productId: string;
  name: string;
  slug: string;
  qty: number;
  unitPriceCents: number;
}

export interface OrderEventDTO {
  id: string;
  status: OrderStatus;
  note: string | null;
  createdAt: string;
}

export interface OrderSummaryDTO {
  id: string;
  code: string;
  email: string;
  status: OrderStatus;
  shippingName: string;
  totalCents: number;
  itemCount: number;
  createdAt: string;
}

export interface OrderDetailDTO {
  id: string;
  code: string;
  email: string;
  status: OrderStatus;
  shippingName: string;
  shippingAddress: string;
  billingAddress: string | null;
  totalCents: number;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDTO[];
  events: OrderEventDTO[];
}

export interface CreateOrderPayload {
  email: string;
  name: string;
  shippingAddress: string;
  billingAddress?: string;
  items: { productId: string; qty: number }[];
}

export interface CreateOrderResult {
  order: {
    id: string;
    code: string;
    status: OrderStatus;
    totalCents: number;
  };
  fraudFlagged: boolean;
}

export interface DailyPointDTO {
  date: string;
  label: string;
  orders: number;
  revenueCents: number;
}

export interface BestSellerDTO {
  productId: string;
  name: string;
  slug: string;
  units: number;
  revenueCents: number;
}

export interface StatsDTO {
  totals: {
    orders: number;
    cancelledOrders: number;
    revenueCents: number;
    unitsSold: number;
    catalogSize: number;
    customerCount: number;
  };
  bestSellers: BestSellerDTO[];
  daily: DailyPointDTO[];
  generatedAt: string;
}

export interface LowStockItemDTO {
  id: string;
  name: string;
  slug: string;
  stock: number;
  reorderPoint: number;
  units14d: number;
  leadTimeDays: number;
}

export interface AdminOverviewDTO {
  revenue: {
    todayCents: number;
    weekCents: number;
    monthCents: number;
    ordersToday: number;
    ordersTotal: number;
  };
  byStatus: Record<string, number>;
  lowStock: LowStockItemDTO[];
  openRestockTasks: number;
  openFraudFlags: number;
  latestRuns: AgentRunDTO[];
  recentOrders: (OrderSummaryDTO & { customerName: string })[];
}

export interface AdminProductRow extends ProductDTO {
  leadTimeDays: number;
  active: boolean;
  costCents: number;
}

export interface CustomerRowDTO {
  id: string;
  name: string;
  email: string;
  orderCount: number;
  cancelledCount: number;
  ltvCents: number;
  lastOrderAt: string | null;
}

export interface AdminOrderRow {
  id: string;
  code: string;
  email: string;
  customerName: string;
  status: OrderStatus;
  totalCents: number;
  itemCount: number;
  createdAt: string;
}

export interface AgentDef {
  key: string;
  name: string;
  tagline: string;
  description: string;
  bullets: string[];
}

export interface AgentRunDTO {
  id: string;
  agent: string;
  input: string;
  output: string;
  createdAt: string;
}

export interface RestockTaskDTO {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  qty: number;
  status: string;
  reason: string;
  createdAt: string;
}

export interface FraudFlagDTO {
  id: string;
  orderId: string | null;
  orderCode: string | null;
  email: string;
  rule: string;
  detail: string;
  severity: string;
  status: string;
  createdAt: string;
}

export interface SupportMessageDTO {
  id: string;
  customerEmail: string;
  subject: string;
  body: string;
  priority: string;
  queue: string;
  createdAt: string;
}

export interface AdminAgentsData {
  agents: AgentDef[];
  runs: AgentRunDTO[];
  restockTasks: RestockTaskDTO[];
  fraudFlags: FraudFlagDTO[];
  supportMessages: SupportMessageDTO[];
}
