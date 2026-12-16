import type {
  SharedCalculatorData,
  SharedCalculatorField,
} from "@/actions/shared-calculations";

const SYSTEM_IDS = [
  "cria-bezerro",
  "cria-novilho",
  "cria-abate",
  "recria-vivo",
  "recria-abate",
  "engorda-vivo",
  "engorda-abate",
] as const;

export type SystemId = (typeof SYSTEM_IDS)[number];
export type SaleChannel = "leilao" | "pecuarista";
export type LeanCategory = "magros" | "novilhos";
type PurchaseKind = "matrizes" | "bezerros" | LeanCategory;

export type QuoteOption = {
  label: string;
  productSlug: string;
  city: string;
  state: string;
  price: number;
};

export type SystemDefinition = {
  id: SystemId;
  label: string;
  shortLabel: string;
  group: "Cria" | "Recria" | "Engorda";
  liveSale: boolean;
  months: number;
  maleExitWeight: number;
  femaleExitWeight: number;
  freightCapacity: number;
  description: string;
};

export const SYSTEMS: SystemDefinition[] = [
  {
    id: "cria-bezerro",
    label: "Cria para venda como bezerro",
    shortLabel: "Cria: bezerro",
    group: "Cria",
    liveSale: true,
    months: 17,
    maleExitWeight: 210,
    femaleExitWeight: 190,
    freightCapacity: 25,
    description:
      "Gestação mais criação até a desmama, com venda em leilão ou para pecuarista.",
  },
  {
    id: "cria-novilho",
    label: "Cria para venda como novilho/novilha",
    shortLabel: "Cria: novilho",
    group: "Cria",
    liveSale: true,
    months: 33,
    maleExitWeight: 420,
    femaleExitWeight: 360,
    freightCapacity: 20,
    description: "Gestação mais 24 meses até a venda como novilho ou novilha.",
  },
  {
    id: "cria-abate",
    label: "Cria até o abate final",
    shortLabel: "Cria: abate",
    group: "Cria",
    liveSale: false,
    months: 45,
    maleExitWeight: 540,
    femaleExitWeight: 450,
    freightCapacity: 18,
    description: "Gestação mais 36 meses até a venda final para abate.",
  },
  {
    id: "recria-vivo",
    label: "Recria para venda de gado vivo",
    shortLabel: "Recria: vivo",
    group: "Recria",
    liveSale: true,
    months: 18,
    maleExitWeight: 420,
    femaleExitWeight: 360,
    freightCapacity: 20,
    description:
      "Compra de bezerros e bezerras para venda como boi, vaca ou garrote.",
  },
  {
    id: "recria-abate",
    label: "Recria para abate",
    shortLabel: "Recria: abate",
    group: "Recria",
    liveSale: false,
    months: 24,
    maleExitWeight: 520,
    femaleExitWeight: 440,
    freightCapacity: 18,
    description: "Compra de bezerros e bezerras e terminação até o abate.",
  },
  {
    id: "engorda-vivo",
    label: "Engorda para venda de gado vivo",
    shortLabel: "Engorda: vivo",
    group: "Engorda",
    liveSale: true,
    months: 8,
    maleExitWeight: 520,
    femaleExitWeight: 450,
    freightCapacity: 18,
    description:
      "Compra de boi/vaca ou novilho/novilha magros para venda gordos.",
  },
  {
    id: "engorda-abate",
    label: "Engorda para abate",
    shortLabel: "Engorda: abate",
    group: "Engorda",
    liveSale: false,
    months: 8,
    maleExitWeight: 540,
    femaleExitWeight: 460,
    freightCapacity: 18,
    description: "Compra de gado magro e venda final ao frigorífico.",
  },
];

/** Limits the monthly projection to a sane number of points. */
export const MAX_MONTHS = 120;

/** Gestation plus nursing: after weaning, the cow no longer serves this calf. */
export const MATRIX_MONTHS = 17;

const NUMERIC_DEFAULTS = {
  quantity: 100,
  femalePercent: 54,
  birthRate: 80,
  mortality: 3,
  livePriceMale: 12,
  livePriceFemale: 10.5,
  maleYield: 51,
  femaleYield: 48,
  saltDailyKg: 0.3,
  saltBagKg: 40,
  saltBagPrice: 70,
  veterinarianMonthly: 4800,
  workerMonthly: 2000,
  vaccineDosePrice: 7,
  vaccineDoses: 1,
  dewormerDosePrice: 10,
  dewormerDoses: 1,
  otherMonthlyCosts: 0,
  fixedCosts: 0,
  purchaseMatrices: 0,
  purchaseCalves: 0,
  purchaseYoung: 0,
  purchaseLeanAdult: 0,
  freightPerTruck: 300,
  auctionCommission: 3,
  brokerCommission: 2,
  invoiceTax: 1,
};

export type NumericKey = keyof typeof NUMERIC_DEFAULTS;

const PERCENT_KEYS = new Set<NumericKey>([
  "femalePercent",
  "birthRate",
  "mortality",
  "maleYield",
  "femaleYield",
  "auctionCommission",
  "brokerCommission",
  "invoiceTax",
]);

export type SystemSettings = Pick<
  SystemDefinition,
  "months" | "maleExitWeight" | "femaleExitWeight"
>;

export type CalculatorState = Record<NumericKey, number> & {
  systemId: SystemId;
  saleChannel: SaleChannel;
  leanCategory: LeanCategory;
  /** Charges salt and health costs of the cows in "Cria" systems. */
  includeMatrixCosts: boolean;
  cityKey: string;
  /** null follows the quote of the selected city. */
  manualMaleArroba: number | null;
  manualFemaleArroba: number | null;
  systems: Record<SystemId, SystemSettings>;
};

export function getSystem(id: SystemId): SystemDefinition {
  return SYSTEMS.find((item) => item.id === id) ?? SYSTEMS[0];
}

export function createDefaultState(): CalculatorState {
  const settings = (id: SystemId): SystemSettings => {
    const { months, maleExitWeight, femaleExitWeight } = getSystem(id);
    return { months, maleExitWeight, femaleExitWeight };
  };

  return {
    ...NUMERIC_DEFAULTS,
    systemId: "cria-bezerro",
    saleChannel: "leilao",
    leanCategory: "magros",
    includeMatrixCosts: false,
    cityKey: "",
    manualMaleArroba: null,
    manualFemaleArroba: null,
    systems: {
      "cria-bezerro": settings("cria-bezerro"),
      "cria-novilho": settings("cria-novilho"),
      "cria-abate": settings("cria-abate"),
      "recria-vivo": settings("recria-vivo"),
      "recria-abate": settings("recria-abate"),
      "engorda-vivo": settings("engorda-vivo"),
      "engorda-abate": settings("engorda-abate"),
    },
  };
}

// ── Arroba prices ─────────────────────────────────────────────────────────────

export type CityOption = { key: string; city: string; state: string };

export function getCityOptions(quotes: QuoteOption[]): CityOption[] {
  const map = new Map<string, CityOption>();
  for (const { productSlug, city, state } of quotes) {
    if (productSlug !== "boi-gordo") continue;
    const key = `${city}|${state}`;
    map.set(key, { key, city, state });
  }
  return Array.from(map.values());
}

export type ArrobaPrices = {
  cityKey: string;
  male: number;
  female: number;
  hasMaleQuote: boolean;
  hasFemaleQuote: boolean;
};

export function resolveArroba(
  state: CalculatorState,
  quotes: QuoteOption[],
): ArrobaPrices {
  const options = getCityOptions(quotes);
  const cityKey = options.some((option) => option.key === state.cityKey)
    ? state.cityKey
    : (options[0]?.key ?? "");
  const find = (slug: string) =>
    quotes.find(
      (quote) =>
        quote.productSlug === slug &&
        `${quote.city}|${quote.state}` === cityKey,
    )?.price;
  const maleQuote = find("boi-gordo");
  const femaleQuote = find("vaca-gorda");
  const male = state.manualMaleArroba ?? maleQuote ?? 300;

  return {
    cityKey,
    male,
    female: state.manualFemaleArroba ?? femaleQuote ?? male * 0.9,
    hasMaleQuote: maleQuote !== undefined,
    hasFemaleQuote: femaleQuote !== undefined,
  };
}

// ── Calculation ───────────────────────────────────────────────────────────────

export function getPurchaseKind(
  system: SystemDefinition,
  leanCategory: LeanCategory,
): PurchaseKind {
  if (system.group === "Cria") return "matrizes";
  if (system.group === "Recria") return "bezerros";
  return leanCategory;
}

export const PURCHASE_KEYS: Record<PurchaseKind, NumericKey> = {
  matrizes: "purchaseMatrices",
  bezerros: "purchaseCalves",
  novilhos: "purchaseYoung",
  magros: "purchaseLeanAdult",
};

export type CostItem = { label: string; value: number };

export type Result = {
  id: SystemId;
  males: number;
  females: number;
  sold: number;
  revenue: number;
  purchaseCosts: number;
  initialCosts: number;
  recurringMonthly: number;
  matrixSaltMonthly: number;
  commercialCosts: number;
  freightTrips: number;
  totalCosts: number;
  costItems: CostItem[];
  profit: number;
  margin: number;
  returnOnCost: number;
  monthlyProfit: number;
  profitPerHead: number;
  costPerHead: number;
  /** Average sale price, in R$/kg for live sales or R$/@ for slaughter. */
  averagePrice: number;
  /** Average sale price at which profit is zero; null when unreachable. */
  breakEvenPrice: number | null;
};

const ratio = (value: number, total: number) => (total > 0 ? value / total : 0);

export function calculate(
  state: CalculatorState,
  system: SystemDefinition,
  arroba: Pick<ArrobaPrices, "male" | "female">,
  priceFactor = 1,
): Result {
  const { months, maleExitWeight, femaleExitWeight } = state.systems[system.id];
  const herd =
    system.group === "Cria"
      ? state.quantity * (state.birthRate / 100)
      : state.quantity;
  const sold = herd * (1 - state.mortality / 100);
  const females = sold * (state.femalePercent / 100);
  const males = sold - females;

  const maleUnits = system.liveSale
    ? males * maleExitWeight
    : (males * maleExitWeight * (state.maleYield / 100)) / 15;
  const femaleUnits = system.liveSale
    ? females * femaleExitWeight
    : (females * femaleExitWeight * (state.femaleYield / 100)) / 15;
  const revenue =
    priceFactor *
    (maleUnits * (system.liveSale ? state.livePriceMale : arroba.male) +
      femaleUnits * (system.liveSale ? state.livePriceFemale : arroba.female));

  const saltPerHead =
    ((state.saltDailyKg * 30) / Math.max(1, state.saltBagKg)) *
    state.saltBagPrice;
  const saltMonthly = saltPerHead * herd;
  const recurringMonthly =
    saltMonthly +
    state.veterinarianMonthly +
    state.workerMonthly +
    state.otherMonthlyCosts;
  const healthPerHead =
    state.vaccineDosePrice * state.vaccineDoses +
    state.dewormerDosePrice * state.dewormerDoses;
  const healthCosts = healthPerHead * herd;
  const matrices =
    system.group === "Cria" && state.includeMatrixCosts ? state.quantity : 0;
  const matrixSaltMonthly = saltPerHead * matrices;
  const matrixSaltCosts = matrixSaltMonthly * Math.min(months, MATRIX_MONTHS);
  const matrixHealthCosts = healthPerHead * matrices;
  const purchaseKind = getPurchaseKind(system, state.leanCategory);
  const purchaseCosts = state[PURCHASE_KEYS[purchaseKind]] * state.quantity;
  const initialCosts =
    healthCosts + matrixHealthCosts + state.fixedCosts + purchaseCosts;

  const isAuction = system.liveSale && state.saleChannel === "leilao";
  const freightTrips = isAuction ? Math.ceil(sold / system.freightCapacity) : 0;
  const freightCosts = freightTrips * state.freightPerTruck;
  const commission = !system.liveSale
    ? 0
    : isAuction
      ? state.auctionCommission
      : state.brokerCommission;
  const commercialRate = (commission + state.invoiceTax) / 100;
  const commercialCosts = revenue * commercialRate + freightCosts;

  const productionCosts =
    initialCosts + recurringMonthly * months + matrixSaltCosts;
  const totalCosts = productionCosts + commercialCosts;
  const profit = revenue - totalCosts;
  const units = maleUnits + femaleUnits;
  const netUnits = units * (1 - commercialRate);

  return {
    id: system.id,
    males,
    females,
    sold,
    revenue,
    purchaseCosts,
    initialCosts,
    recurringMonthly,
    matrixSaltMonthly,
    commercialCosts,
    freightTrips,
    totalCosts,
    costItems: [
      { label: "Compra de animais", value: purchaseCosts },
      { label: "Sal e suplementação", value: saltMonthly * months },
      {
        label: "Matrizes: sal e sanidade",
        value: matrixSaltCosts + matrixHealthCosts,
      },
      { label: "Veterinário", value: state.veterinarianMonthly * months },
      { label: "Mão de obra", value: state.workerMonthly * months },
      {
        label: "Outros custos mensais",
        value: state.otherMonthlyCosts * months,
      },
      { label: "Vacinas e vermífugos", value: healthCosts },
      { label: "Estruturas e manutenção", value: state.fixedCosts },
      { label: "Comissão e nota fiscal", value: revenue * commercialRate },
      { label: "Frete", value: freightCosts },
    ]
      .filter((item) => item.value > 0)
      .sort((a, b) => b.value - a.value),
    profit,
    margin: ratio(profit, revenue) * 100,
    returnOnCost: ratio(profit, totalCosts) * 100,
    monthlyProfit: profit / months,
    profitPerHead: ratio(profit, sold),
    costPerHead: ratio(totalCosts, sold),
    averagePrice: ratio(revenue, units),
    breakEvenPrice:
      netUnits > 0 ? (productionCosts + freightCosts) / netUnits : null,
  };
}

export function buildProjection(result: Result, months: number) {
  return Array.from({ length: months + 1 }, (_, month) => {
    const isSale = month === months;
    const costs =
      result.initialCosts +
      result.recurringMonthly * month +
      result.matrixSaltMonthly * Math.min(month, MATRIX_MONTHS) +
      (isSale ? result.commercialCosts : 0);
    const gains = isSale ? result.revenue : 0;
    return {
      month: `Mês ${month}`,
      gastos: Math.round(costs),
      ganhos: Math.round(gains),
      resultado: Math.round(gains - costs),
    };
  });
}

// ── Sharing ───────────────────────────────────────────────────────────────────

const SETTING_KEYS = ["months", "maleExitWeight", "femaleExitWeight"] as const;

/** Links created before fields were stored by key used the visible label. */
const LEGACY_LABELS: Record<string, NumericKey> = {
  "Matrizes expostas": "quantity",
  "Animais no lote": "quantity",
  "Taxa de natalidade": "birthRate",
  "Mortalidade no ciclo": "mortality",
  "Compra de matrizes": "purchaseMatrices",
  "Compra de bezerros/bezerras": "purchaseCalves",
  "Compra de novilhos/novilhas": "purchaseYoung",
  "Compra de gado magro — vaca/novilho": "purchaseLeanAdult",
  "Consumo de sal por cabeça/dia": "saltDailyKg",
  "Peso da saca de sal": "saltBagKg",
  "Preço da saca de sal": "saltBagPrice",
  "Veterinário mensal": "veterinarianMonthly",
  "Peão mensal": "workerMonthly",
  "Outros custos mensais": "otherMonthlyCosts",
  "Vacina por dose": "vaccineDosePrice",
  "Doses de vacina": "vaccineDoses",
  "Vermífugo por dose": "dewormerDosePrice",
  "Doses de vermífugo": "dewormerDoses",
  "Estruturas e manutenção": "fixedCosts",
  "Preço do kg vivo — macho": "livePriceMale",
  "Preço do kg vivo — fêmea": "livePriceFemale",
  "Rendimento de carcaça — machos": "maleYield",
  "Rendimento de carcaça — fêmeas": "femaleYield",
  "Nota fiscal": "invoiceTax",
  "Frete por caminhão": "freightPerTruck",
  "Comissão do leilão": "auctionCommission",
  "Comissão do corretor": "brokerCommission",
};

const LEGACY_SETTINGS: Record<string, keyof SystemSettings> = {
  "Duração total": "months",
  "Peso de venda — machos": "maleExitWeight",
  "Peso de venda — fêmeas": "femaleExitWeight",
};

const numericKeys = Object.keys(NUMERIC_DEFAULTS) as NumericKey[];

export function serializeState(
  state: CalculatorState,
  arroba: ArrobaPrices,
): SharedCalculatorData {
  const input = (label: string, value: number): SharedCalculatorField => ({
    label,
    value: String(value),
    type: "input",
  });
  const select = (label: string, value: string): SharedCalculatorField => ({
    label,
    value,
    type: "select",
  });

  return {
    fields: [
      select("systemId", state.systemId),
      select("saleChannel", state.saleChannel),
      select("leanCategory", state.leanCategory),
      select("includeMatrixCosts", state.includeMatrixCosts ? "sim" : "nao"),
      select("cityKey", arroba.cityKey),
      // Freeze the prices so the link keeps showing the result that was shared.
      input("manualMaleArroba", arroba.male),
      input("manualFemaleArroba", arroba.female),
      ...numericKeys.map((key) => input(key, state[key])),
      ...SYSTEM_IDS.flatMap((id) =>
        SETTING_KEYS.map((key) =>
          input(`${id}.${key}`, state.systems[id][key]),
        ),
      ),
    ],
  };
}

export function deserializeState(data: SharedCalculatorData): CalculatorState {
  const state = createDefaultState();
  const values = new Map(
    data.fields.map((field) => [field.label, field.value]),
  );

  const readNumber = (label: string, max = Number.MAX_SAFE_INTEGER) => {
    const raw = values.get(label);
    if (raw === undefined || raw.trim() === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : null;
  };
  const setNumber = (key: NumericKey, label: string) => {
    const value = readNumber(label, PERCENT_KEYS.has(key) ? 100 : undefined);
    if (value !== null) state[key] = value;
  };
  const setSetting = (
    id: SystemId,
    key: keyof SystemSettings,
    label: string,
  ) => {
    const value = readNumber(label, key === "months" ? MAX_MONTHS : undefined);
    if (value === null) return;
    state.systems[id][key] =
      key === "months" ? Math.max(1, Math.round(value)) : value;
  };

  const systemId = values.get("systemId") ?? values.get("Sistema produtivo");
  state.systemId = SYSTEM_IDS.find((id) => id === systemId) ?? state.systemId;
  const channel = values.get("saleChannel") ?? values.get("Canal de venda");
  if (channel === "pecuarista") state.saleChannel = channel;
  if (values.get("leanCategory") === "novilhos") {
    state.leanCategory = "novilhos";
  }
  state.includeMatrixCosts = values.get("includeMatrixCosts") === "sim";
  state.cityKey =
    values.get("cityKey") ?? values.get("Cidade da cotação") ?? "";
  state.manualMaleArroba = readNumber("manualMaleArroba");
  state.manualFemaleArroba = readNumber("manualFemaleArroba");

  for (const [label, key] of Object.entries(LEGACY_LABELS)) {
    setNumber(key, label);
  }
  for (const [label, key] of Object.entries(LEGACY_SETTINGS)) {
    setSetting(state.systemId, key, label);
  }
  // The old slider label contained the percentages themselves.
  for (const label of values.keys()) {
    if (label.startsWith("Distribuição do lote")) {
      setNumber("femalePercent", label);
    }
  }

  for (const key of numericKeys) setNumber(key, key);
  for (const id of SYSTEM_IDS) {
    for (const key of SETTING_KEYS) setSetting(id, key, `${id}.${key}`);
  }

  return state;
}
