import "dotenv/config";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { eq, or, sql } from "drizzle-orm";
import { hashPassword } from "../lib/password";
import { createDb } from "./client";
import {
  products,
  states,
  cities,
  sources,
  users,
  newsSources,
  classifiedCategories,
  moderationSettings,
  roles,
  permissions,
  rolePermissions,
  subscriptionPlans,
  subscriptionAlertSettings,
  geoCountries,
  geoStates,
  geoCities,
} from "./schema";

const db = createDb();

// ── Load states and cities from JSON ──────────────────────────────────────────

interface EstadoJSON {
  id: number;
  name: string;
  iso2: string;
}

interface CidadeJSON {
  id: number;
  name: string;
  state_id: number;
  state_code: string;
}

const currentDir =
  import.meta.dirname ?? dirname(fileURLToPath(import.meta.url));
const jsonDir = resolve(currentDir, "../../json");

const estadosJSON: EstadoJSON[] = JSON.parse(
  readFileSync(resolve(jsonDir, "estados.json"), "utf-8"),
);

const cidadesJSON: CidadeJSON[] = JSON.parse(
  readFileSync(resolve(jsonDir, "cidades.json"), "utf-8"),
);

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const PRODUCTS = [
  {
    slug: "boi-gordo",
    name: "Boi Gordo",
    category: "pecuaria",
    unit: "R$/arroba (@)",
  },
  {
    slug: "vaca-gorda",
    name: "Vaca Gorda",
    category: "pecuaria",
    unit: "R$/arroba (@)",
  },
  {
    slug: "leiloes-gado",
    name: "Leilões de Gado",
    category: "pecuaria",
    unit: "R$/kg vivo (bezerro)",
  },
  {
    slug: "leite",
    name: "Leite ao Produtor",
    category: "pecuaria",
    unit: "R$/litro",
  },
  { slug: "soja", name: "Soja", category: "graos", unit: "R$/saca 60kg" },
  { slug: "milho", name: "Milho", category: "graos", unit: "R$/saca 60kg" },
  { slug: "feijao", name: "Feijão", category: "graos", unit: "R$/saca 60kg" },
];

const STATES = estadosJSON.map((e) => ({
  code: e.iso2,
  name: e.name,
}));

const CITIES = cidadesJSON.map((c) => ({
  stateCode: c.state_code,
  name: c.name,
  slug: slugify(c.name),
}));

const SOURCES = [
  {
    slug: "scotconsultoria",
    name: "Scot Consultoria",
    url: "https://www.scotconsultoria.com.br/cotacoes/",
    priority: 1,
    active: 1,
  },
  {
    slug: "noticiasagricolas",
    name: "Notícias Agrícolas",
    url: "https://www.noticiasagricolas.com.br/cotacoes/",
    priority: 2,
    active: 0, // bloqueia o IP do servidor via Cloudflare (403 "Just a moment...")
  },
  {
    slug: "agrolink",
    name: "Agrolink",
    url: "https://www.agrolink.com.br/cotacoes/",
    priority: 3,
    active: 1, // grãos (soja, milho, feijão) — páginas /cotacoes/<produto>/<uf>
  },
  // Leilões de gado — ver src/lib/auction-scrapers.ts
  {
    slug: "correadacosta",
    name: "Correa da Costa Leilões Rurais",
    url: "https://correadacosta.com.br/resultados",
    priority: 4,
    active: 1, // Campo Grande/MS
  },
  {
    slug: "lnleiloes",
    name: "LN Leilões Rurais",
    url: "https://lnleiloes.com.br/resultados",
    priority: 5,
    active: 1, // Aquidauana/MS
  },
  {
    slug: "leiloboi",
    name: "Leiloboi Leilões Rurais",
    url: "https://leiloboi.com.br/resultados",
    priority: 6,
    active: 1, // recintos do interior de MS
  },
  {
    slug: "leilosul",
    name: "Leilosul",
    url: "https://leilosul.com.br/resultados-leilosul",
    priority: 7,
    active: 1, // Presidente Venceslau/SP, Bataguassu/MS e Bonito/MS
  },
  {
    slug: "pamparemates",
    name: "Pampa Remates",
    url: "https://pamparemates.com.br/resultados",
    priority: 8,
    active: 1, // interior do PR e de SC
  },
  {
    slug: "gralhaazul",
    name: "Gralha Azul Leilões",
    url: "https://gralhaazulleiloes.com.br/results",
    priority: 9,
    active: 1, // centro-sul do PR
  },
  {
    slug: "conab",
    name: "Conab",
    url: "https://portaldeinformacoes.conab.gov.br/download-arquivos.html",
    priority: 10,
    active: 1, // leite ao produtor, média semanal por UF — ver src/lib/conab-prices.ts
  },
];

const NEWS_SOURCES = [
  // Fontes oficiais (gov.br, CC BY-ND 3.0) — ver src/lib/govbr-news.ts
  {
    slug: "mapa",
    name: "Ministério da Agricultura e Pecuária",
    url: "https://www.gov.br/agricultura/pt-br/assuntos/noticias",
    category: "geral",
    active: 1,
  },
  {
    slug: "conab",
    name: "Conab",
    url: "https://www.gov.br/conab/pt-br/assuntos/noticias",
    category: "geral",
    active: 1,
  },
  // Notícias Agrícolas: bloqueia o IP do servidor via Cloudflare
  {
    slug: "na-boi",
    name: "NA — Boi",
    url: "https://www.noticiasagricolas.com.br/noticias/boi/",
    category: "pecuaria",
    active: 1,
  },
  {
    slug: "na-soja",
    name: "NA — Soja",
    url: "https://www.noticiasagricolas.com.br/noticias/soja/",
    category: "graos",
    active: 1,
  },
  {
    slug: "na-milho",
    name: "NA — Milho",
    url: "https://www.noticiasagricolas.com.br/noticias/milho/",
    category: "graos",
    active: 1,
  },
  {
    slug: "na-clima",
    name: "NA — Clima",
    url: "https://www.noticiasagricolas.com.br/noticias/clima/",
    category: "clima",
    active: 1,
  },
  {
    slug: "na-cafe",
    name: "NA — Café",
    url: "https://www.noticiasagricolas.com.br/noticias/cafe/",
    category: "geral",
    active: 1,
  },
  {
    slug: "na-algodao",
    name: "NA — Algodão",
    url: "https://www.noticiasagricolas.com.br/noticias/algodao/",
    category: "geral",
    active: 1,
  },
  {
    slug: "na-graos",
    name: "NA — Grãos",
    url: "https://www.noticiasagricolas.com.br/noticias/graos/",
    category: "graos",
    active: 1,
  },
  {
    slug: "na-feijao",
    name: "NA — Feijão",
    url: "https://www.noticiasagricolas.com.br/noticias/feijao-e-graos-especiais/",
    category: "graos",
    active: 0,
  },
];

async function main() {
  console.log("Seeding admin user…");
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword) {
    throw new Error(
      "ADMIN_EMAIL e ADMIN_PASSWORD devem estar definidos no .env",
    );
  }
  // The seed runs on every deploy: ADMIN_PASSWORD is only the initial password
  // and must never overwrite the one an existing super admin is using.
  const [existingAdmin] = await db
    .select({ id: users.id })
    .from(users)
    .where(or(eq(users.email, adminEmail), eq(users.role, "super-admin")))
    .limit(1);
  if (existingAdmin) {
    console.log("Admin user already exists, keeping its password.");
  } else {
    await db.insert(users).values({
      name: "Admin",
      email: adminEmail,
      passwordHash: await hashPassword(adminPassword),
      role: "admin",
      emailVerified: 1,
    });
  }

  console.log("Seeding products…");
  for (const p of PRODUCTS) {
    await db.insert(products).values(p).onConflictDoNothing();
  }

  const [existingState] = await db
    .select({ id: states.id })
    .from(states)
    .limit(1);
  if (existingState) {
    console.log("States already seeded, skipping.");
  } else {
    console.log("Seeding states…");
    for (const s of STATES) {
      await db.insert(states).values(s).onConflictDoNothing();
    }
  }

  const [existingCity] = await db
    .select({ id: cities.id })
    .from(cities)
    .limit(1);
  if (existingCity) {
    console.log("Cities already seeded, skipping.");
  } else {
    console.log("Seeding cities…");
    const stateIdByCode = new Map<string, number>();
    const allStates = await db
      .select({ id: states.id, code: states.code })
      .from(states);

    for (const s of allStates) {
      stateIdByCode.set(s.code, s.id);
    }

    for (const city of CITIES) {
      const stateId = stateIdByCode.get(city.stateCode);
      if (!stateId) continue;
      await db
        .insert(cities)
        .values({ stateId, name: city.name, slug: city.slug })
        .onConflictDoNothing();
    }
  }

  console.log("Seeding sources…");
  for (const s of SOURCES) {
    await db
      .insert(sources)
      .values(s)
      .onConflictDoUpdate({
        target: sources.slug,
        set: { active: s.active, url: s.url },
      });
  }

  console.log("Seeding news sources…");
  for (const ns of NEWS_SOURCES) {
    await db
      .insert(newsSources)
      .values(ns)
      .onConflictDoUpdate({
        target: newsSources.slug,
        set: { active: ns.active, url: ns.url, category: ns.category },
      });
  }

  console.log("Seeding classified categories…");
  const CLASSIFIED_CATEGORIES = [
    { name: "Camionetes", slug: "camionetes", icon: "Truck" },
    { name: "Carros", slug: "carros", icon: "Car" },
    { name: "Motos", slug: "motos", icon: "Motorcycle" },
    { name: "Tratores", slug: "tratores", icon: "Tractor" },
    { name: "Colheitadeiras", slug: "colheitadeiras", icon: "Combine" },
    {
      name: "Implementos Agrícolas",
      slug: "implementos-agricolas",
      icon: "Wrench",
    },
    { name: "Caminhões", slug: "caminhoes", icon: "Truck" },
    { name: "Máquinas", slug: "maquinas", icon: "Cog" },
    { name: "Gado", slug: "gado", icon: "Beef" },
    { name: "Cavalos", slug: "cavalos", icon: "Horse" },
    { name: "Fazendas e Sítios", slug: "fazendas-sitios", icon: "TreePine" },
    { name: "Sementes e Insumos", slug: "sementes-insumos", icon: "Wheat" },
    { name: "Irrigação", slug: "irrigacao", icon: "Droplets" },
    { name: "Drones e Tecnologia", slug: "drones-tecnologia", icon: "Radar" },
    { name: "Outros", slug: "outros", icon: "Package" },
  ];
  for (const c of CLASSIFIED_CATEGORIES) {
    await db.insert(classifiedCategories).values(c).onConflictDoNothing();
  }

  console.log("Seeding moderation settings…");
  const MOD_SETTINGS = [
    {
      key: "block_phones",
      enabled: 1,
      action: "censor",
      censorText: "[telefone removido]",
    },
    {
      key: "block_emails",
      enabled: 1,
      action: "censor",
      censorText: "[e-mail removido]",
    },
    {
      key: "block_addresses",
      enabled: 1,
      action: "censor",
      censorText: "[endereço removido]",
    },
    {
      key: "block_social",
      enabled: 1,
      action: "censor",
      censorText: "[rede social removida]",
    },
    {
      key: "block_links",
      enabled: 1,
      action: "censor",
      censorText: "[link removido]",
    },
  ];
  for (const s of MOD_SETTINGS) {
    await db.insert(moderationSettings).values(s).onConflictDoNothing();
  }

  // ── Permissions ─────────────────────────────────────────────────────────────

  console.log("Seeding permissions…");
  const PERMISSIONS = [
    {
      key: "admin.access",
      name: "Acessar painel admin",
      category: "admin",
    },
    {
      key: "admin.users",
      name: "Gerenciar usuários",
      category: "admin",
    },
    {
      key: "admin.roles",
      name: "Gerenciar cargos e permissões",
      category: "admin",
    },
    {
      key: "admin.quotes",
      name: "Gerenciar cotações",
      category: "admin",
    },
    {
      key: "admin.news",
      name: "Gerenciar notícias",
      category: "admin",
    },
    {
      key: "admin.classifieds",
      name: "Moderação de classificados",
      category: "admin",
    },
    {
      key: "admin.categories",
      name: "Gerenciar categorias",
      category: "admin",
    },
    {
      key: "admin.moderation",
      name: "Configurar moderação",
      category: "admin",
    },
    {
      key: "admin.scraping",
      name: "Gerenciar scraping",
      category: "admin",
    },
    {
      key: "admin.storage",
      name: "Gerenciar armazenamento",
      category: "admin",
    },
    {
      key: "admin.stats",
      name: "Ver estatísticas",
      category: "admin",
    },
    {
      key: "admin.logs",
      name: "Ver logs de auditoria",
      category: "admin",
    },
    {
      key: "admin.conflicts",
      name: "Gerenciar conflitos de cotações",
      category: "admin",
    },
    {
      key: "admin.subscriptions",
      name: "Gerenciar assinaturas",
      category: "admin",
    },
    {
      key: "classifieds.create",
      name: "Criar classificados",
      category: "classificados",
    },
    {
      key: "classifieds.comment",
      name: "Comentar em classificados",
      category: "classificados",
    },
  ];

  for (const p of PERMISSIONS) {
    await db.insert(permissions).values(p).onConflictDoNothing();
  }

  // ── Roles ───────────────────────────────────────────────────────────────────

  console.log("Seeding roles…");
  const ROLES = [
    {
      name: "Super Admin",
      slug: "super-admin",
      description: "Acesso total ao sistema",
      isSystem: 1,
    },
    {
      name: "Corretor",
      slug: "corretor",
      description: "Corretor de commodities",
      isSystem: 0,
    },
    {
      name: "Cerealista",
      slug: "cerealista",
      description: "Comerciante de cereais e grãos",
      isSystem: 0,
    },
    {
      name: "Agricultor",
      slug: "agricultor",
      description: "Produtor agrícola",
      isSystem: 0,
    },
    {
      name: "Pecuarista",
      slug: "pecuarista",
      description: "Criador de gado e animais",
      isSystem: 0,
    },
  ];
  for (const r of ROLES) {
    await db.insert(roles).values(r).onConflictDoNothing();
  }

  // Assign all permissions to Super Admin
  console.log("Assigning permissions to Super Admin…");
  const [superAdminRole] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.slug, "super-admin"))
    .limit(1);

  if (superAdminRole) {
    const allPerms = await db.select({ id: permissions.id }).from(permissions);
    // Clear existing and re-insert
    await db
      .delete(rolePermissions)
      .where(eq(rolePermissions.roleId, superAdminRole.id));
    if (allPerms.length > 0) {
      await db.insert(rolePermissions).values(
        allPerms.map((p) => ({
          roleId: superAdminRole.id,
          permissionId: p.id,
        })),
      );
    }

    // Assign basic permissions to other roles
    const basicPermKeys = ["classifieds.create", "classifieds.comment"];
    const basicPerms = await db
      .select({ id: permissions.id })
      .from(permissions)
      .where(
        sql`${permissions.key} IN (${sql.join(
          basicPermKeys.map((k) => sql`${k}`),
          sql`, `,
        )})`,
      );

    for (const roleDef of ROLES) {
      if (roleDef.slug === "super-admin") continue;
      const [role] = await db
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.slug, roleDef.slug))
        .limit(1);
      if (!role) continue;
      await db
        .delete(rolePermissions)
        .where(eq(rolePermissions.roleId, role.id));
      if (basicPerms.length > 0) {
        await db.insert(rolePermissions).values(
          basicPerms.map((p) => ({
            roleId: role.id,
            permissionId: p.id,
          })),
        );
      }
    }

    // Set admin user to Super Admin role
    console.log("Setting admin user as Super Admin…");
    await db
      .update(users)
      .set({ roleId: superAdminRole.id, role: "super-admin" })
      .where(eq(users.email, adminEmail));
  }

  // ── Subscription Plans ──────────────────────────────────────────────────────

  console.log("Seeding subscription plans…");
  const SUBSCRIPTION_PLANS = [
    {
      slug: "bronze",
      name: "Bronze",
      description:
        "Ideal para quem quer acompanhar cotações com alertas por e-mail.",
      priceMonthly: 19.9,
      priceWeekly: 6.9,
      maxClassifieds: 3,
      emailBulletins: 1,
      priceHistory: 1,
      historyDays: 30,
      active: 1,
      sortOrder: 1,
    },
    {
      slug: "prata",
      name: "Prata",
      description:
        "Para profissionais que precisam de mais anúncios e histórico estendido.",
      priceMonthly: 39.9,
      priceWeekly: 12.9,
      maxClassifieds: 10,
      emailBulletins: 1,
      priceHistory: 1,
      historyDays: 90,
      active: 1,
      sortOrder: 2,
    },
    {
      slug: "ouro",
      name: "Ouro",
      description:
        "Acesso completo com anúncios ilimitados e histórico de 1 ano.",
      priceMonthly: 79.9,
      priceWeekly: 24.9,
      maxClassifieds: 999,
      emailBulletins: 1,
      priceHistory: 1,
      historyDays: 365,
      active: 1,
      sortOrder: 3,
    },
  ];
  for (const plan of SUBSCRIPTION_PLANS) {
    await db.insert(subscriptionPlans).values(plan).onConflictDoNothing();
  }

  // ── Subscription Alert Settings ─────────────────────────────────────────────

  console.log("Seeding subscription alert settings…");
  const ALERT_SETTINGS = [
    {
      alertType: "card_declined",
      enabled: 1,
      emailTemplate: "payment-failed",
      daysBefore: 0,
      daysAfter: 0,
      maxAttempts: 3,
      intervalHours: 24,
    },
    {
      alertType: "expiring",
      enabled: 1,
      emailTemplate: "subscription-expiring",
      daysBefore: 3,
      daysAfter: 0,
      maxAttempts: 1,
      intervalHours: 0,
    },
    {
      alertType: "expired",
      enabled: 1,
      emailTemplate: "subscription-expired",
      daysBefore: 0,
      daysAfter: 7,
      maxAttempts: 3,
      intervalHours: 48,
    },
    {
      alertType: "pix_pending",
      enabled: 1,
      emailTemplate: "pix-payment",
      daysBefore: 0,
      daysAfter: 0,
      maxAttempts: 2,
      intervalHours: 12,
    },
    {
      alertType: "boleto_pending",
      enabled: 1,
      emailTemplate: "boleto-payment",
      daysBefore: 0,
      daysAfter: 0,
      maxAttempts: 2,
      intervalHours: 24,
    },
  ];
  for (const alert of ALERT_SETTINGS) {
    await db
      .insert(subscriptionAlertSettings)
      .values(alert)
      .onConflictDoNothing();
  }

  // ── Seed geo data (countries, states, cities) ────────────────────────────────
  await seedGeoData();

  console.log("Seed concluído!");
}

interface GeoCountryJSON {
  id: number;
  name: string;
  iso2: string;
  iso3: string;
  phonecode: string;
  currency: string;
  emoji: string;
}

interface GeoStateJSON {
  id: number;
  name: string;
  country_id: number;
  country_code: string;
  iso2: string;
}

interface GeoCityJSON {
  id: number;
  name: string;
  state_id: number;
}

async function seedGeoData() {
  // Check if already seeded
  const [existing] = await db
    .select({ id: geoCountries.id })
    .from(geoCountries)
    .limit(1);
  if (existing) {
    console.log("Geo data already seeded, skipping.");
    return;
  }

  console.log("Seeding geo data from CDN (this may take a while)...");

  // Fetch countries
  console.log("  Fetching countries...");
  const countriesRes = await fetch(
    "https://cdn.agrocomm.com.br/json/countries.json",
    { signal: AbortSignal.timeout(30_000) },
  );
  const countriesJSON: GeoCountryJSON[] = await countriesRes.json();

  // Fetch states
  console.log("  Fetching states...");
  const statesRes = await fetch(
    "https://cdn.agrocomm.com.br/json/states.json",
    { signal: AbortSignal.timeout(30_000) },
  );
  const statesJSON: GeoStateJSON[] = await statesRes.json();

  // Fetch cities (large file)
  console.log("  Fetching cities (large file)...");
  const citiesRes = await fetch(
    "https://cdn.agrocomm.com.br/json/cities.json",
    { signal: AbortSignal.timeout(120_000) },
  );
  const citiesJSON: GeoCityJSON[] = await citiesRes.json();

  // Insert countries
  console.log(`  Inserting ${countriesJSON.length} countries...`);
  const countryIdMap = new Map<number, number>(); // original id -> db id
  for (const c of countriesJSON) {
    const [inserted] = await db
      .insert(geoCountries)
      .values({
        name: c.name,
        iso2: c.iso2,
        iso3: c.iso3,
        phonecode: c.phonecode,
        currency: c.currency,
        emoji: c.emoji,
      })
      .onConflictDoNothing()
      .returning({ id: geoCountries.id });
    if (inserted) countryIdMap.set(c.id, inserted.id);
  }

  // Insert states
  console.log(`  Inserting ${statesJSON.length} states...`);
  const stateIdMap = new Map<number, number>(); // original id -> db id
  const BATCH_SIZE = 500;
  for (let i = 0; i < statesJSON.length; i += BATCH_SIZE) {
    const batch = statesJSON.slice(i, i + BATCH_SIZE);
    const values = batch
      .filter((s) => countryIdMap.has(s.country_id))
      .map((s) => ({
        countryId: countryIdMap.get(s.country_id)!,
        name: s.name,
        iso2: s.iso2 || null,
      }));
    if (values.length === 0) continue;
    const inserted = await db
      .insert(geoStates)
      .values(values)
      .returning({ id: geoStates.id });
    // Map original IDs
    let idx = 0;
    for (const s of batch) {
      if (countryIdMap.has(s.country_id) && idx < inserted.length) {
        stateIdMap.set(s.id, inserted[idx].id);
        idx++;
      }
    }
  }

  // Insert cities in batches
  console.log(`  Inserting ${citiesJSON.length} cities (batched)...`);
  let citiesInserted = 0;
  for (let i = 0; i < citiesJSON.length; i += BATCH_SIZE) {
    const batch = citiesJSON.slice(i, i + BATCH_SIZE);
    const values = batch
      .filter((c) => stateIdMap.has(c.state_id))
      .map((c) => ({
        stateId: stateIdMap.get(c.state_id)!,
        name: c.name,
      }));
    if (values.length === 0) continue;
    await db.insert(geoCities).values(values);
    citiesInserted += values.length;
    if ((i / BATCH_SIZE) % 20 === 0 && i > 0) {
      console.log(`    ${citiesInserted} cities inserted...`);
    }
  }

  console.log(
    `  Geo data seeded: ${countriesJSON.length} countries, ${statesJSON.length} states, ${citiesInserted} cities.`,
  );
}

main().catch(console.error);
