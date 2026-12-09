/**
 * Deterministic seed for Agentic Commerce OS.
 *
 * Creates: 4 categories, 18 products, 25 customers, ~330 orders spread over
 * the last 30 days (with co-purchase bundles and two seeded fraud patterns),
 * 20 support messages, and a first set of real agent runs (which also produce
 * restock tasks, fraud flags and routed support messages).
 *
 * Run with: npm run db:seed
 */
import { db } from "../src/lib/db";
import { runPricingAgent } from "../src/lib/agents/pricing";
import { runRestockAgent } from "../src/lib/agents/restock";
import { runSupportTriageAgent } from "../src/lib/agents/support";
import { runRecommendAgent } from "../src/lib/agents/recommend";
import { runFraudWatchAgent } from "../src/lib/agents/fraud";
import type { OrderStatus } from "../src/lib/transitions";

// ---------------------------------------------------------------------------
// Deterministic RNG (mulberry32) so every seed run produces the same data.
// ---------------------------------------------------------------------------
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261209);
const randInt = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const chance = (p: number) => rand() < p;
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
function weightedPick<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function atDayHour(daysAgo: number, hour: number, minute?: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute ?? randInt(0, 59), randInt(0, 59), 0);
  return d;
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------
const CATEGORIES = [
  { name: "Audio", slug: "audio" },
  { name: "Wearables", slug: "wearables" },
  { name: "Workspace", slug: "workspace" },
  { name: "Power & Cables", slug: "power-cables" },
];

interface SeedProduct {
  name: string;
  slug: string;
  categorySlug: string;
  description: string;
  priceCents: number;
  costCents: number;
  stock: number;
  leadTimeDays: number;
  weight: number;
}

const PRODUCTS: SeedProduct[] = [
  { name: "Aria Wireless Headphones", slug: "aria-wireless-headphones", categorySlug: "audio", description: "Over-ear ANC headphones with a 40-hour battery, multipoint pairing and a foldable travel hinge.", priceCents: 12900, costCents: 5800, stock: 42, leadTimeDays: 7, weight: 6 },
  { name: "Pulse Mini Speaker", slug: "pulse-mini-speaker", categorySlug: "audio", description: "Pocket Bluetooth speaker with IPX7 water resistance and 12 hours of playtime.", priceCents: 4900, costCents: 2200, stock: 120, leadTimeDays: 5, weight: 5 },
  { name: "Studio Desk Microphone", slug: "studio-desk-microphone", categorySlug: "audio", description: "Cardioid USB-C condenser microphone with zero-latency monitoring and a shock mount.", priceCents: 14900, costCents: 6400, stock: 18, leadTimeDays: 10, weight: 3 },
  { name: "Terra Over-Ear Studio Headset", slug: "terra-over-ear-studio-headset", categorySlug: "audio", description: "Closed-back reference headset tuned for flat mixing and long studio sessions.", priceCents: 19900, costCents: 8800, stock: 9, leadTimeDays: 12, weight: 2 },
  { name: "Nova Fit Band", slug: "nova-fit-band", categorySlug: "wearables", description: "Slim fitness band with heart-rate tracking, sleep staging and a 14-day battery.", priceCents: 6900, costCents: 2700, stock: 75, leadTimeDays: 6, weight: 4 },
  { name: "Pulse Watch SE", slug: "pulse-watch-se", categorySlug: "wearables", description: "Everyday smartwatch with GPS, automatic workout detection and a bright 1.8-inch AMOLED display.", priceCents: 21900, costCents: 9500, stock: 31, leadTimeDays: 8, weight: 3 },
  { name: "Halo Sleep Ring", slug: "halo-sleep-ring", categorySlug: "wearables", description: "Ceramic sleep ring that scores your night and wakes you at the lightest sleep phase.", priceCents: 18900, costCents: 7800, stock: 6, leadTimeDays: 14, weight: 2 },
  { name: "Trail GPS Watch", slug: "trail-gps-watch", categorySlug: "wearables", description: "Rugged multisport GPS watch with onboard maps, sapphire glass and a 36-hour battery.", priceCents: 24900, costCents: 11000, stock: 22, leadTimeDays: 10, weight: 2 },
  { name: "Lift Laptop Stand", slug: "lift-laptop-stand", categorySlug: "workspace", description: "Aluminum laptop riser with two height settings and an open design for cooling airflow.", priceCents: 4500, costCents: 1800, stock: 96, leadTimeDays: 4, weight: 6 },
  { name: "Keystroke Mech Keyboard", slug: "keystroke-mech-keyboard", categorySlug: "workspace", description: "75% hot-swappable mechanical keyboard with a gasket mount and tactile brown switches.", priceCents: 10900, costCents: 4600, stock: 54, leadTimeDays: 9, weight: 5 },
  { name: "Glide Wireless Mouse", slug: "glide-wireless-mouse", categorySlug: "workspace", description: "Silent-click wireless mouse with a 4000 DPI sensor and 18 months of battery life.", priceCents: 3500, costCents: 1200, stock: 140, leadTimeDays: 5, weight: 6 },
  { name: "Beam Desk Lamp", slug: "beam-desk-lamp", categorySlug: "workspace", description: "Asymmetric-bar desk lamp with tunable white light and an integrated USB-C charging port.", priceCents: 5900, costCents: 2100, stock: 64, leadTimeDays: 6, weight: 3 },
  { name: "Anchor Monitor Arm", slug: "anchor-monitor-arm", categorySlug: "workspace", description: "Gas-spring single monitor arm for 17-34 inch panels with clean cable routing.", priceCents: 8900, costCents: 3300, stock: 11, leadTimeDays: 11, weight: 3 },
  { name: "Flow USB-C Dock", slug: "flow-usb-c-dock", categorySlug: "workspace", description: "11-in-1 USB-C dock with dual HDMI outputs, 100W passthrough charging and gigabit ethernet.", priceCents: 9900, costCents: 4100, stock: 28, leadTimeDays: 8, weight: 4 },
  { name: "Volt 65W GaN Charger", slug: "volt-65w-gan-charger", categorySlug: "power-cables", description: "Pocket-size 65W GaN charger with two USB-C ports and a folding wall plug.", priceCents: 4200, costCents: 1600, stock: 8, leadTimeDays: 5, weight: 5 },
  { name: "Loop Braided Cable Set", slug: "loop-braided-cable-set", categorySlug: "power-cables", description: "Three-pack of 2m braided USB-C cables rated for 240W charging and 25,000 bends.", priceCents: 1900, costCents: 700, stock: 210, leadTimeDays: 4, weight: 6 },
  { name: "Shield Laptop Sleeve 14\"", slug: "shield-laptop-sleeve-14", categorySlug: "power-cables", description: "Water-repellent 14-inch laptop sleeve with corner-guard lining and a front accessory pocket.", priceCents: 2900, costCents: 900, stock: 88, leadTimeDays: 6, weight: 4 },
  { name: "Drift Travel Organizer", slug: "drift-travel-organizer", categorySlug: "power-cables", description: "Zippered tech pouch with elastic loops, cable channels and a magnetic quick-access pocket.", priceCents: 3400, costCents: 1100, stock: 47, leadTimeDays: 7, weight: 2 },
];

// Products that are frequently bought together - the co-purchase signal.
const BUNDLES: string[][] = [
  ["lift-laptop-stand", "keystroke-mech-keyboard", "glide-wireless-mouse"],
  ["aria-wireless-headphones", "loop-braided-cable-set"],
  ["flow-usb-c-dock", "volt-65w-gan-charger", "loop-braided-cable-set"],
  ["beam-desk-lamp", "anchor-monitor-arm", "lift-laptop-stand"],
  ["studio-desk-microphone", "terra-over-ear-studio-headset"],
  ["shield-laptop-sleeve-14", "drift-travel-organizer", "volt-65w-gan-charger"],
  ["pulse-mini-speaker", "loop-braided-cable-set"],
  ["nova-fit-band", "halo-sleep-ring"],
];

// ---------------------------------------------------------------------------
// Customers
// ---------------------------------------------------------------------------
const CUSTOMERS: { name: string; email: string; address: string }[] = [
  { name: "Ava Thompson", email: "ava.thompson@example.com", address: "42 Maple Court, Portland, OR 97205" },
  { name: "Noah Patel", email: "noah.patel@example.com", address: "118 Birchwood Ave, Austin, TX 78702" },
  { name: "Mia Rodriguez", email: "mia.rodriguez@example.com", address: "7 Harbor Lane, Denver, CO 80206" },
  { name: "Liam Chen", email: "liam.chen@example.com", address: "2305 Willow Street, Seattle, WA 98103" },
  { name: "Sofia Novak", email: "sofia.novak@example.com", address: "16 Orchard Road, Madison, WI 53703" },
  { name: "Ethan Brooks", email: "ethan.brooks@example.com", address: "910 Granite Falls Dr, Raleigh, NC 27604" },
  { name: "Isla Fontaine", email: "isla.fontaine@example.com", address: "33 Juniper Way, Boulder, CO 80302" },
  { name: "Marcus Webb", email: "marcus.webb@example.com", address: "128 Alder Street, Chicago, IL 60622" },
  { name: "Priya Sharma", email: "priya.sharma@example.com", address: "74 Cypress Bend, San Jose, CA 95112" },
  { name: "Lucas Meyer", email: "lucas.meyer@example.com", address: "5 Ember Court, Columbus, OH 43215" },
  { name: "Zara Ahmed", email: "zara.ahmed@example.com", address: "642 Larkspur Lane, Minneapolis, MN 55404" },
  { name: "Owen Walsh", email: "owen.walsh@example.com", address: "27 Foxglove Terrace, Phoenix, AZ 85004" },
  { name: "Nora Kim", email: "nora.kim@example.com", address: "390 Sycamore Ave, Brooklyn, NY 11211" },
  { name: "Felix Wagner", email: "felix.wagner@example.com", address: "81 Brickyard Path, Detroit, MI 48201" },
  { name: "Luna Moretti", email: "luna.moretti@example.com", address: "558 Windmere Rd, Nashville, TN 37203" },
  { name: "Jonah Reed", email: "jonah.reed@example.com", address: "12 Copperfield Ct, Sacramento, CA 95814" },
  { name: "Elif Demir", email: "elif.demir@example.com", address: "301 Sagebrush Dr, Tucson, AZ 85701" },
  { name: "Oscar Lindqvist", email: "oscar.lindqvist@example.com", address: "19 Ironwood St, Pittsburgh, PA 15222" },
  { name: "Ruby Sanders", email: "ruby.sanders@example.com", address: "702 Bluebonnet Trl, Fort Worth, TX 76102" },
  { name: "Diego Alvarez", email: "diego.alvarez@example.com", address: "46 Redwood Ave, Los Angeles, CA 90012" },
  { name: "Tess Vermeer", email: "tess.vermeer@example.com", address: "233 Meadowbrook Rd, Kansas City, MO 64106" },
  { name: "Hana Sato", email: "hana.sato@example.com", address: "68 Fjordgate Loop, Salt Lake City, UT 84101" },
  { name: "Cole Bennett", email: "cole.bennett@example.com", address: "305 Harvest Moon Ct, Atlanta, GA 30303" },
  { name: "Vanessa Rush", email: "vanessa.rush@example.com", address: "4 Falcon Ridge Dr, Newark, NJ 07102" },
  { name: "Kendra Morton", email: "kendra.morton@example.com", address: "12 Cedar Lane, Portland, OR 97205" },
];

// ---------------------------------------------------------------------------
// Support messages
// ---------------------------------------------------------------------------
const SUPPORT_MESSAGES: { email: string; subject: string; body: string; daysAgo: number; hour: number }[] = [
  { email: "ava.thompson@example.com", subject: "Where is my order ORD-10042?", body: "I placed my order six days ago and the tracking page still says label created. Where is my package?", daysAgo: 2, hour: 9 },
  { email: "noah.patel@example.com", subject: "Package arrived damaged", body: "The delivery box was crushed and the speaker cabinet has a cracked corner. This arrived damaged and I need a fix.", daysAgo: 1, hour: 14 },
  { email: "mia.rodriguez@example.com", subject: "Refund request", body: "I would like to refund the last order, the color does not match my desk setup. Please process a refund.", daysAgo: 4, hour: 11 },
  { email: "liam.chen@example.com", subject: "Urgent: charged twice", body: "Urgent - my card was charged twice for the same order this morning. Please reverse the duplicate payment now.", daysAgo: 1, hour: 8 },
  { email: "sofia.novak@example.com", subject: "Password reset", body: "I cannot sign in and the password reset email never arrives. How do I reset my password?", daysAgo: 3, hour: 16 },
  { email: "ethan.brooks@example.com", subject: "Warranty question", body: "Do the Aria headphones come with a warranty? One earcup creaks after two weeks of use.", daysAgo: 6, hour: 10 },
  { email: "isla.fontaine@example.com", subject: "Tracking not updating", body: "The tracking number has not updated in five days and the carrier shows no scans. Is my delivery late?", daysAgo: 2, hour: 15 },
  { email: "marcus.webb@example.com", subject: "Cancel my order", body: "I want to cancel my order from yesterday, I ordered the wrong size. Please cancel before it ships.", daysAgo: 1, hour: 12 },
  { email: "priya.sharma@example.com", subject: "Invoice for company purchase", body: "Could you send a VAT invoice for last week's order? Our finance team needs the invoice for filing.", daysAgo: 5, hour: 13 },
  { email: "lucas.meyer@example.com", subject: "Broken key on keyboard", body: "The keyboard arrived with a broken spacebar switch. It is broken out of the box, please replace it.", daysAgo: 2, hour: 9 },
  { email: "zara.ahmed@example.com", subject: "Discount code not applying", body: "The discount code from your newsletter is not applying at checkout. It says the coupon is invalid.", daysAgo: 3, hour: 17 },
  { email: "owen.walsh@example.com", subject: "Change shipping address", body: "I move apartments this week - can I change the shipping address on my open order?", daysAgo: 4, hour: 10 },
  { email: "nora.kim@example.com", subject: "Band will not sync", body: "The Nova band will not sync with the app since yesterday, battery was fine. Sync is stuck at 0 percent.", daysAgo: 5, hour: 12 },
  { email: "felix.wagner@example.com", subject: "Login loop on your site", body: "I get stuck in a login loop when I try to view my orders. Login works in another browser though.", daysAgo: 2, hour: 18 },
  { email: "luna.moretti@example.com", subject: "This is unacceptable", body: "Three weeks and still no delivery. This is unacceptable, I need the order or my money back immediately.", daysAgo: 1, hour: 10 },
  { email: "jonah.reed@example.com", subject: "Do you ship to Canada?", body: "Do you ship to Canada, and if so how long does delivery usually take across the border?", daysAgo: 7, hour: 11 },
  { email: "elif.demir@example.com", subject: "Wrong item received", body: "I ordered the Glide mouse but received the Beam lamp. The item in the box is completely wrong.", daysAgo: 3, hour: 14 },
  { email: "oscar.lindqvist@example.com", subject: "Payment declined but money left account", body: "My payment was declined on checkout but the money still left my account. What happened to the charge?", daysAgo: 4, hour: 9 },
  { email: "ruby.sanders@example.com", subject: "Gift wrap option?", body: "Is there a gift wrap option for orders? I want to send the organizer as a birthday present.", daysAgo: 6, hour: 15 },
  { email: "hana.sato@example.com", subject: "Battery drains in a day", body: "The ring battery drains in a single day instead of a week. I think the unit is defective.", daysAgo: 2, hour: 13 },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const productBySlug = new Map(PRODUCTS.map((p) => [p.slug, p]));

interface PickedItem {
  slug: string;
  qty: number;
}

function pickBundleItems(): PickedItem[] {
  const bundle = pick(BUNDLES);
  const count = randInt(2, bundle.length);
  const shuffled = [...bundle].sort(() => rand() - 0.5).slice(0, count);
  return shuffled.map((slug) => ({ slug, qty: chance(0.85) ? 1 : 2 }));
}

function pickRandomItems(): PickedItem[] {
  const weights = PRODUCTS.map((p) => p.weight);
  const first = weightedPick(PRODUCTS, weights);
  const items: PickedItem[] = [{ slug: first.slug, qty: chance(0.85) ? 1 : 2 }];
  if (chance(0.35)) {
    const second = weightedPick(PRODUCTS, weights);
    if (second.slug !== first.slug) {
      items.push({ slug: second.slug, qty: chance(0.9) ? 1 : 2 });
    }
  }
  return items;
}

function statusForDay(dayOffset: number): OrderStatus {
  const r = rand();
  if (dayOffset >= 6) {
    if (r < 0.6) return "DELIVERED";
    if (r < 0.72) return "SHIPPED";
    if (r < 0.82) return "PAID";
    if (r < 0.87) return "PLACED";
    return "CANCELLED";
  }
  if (dayOffset >= 3) {
    if (r < 0.38) return "SHIPPED";
    if (r < 0.56) return "PAID";
    if (r < 0.72) return "PLACED";
    return "CANCELLED";
  }
  if (dayOffset >= 1) {
    if (r < 0.45) return "PAID";
    if (r < 0.7) return "PLACED";
    return "CANCELLED";
  }
  return r < 0.75 ? "PLACED" : "CANCELLED";
}

interface SeedEvent {
  status: OrderStatus;
  note: string;
  createdAt: Date;
}

function eventsFor(status: OrderStatus, placedAt: Date): SeedEvent[] {
  const events: SeedEvent[] = [
    { status: "PLACED", note: "Order placed from storefront", createdAt: placedAt },
  ];
  const later = (hours: number) => new Date(placedAt.getTime() + hours * 3600 * 1000);

  if (status === "CANCELLED") {
    events.push({ status: "CANCELLED", note: "Order cancelled by customer", createdAt: later(randInt(2, 30)) });
    return events;
  }
  if (status === "PAID" || status === "SHIPPED" || status === "DELIVERED") {
    events.push({ status: "PAID", note: "Payment captured", createdAt: later(randInt(1, 8)) });
  }
  if (status === "SHIPPED" || status === "DELIVERED") {
    events.push({ status: "SHIPPED", note: "Handed to carrier", createdAt: later(randInt(20, 50)) });
  }
  if (status === "DELIVERED") {
    events.push({ status: "DELIVERED", note: "Delivered to customer", createdAt: later(randInt(64, 126)) });
  }
  return events;
}

interface SeedOrderInput {
  customer: { name: string; email: string; address: string };
  items: PickedItem[];
  status: OrderStatus;
  placedAt: Date;
  code: string;
  billingAddress?: string;
}

async function createSeedOrder(input: SeedOrderInput): Promise<number> {
  const resolved = input.items
    .map((item) => {
      const product = productBySlug.get(item.slug);
      return product ? { product, qty: item.qty } : null;
    })
    .filter((v): v is { product: SeedProduct; qty: number } => v !== null);

  const totalCents = resolved.reduce((sum, r) => sum + r.product.priceCents * r.qty, 0);
  const events = eventsFor(input.status, input.placedAt);
  const updatedAt = events[events.length - 1].createdAt;

  await db.order.create({
    data: {
      code: input.code,
      customer: { connect: { email: input.customer.email } },
      email: input.customer.email,
      status: input.status,
      shippingName: input.customer.name,
      shippingAddress: input.customer.address,
      billingAddress: input.billingAddress ?? null,
      totalCents,
      createdAt: input.placedAt,
      updatedAt,
      items: {
        create: resolved.map((r) => ({
          productId: productIdCache.get(r.product.slug)!,
          qty: r.qty,
          unitPriceCents: r.product.priceCents,
        })),
      },
      events: { create: events },
    },
  });
  return totalCents;
}

const productIdCache = new Map<string, string>();

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  console.log("Seeding Agentic Commerce OS...");
  const startedAt = Date.now();

  // 1. Clean slate (respecting foreign keys).
  await db.fraudFlag.deleteMany();
  await db.orderEvent.deleteMany();
  await db.orderItem.deleteMany();
  await db.restockTask.deleteMany();
  await db.supportMessage.deleteMany();
  await db.agentRun.deleteMany();
  await db.order.deleteMany();
  await db.product.deleteMany();
  await db.customer.deleteMany();
  await db.category.deleteMany();

  // 2. Categories and products.
  for (const c of CATEGORIES) {
    await db.category.create({ data: c });
  }
  for (const p of PRODUCTS) {
    const category = await db.category.findUniqueOrThrow({ where: { slug: p.categorySlug } });
    const created = await db.product.create({
      data: {
        name: p.name,
        slug: p.slug,
        description: p.description,
        categoryId: category.id,
        priceCents: p.priceCents,
        costCents: p.costCents,
        stock: p.stock,
        leadTimeDays: p.leadTimeDays,
        active: true,
      },
    });
    productIdCache.set(p.slug, created.id);
  }
  console.log(`  categories: ${CATEGORIES.length}, products: ${PRODUCTS.length}`);

  // 3. Customers.
  for (const c of CUSTOMERS) {
    await db.customer.create({ data: { name: c.name, email: c.email } });
  }
  console.log(`  customers: ${CUSTOMERS.length}`);

  // 4. Orders over the last 30 days (regular customers only; fraud patterns are added below).
  const regularCustomers = CUSTOMERS.slice(0, 23);
  const ORDER_COUNT = 320;
  let orderCounter = 0;
  const currentHour = new Date().getHours();
  const maxHourToday = Math.max(0, currentHour - 1);
  let revenueTotal = 0;

  for (let i = 0; i < ORDER_COUNT; i++) {
    orderCounter += 1;
    const dayOffset = randInt(0, 29);
    const status = statusForDay(dayOffset);
    const hour =
      dayOffset === 0
        ? randInt(0, maxHourToday)
        : status === "PAID" || status === "SHIPPED" || status === "DELIVERED"
          ? randInt(7, 11)
          : randInt(8, 22);

    revenueTotal += await createSeedOrder({
      customer: pick(regularCustomers),
      items: chance(0.5) ? pickBundleItems() : pickRandomItems(),
      status,
      placedAt: atDayHour(dayOffset, hour),
      code: `ORD-${10000 + orderCounter}`,
    });
  }

  // 5. Seeded fraud pattern A: burst velocity (6 orders, same day, high units).
  const vanessa = CUSTOMERS.find((c) => c.email === "vanessa.rush@example.com")!;
  for (let i = 0; i < 6; i++) {
    orderCounter += 1;
    revenueTotal += await createSeedOrder({
      customer: vanessa,
      items: [
        { slug: "pulse-watch-se", qty: randInt(3, 4) },
        { slug: "trail-gps-watch", qty: randInt(1, 2) },
        ...(chance(0.5) ? [{ slug: "volt-65w-gan-charger", qty: 1 }] : []),
      ],
      status: i % 2 === 0 ? "PAID" : "PLACED",
      placedAt: atDayHour(1, 9 + Math.floor(i / 2), randInt(0, 55)),
      code: `ORD-${10000 + orderCounter}`,
    });
  }

  // 6. Seeded fraud pattern B: shipping/billing address mismatch.
  const kendra = CUSTOMERS.find((c) => c.email === "kendra.morton@example.com")!;
  revenueTotal += await createSeedOrder({
    customer: kendra,
    items: [
      { slug: "keystroke-mech-keyboard", qty: 1 },
      { slug: "flow-usb-c-dock", qty: 1 },
    ],
    status: "PAID",
    placedAt: atDayHour(6, 10),
    code: `ORD-${10000 + (orderCounter += 1)}`,
    billingAddress: "88 Harbor Ave, Austin, TX 78701",
  });
  revenueTotal += await createSeedOrder({
    customer: kendra,
    items: [{ slug: "aria-wireless-headphones", qty: 2 }],
    status: "SHIPPED",
    placedAt: atDayHour(3, 11),
    code: `ORD-${10000 + (orderCounter += 1)}`,
    billingAddress: "88 Harbor Ave, Austin, TX 78701",
  });

  const orderCount = await db.order.count();
  console.log(`  orders: ${orderCount} (spread over 30 days, revenue $${(revenueTotal / 100).toFixed(2)})`);

  // 7. Support messages.
  for (const m of SUPPORT_MESSAGES) {
    await db.supportMessage.create({
      data: {
        customerEmail: m.email,
        subject: m.subject,
        body: m.body,
        createdAt: atDayHour(m.daysAgo, m.hour),
      },
    });
  }
  console.log(`  support messages: ${SUPPORT_MESSAGES.length}`);

  // 8. First real agent runs - this also routes support messages, opens
  //    restock tasks and files fraud flags for the seeded patterns.
  const runs: { agent: string; output: unknown }[] = [];
  runs.push({ agent: "pricing-agent", output: await runPricingAgent() });
  runs.push({ agent: "restock-agent", output: await runRestockAgent() });
  runs.push({ agent: "support-triage", output: await runSupportTriageAgent() });
  runs.push({ agent: "recommend-agent", output: await runRecommendAgent() });
  runs.push({ agent: "fraud-watch", output: await runFraudWatchAgent() });

  for (const run of runs) {
    await db.agentRun.create({
      data: {
        agent: run.agent,
        input: JSON.stringify({ source: "seed" }),
        output: JSON.stringify(run.output),
      },
    });
    console.log(`  agent run: ${run.agent} -> ${(run.output as { summary: string }).summary}`);
  }

  const counts = {
    products: await db.product.count(),
    customers: await db.customer.count(),
    orders: await db.order.count(),
    orderItems: await db.orderItem.count(),
    orderEvents: await db.orderEvent.count(),
    supportMessages: await db.supportMessage.count(),
    restockTasks: await db.restockTask.count(),
    fraudFlags: await db.fraudFlag.count(),
    agentRuns: await db.agentRun.count(),
  };
  console.log("Seed complete in", ((Date.now() - startedAt) / 1000).toFixed(1) + "s");
  console.log(JSON.stringify(counts, null, 2));
  console.log("Try tracking order ORD-10001 or looking up orders for ava.thompson@example.com");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
