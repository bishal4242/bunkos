/**
 * BUNA menu — extracted from the public website https://www.buna-cs.fr
 * Consulted: 2026-12-09. All prices are TTC (VAT included), in euro cents.
 *
 * Rules applied during extraction:
 *  - Names, prices, compositions and supplements are copied from the website.
 *  - Nothing the website does not state is asserted. Where the website is silent
 *    (allergens, plant-milk types, syrup flavours, VAT rate, which drinks each option
 *    applies to) the product carries a `reviewNotes` entry and is imported as
 *    PENDING_APPROVAL. Nothing is visible to customers until management approves it.
 *  - English names/descriptions are translations of the French text and should be
 *    proof-read by management.
 *  - No product photography is imported: BUNA must upload images it has the rights to.
 */

export const MENU_SOURCE = "https://www.buna-cs.fr (consulted 2026-12-09)";

export type SeedOptionValue = {
  key: string;
  nameFr: string;
  nameEn: string;
  priceDeltaCents: number;
  isDefault?: boolean;
};

export type SeedOption = {
  key: string;
  nameFr: string;
  nameEn: string;
  selection: "SINGLE" | "MULTIPLE";
  required: boolean;
  minSelect: number;
  maxSelect: number;
  values: SeedOptionValue[];
  reviewNote?: string;
};

export type SeedVariant = { key: string; nameFr: string; nameEn: string; priceCents: number; isDefault?: boolean };

export type SeedProduct = {
  slug: string;
  nameFr: string;
  nameEn: string;
  priceCents: number;
  descriptionFr?: string;
  descriptionEn?: string;
  requiresKitchen?: boolean;
  variants?: SeedVariant[];
  options?: SeedOption[];
  reviewNotes?: string[];
};

export type SeedCategory = { slug: string; nameFr: string; nameEn: string; products: SeedProduct[] };

// ───────── Supplements published on the website ("Options et suppléments") ─────────

const PLANT_MILK: SeedOption = {
  key: "plant-milk",
  nameFr: "Lait végétal",
  nameEn: "Plant-based milk",
  selection: "SINGLE",
  required: false,
  minSelect: 0,
  maxSelect: 1,
  values: [{ key: "plant-milk", nameFr: "Lait végétal", nameEn: "Plant-based milk", priceDeltaCents: 50 }],
  reviewNote: "Lait végétal +0,50 € publié ; types de lait et boissons concernées à confirmer",
};

const EXTRA_SHOT: SeedOption = {
  key: "extra-shot",
  nameFr: "Extra shot",
  nameEn: "Extra shot",
  selection: "SINGLE",
  required: false,
  minSelect: 0,
  maxSelect: 1,
  values: [{ key: "extra-shot", nameFr: "Extra shot", nameEn: "Extra espresso shot", priceDeltaCents: 50 }],
  reviewNote: "Extra shot +0,50 € publié ; boissons concernées à confirmer",
};

const SYRUP: SeedOption = {
  key: "syrup",
  nameFr: "Sirop",
  nameEn: "Syrup",
  selection: "SINGLE",
  required: false,
  minSelect: 0,
  maxSelect: 1,
  values: [{ key: "syrup", nameFr: "Sirop", nameEn: "Syrup", priceDeltaCents: 25 }],
  reviewNote: "Sirop +0,25 € publié ; parfums non publiés, à définir par la direction",
};

const ORANGE_JUICE_ADDON: SeedOption = {
  key: "orange-juice",
  nameFr: "Jus d'orange pressé",
  nameEn: "Freshly squeezed orange juice",
  selection: "SINGLE",
  required: false,
  minSelect: 0,
  maxSelect: 1,
  values: [{ key: "orange-juice", nameFr: "Jus d'orange pressé en plus", nameEn: "Add a fresh orange juice", priceDeltaCents: 250 }],
};

const HOT_DRINK_CHOICE: SeedOption = {
  key: "hot-drink",
  nameFr: "Boisson chaude au choix",
  nameEn: "Hot drink of your choice",
  selection: "SINGLE",
  required: true,
  minSelect: 1,
  maxSelect: 1,
  values: [
    { key: "espresso", nameFr: "Espresso", nameEn: "Espresso", priceDeltaCents: 0, isDefault: true },
    { key: "cafe-allonge", nameFr: "Café allongé", nameEn: "Long black", priceDeltaCents: 0 },
    { key: "americano", nameFr: "Americano", nameEn: "Americano", priceDeltaCents: 0 },
    { key: "cappuccino", nameFr: "Cappuccino", nameEn: "Cappuccino", priceDeltaCents: 0 },
    { key: "latte", nameFr: "Latte", nameEn: "Latte", priceDeltaCents: 0 },
  ],
  reviewNote: "« Une boisson chaude au choix » publié ; liste exacte des boissons incluses et suppléments éventuels à confirmer",
};

const MILK_COFFEE = [PLANT_MILK, EXTRA_SHOT, SYRUP];
const LATTE_OPTIONS = [PLANT_MILK, SYRUP];
const TO_CONFIRM_ALLERGENS = "Allergènes non publiés : à renseigner et vérifier";

export const BUNA_MENU: SeedCategory[] = [
  {
    slug: "classiques",
    nameFr: "Classiques",
    nameEn: "Classics",
    products: [
      { slug: "espresso", nameFr: "Espresso", nameEn: "Espresso", priceCents: 250, options: [EXTRA_SHOT, SYRUP] },
      { slug: "double-espresso", nameFr: "Double espresso", nameEn: "Double espresso", priceCents: 350, options: [SYRUP] },
      { slug: "cafe-allonge", nameFr: "Café allongé", nameEn: "Long black", priceCents: 250, options: [EXTRA_SHOT, SYRUP] },
      { slug: "americano", nameFr: "Americano", nameEn: "Americano", priceCents: 350, options: [EXTRA_SHOT, SYRUP] },
      { slug: "filtre", nameFr: "Filtre", nameEn: "Filter coffee", priceCents: 350, options: [SYRUP] },
      { slug: "cafe-noisette", nameFr: "Café noisette", nameEn: "Café noisette", priceCents: 350, options: MILK_COFFEE },
      { slug: "macchiato", nameFr: "Macchiato", nameEn: "Macchiato", priceCents: 350, options: MILK_COFFEE },
      { slug: "cortado", nameFr: "Cortado", nameEn: "Cortado", priceCents: 400, options: MILK_COFFEE },
      { slug: "cappuccino", nameFr: "Cappuccino", nameEn: "Cappuccino", priceCents: 450, options: MILK_COFFEE },
      { slug: "flat-white", nameFr: "Flat white", nameEn: "Flat white", priceCents: 450, options: MILK_COFFEE },
      { slug: "latte", nameFr: "Latte", nameEn: "Latte", priceCents: 500, options: MILK_COFFEE },
    ],
  },
  {
    slug: "atypiques",
    nameFr: "Atypiques",
    nameEn: "Signature drinks",
    products: [
      { slug: "honeycino", nameFr: "Honeycino", nameEn: "Honeycino", priceCents: 550, descriptionFr: "Double espresso et miel", descriptionEn: "Double espresso and honey", options: MILK_COFFEE },
      { slug: "matcha-latte", nameFr: "Matcha latte", nameEn: "Matcha latte", priceCents: 550, descriptionFr: "Fine poudre de thé vert japonais (tencha), cultivé à l'ombre et broyé à la meule de pierre", descriptionEn: "Fine Japanese green tea powder (tencha), shade-grown and stone-ground", options: LATTE_OPTIONS },
      { slug: "ube-latte", nameFr: "Ube latte", nameEn: "Ube latte", priceCents: 550, descriptionFr: "Igname violette des Philippines, au goût doux de vanille et de noisette", descriptionEn: "Purple yam from the Philippines, with a soft vanilla and hazelnut taste", options: LATTE_OPTIONS },
      { slug: "golden-latte", nameFr: "Golden latte", nameEn: "Golden latte", priceCents: 550, descriptionFr: "Curcuma, gingembre, poivre", descriptionEn: "Turmeric, ginger, pepper", options: LATTE_OPTIONS },
      { slug: "chai-latte", nameFr: "Chai latte", nameEn: "Chai latte", priceCents: 550, descriptionFr: "Thé noir, épices (cannelle, cardamome, gingembre, clou de girofle, poivre) et lait moussé", descriptionEn: "Black tea, spices (cinnamon, cardamom, ginger, clove, pepper) and frothed milk", options: LATTE_OPTIONS },
      { slug: "blue-latte", nameFr: "Blue latte", nameEn: "Blue latte", priceCents: 550, descriptionFr: "Spiruline, coco", descriptionEn: "Spirulina, coconut", options: LATTE_OPTIONS },
      { slug: "pink-latte", nameFr: "Pink latte", nameEn: "Pink latte", priceCents: 550, descriptionFr: "Betterave, cacao brut", descriptionEn: "Beetroot, raw cacao", options: LATTE_OPTIONS },
      { slug: "hot-chocolate", nameFr: "Hot chocolate", nameEn: "Hot chocolate", priceCents: 550, options: LATTE_OPTIONS },
      { slug: "cinnamon-hot-chocolate", nameFr: "Cinnamon hot chocolate", nameEn: "Cinnamon hot chocolate", priceCents: 550, options: LATTE_OPTIONS },
      { slug: "mocha", nameFr: "Mocha", nameEn: "Mocha", priceCents: 550, descriptionFr: "Chocolat et double espresso", descriptionEn: "Chocolate and double espresso", options: MILK_COFFEE },
      { slug: "white-mocha", nameFr: "White mocha", nameEn: "White mocha", priceCents: 550, descriptionFr: "Chocolat blanc et double espresso", descriptionEn: "White chocolate and double espresso", options: MILK_COFFEE },
    ],
  },
  {
    slug: "iced-drinks",
    nameFr: "Iced drinks",
    nameEn: "Iced drinks",
    products: [
      { slug: "iced-americano", nameFr: "Iced americano", nameEn: "Iced americano", priceCents: 400, options: [EXTRA_SHOT, SYRUP] },
      { slug: "iced-latte", nameFr: "Iced latte", nameEn: "Iced latte", priceCents: 550, options: MILK_COFFEE },
      { slug: "iced-chocolate", nameFr: "Iced chocolate", nameEn: "Iced chocolate", priceCents: 550, options: LATTE_OPTIONS },
      {
        slug: "iced-matcha",
        nameFr: "Iced matcha",
        nameEn: "Iced matcha",
        priceCents: 550,
        variants: [
          { key: "original", nameFr: "Original", nameEn: "Original", priceCents: 550, isDefault: true },
          { key: "coco", nameFr: "Coco", nameEn: "Coconut", priceCents: 650 },
          { key: "fraise", nameFr: "Fraise", nameEn: "Strawberry", priceCents: 650 },
          { key: "mangue", nameFr: "Mangue", nameEn: "Mango", priceCents: 650 },
        ],
        options: LATTE_OPTIONS,
        reviewNotes: ["Le site mentionne aussi une version vanille sans prix : à confirmer avant ajout"],
      },
      { slug: "iced-ube", nameFr: "Iced ube", nameEn: "Iced ube", priceCents: 600, options: LATTE_OPTIONS },
      { slug: "iced-chai", nameFr: "Iced chai", nameEn: "Iced chai", priceCents: 550, options: LATTE_OPTIONS },
      { slug: "cold-brew", nameFr: "Cold brew", nameEn: "Cold brew", priceCents: 600, options: [SYRUP] },
      { slug: "ice-tea", nameFr: "Ice tea", nameEn: "Iced tea", priceCents: 450 },
    ],
  },
  {
    slug: "thes-infusions",
    nameFr: "Thés & infusions",
    nameEn: "Teas & infusions",
    products: [
      { slug: "the-vert-aurore-boreale", nameFr: "Thé vert Aurore boréale", nameEn: "Aurore boréale green tea", priceCents: 490, descriptionFr: "Thé vert bio, morceaux de mangue et pétales de rose", descriptionEn: "Organic green tea, mango pieces and rose petals", reviewNotes: ["Description reformulée depuis le site : texte exact à valider"] },
      { slug: "the-blanc-vanille-rose", nameFr: "Thé blanc Vanille – Rose", nameEn: "Vanilla – Rose white tea", priceCents: 490, descriptionFr: "Thé blanc bio, pétales de rose et vanille", descriptionEn: "Organic white tea, rose petals and vanilla", reviewNotes: ["Description reformulée depuis le site : texte exact à valider"] },
      { slug: "the-noir-eu4ria", nameFr: "Thé noir Eu4ria", nameEn: "Eu4ria black tea", priceCents: 450, descriptionFr: "Thé noir de Ceylan (bio)", descriptionEn: "Organic Ceylon black tea" },
      { slug: "infusion-4-saisons", nameFr: "Infusion Les 4 saisons", nameEn: "Les 4 saisons infusion", priceCents: 490, descriptionFr: "Rooibos bio, feuille de mûre, raisin et écorce d'orange", descriptionEn: "Organic rooibos, blackberry leaf, grape and orange peel", reviewNotes: ["Description reformulée depuis le site : texte exact à valider"] },
    ],
  },
  {
    slug: "jus-presses",
    nameFr: "Jus pressés",
    nameEn: "Fresh juices",
    products: [
      { slug: "jus-orange", nameFr: "Jus d'orange", nameEn: "Orange juice", priceCents: 450 },
      { slug: "jus-pomme", nameFr: "Jus de pomme", nameEn: "Apple juice", priceCents: 450 },
      { slug: "citronnade", nameFr: "Citronnade", nameEn: "Lemonade", priceCents: 450 },
      { slug: "bunny-boost", nameFr: "Bunny Boost", nameEn: "Bunny Boost", priceCents: 550, descriptionFr: "Carotte, orange, gingembre", descriptionEn: "Carrot, orange, ginger" },
      { slug: "martian-elixir", nameFr: "Martian Elixir", nameEn: "Martian Elixir", priceCents: 600, descriptionFr: "Pomme, concombre, citron vert", descriptionEn: "Apple, cucumber, lime" },
      { slug: "mystic-violet", nameFr: "Mystic Violet", nameEn: "Mystic Violet", priceCents: 600, descriptionFr: "Ananas, betterave, citron vert", descriptionEn: "Pineapple, beetroot, lime" },
    ],
  },
  {
    slug: "patisseries",
    nameFr: "Pâtisseries",
    nameEn: "Pastries",
    products: [
      { slug: "banana-bread", nameFr: "Banana bread", nameEn: "Banana bread", priceCents: 450 },
      { slug: "brownie-pistache", nameFr: "Brownie pistache", nameEn: "Pistachio brownie", priceCents: 450 },
      { slug: "cookie-chocolat", nameFr: "Cookie au chocolat", nameEn: "Chocolate cookie", priceCents: 350 },
      { slug: "carrot-cake", nameFr: "Carrot cake", nameEn: "Carrot cake", priceCents: 500 },
      { slug: "pain-au-chocolat", nameFr: "Pain au chocolat", nameEn: "Pain au chocolat", priceCents: 250 },
      { slug: "croissant", nameFr: "Croissant", nameEn: "Croissant", priceCents: 220 },
      { slug: "scone-nature", nameFr: "Scone nature", nameEn: "Plain scone", priceCents: 350 },
    ],
  },
  {
    slug: "sandwichs-salades",
    nameFr: "Sandwichs & salades",
    nameEn: "Sandwiches & salads",
    products: [
      { slug: "club-poulet", nameFr: "Club Poulet", nameEn: "Chicken club", priceCents: 1200, requiresKitchen: true, descriptionFr: "Poulet mariné maison, œufs bio, avocat, tomates… Servi avec pommes de terre rôties", descriptionEn: "House-marinated chicken, organic eggs, avocado, tomatoes… Served with roast potatoes", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "club-oeufs-bacon", nameFr: "Club Œufs & Bacon", nameEn: "Eggs & bacon club", priceCents: 1200, requiresKitchen: true, descriptionFr: "Bacon, œufs au plat bio, cheddar, oignons rouges pickles… Servi avec pommes de terre rôties", descriptionEn: "Bacon, organic fried eggs, cheddar, pickled red onions… Served with roast potatoes", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "club-saumon", nameFr: "Club Saumon", nameEn: "Salmon club", priceCents: 1350, requiresKitchen: true, descriptionFr: "Saumon mariné maison, tomates, salade romaine… Servi avec pommes de terre rôties", descriptionEn: "House-marinated salmon, tomatoes, romaine… Served with roast potatoes", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "club-thon-mayo", nameFr: "Club Thon mayo", nameEn: "Tuna mayo club", priceCents: 1350, requiresKitchen: true, descriptionFr: "Thon, mayonnaise maison, tomates, salade romaine… Servi avec pommes de terre rôties", descriptionEn: "Tuna, house mayonnaise, tomatoes, romaine… Served with roast potatoes", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "salade-cesar", nameFr: "Salade César", nameEn: "Caesar salad", priceCents: 1150, requiresKitchen: true, descriptionFr: "Poulet mariné maison, salade romaine, parmesan, tomates…", descriptionEn: "House-marinated chicken, romaine, parmesan, tomatoes…", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "salade-quinoa-poulet", nameFr: "Salade Quinoa poulet", nameEn: "Quinoa chicken salad", priceCents: 1150, requiresKitchen: true, descriptionFr: "Salade verte, quinoa bio, émincé de poulet grillé…", descriptionEn: "Green salad, organic quinoa, sliced grilled chicken…", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "salade-saumon-fume", nameFr: "Salade Saumon fumé", nameEn: "Smoked salmon salad", priceCents: 1400, requiresKitchen: true, descriptionFr: "Quinoa, saumon fumé, cacahuètes, avocat…", descriptionEn: "Quinoa, smoked salmon, peanuts, avocado…", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
    ],
  },
  {
    slug: "pancakes-toasts",
    nameFr: "Pancakes & toasts",
    nameEn: "Pancakes & toasts",
    products: [
      { slug: "pancakes-americain", nameFr: "Pancakes américain", nameEn: "American pancakes", priceCents: 1600, requiresKitchen: true, descriptionFr: "Œuf au plat, bacon, sirop d'érable", descriptionEn: "Fried egg, bacon, maple syrup" },
      { slug: "pancakes-norvegienne", nameFr: "Pancakes norvégienne", nameEn: "Norwegian pancakes", priceCents: 1600, requiresKitchen: true, descriptionFr: "Saumon fumé, fromage frais, herbes fraîches, sirop d'érable", descriptionEn: "Smoked salmon, cream cheese, fresh herbs, maple syrup" },
      { slug: "pancakes-caramel", nameFr: "Pancakes caramel", nameEn: "Caramel pancakes", priceCents: 1500, requiresKitchen: true, descriptionFr: "Caramel salé, crème fouettée, noix, banane", descriptionEn: "Salted caramel, whipped cream, walnuts, banana" },
      { slug: "pancakes-fruits", nameFr: "Pancakes fruits", nameEn: "Fruit pancakes", priceCents: 1500, requiresKitchen: true, descriptionFr: "Fruits de saison, sirop d'érable, crème fouettée", descriptionEn: "Seasonal fruit, maple syrup, whipped cream" },
      { slug: "avocado-toast", nameFr: "Avocado Toast", nameEn: "Avocado toast", priceCents: 1400, requiresKitchen: true, descriptionFr: "Pain de campagne, avocat, feta…", descriptionEn: "Country bread, avocado, feta…", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "salmon-toast", nameFr: "Salmon Toast", nameEn: "Salmon toast", priceCents: 1500, requiresKitchen: true, descriptionFr: "Pain de campagne, saumon, cream cheese…", descriptionEn: "Country bread, salmon, cream cheese…", reviewNotes: ["Composition tronquée sur le site (« … ») : liste complète à fournir"] },
      { slug: "toast-mix", nameFr: "Toast Mix", nameEn: "Toast mix", priceCents: 1500, requiresKitchen: true, descriptionFr: "Un avocado toast et un salmon toast, chacun avec son œuf mollet", descriptionEn: "One avocado toast and one salmon toast, each with a soft-boiled egg" },
    ],
  },
  {
    slug: "bagels-oeufs",
    nameFr: "Bagels & œufs",
    nameEn: "Bagels & eggs",
    products: [
      { slug: "bagel-cream-cheese", nameFr: "Bagel cream cheese", nameEn: "Cream cheese bagel", priceCents: 350, requiresKitchen: true, descriptionFr: "Bagel nature, fromage frais", descriptionEn: "Plain bagel, cream cheese" },
      { slug: "bagel-saumon", nameFr: "Bagel saumon", nameEn: "Salmon bagel", priceCents: 1100, requiresKitchen: true, descriptionFr: "Saumon fumé, fromage frais, concombre, salade fraîche", descriptionEn: "Smoked salmon, cream cheese, cucumber, fresh salad" },
      { slug: "bagel-poulet", nameFr: "Bagel poulet", nameEn: "Chicken bagel", priceCents: 1050, requiresKitchen: true, descriptionFr: "Poulet mariné, mayonnaise maison, salade fraîche", descriptionEn: "Marinated chicken, house mayonnaise, fresh salad" },
      { slug: "bagel-thon", nameFr: "Bagel thon", nameEn: "Tuna bagel", priceCents: 1000, requiresKitchen: true, descriptionFr: "Thon mariné, mayonnaise maison, salade fraîche", descriptionEn: "Marinated tuna, house mayonnaise, fresh salad" },
      { slug: "oeufs-brouilles", nameFr: "Œufs brouillés", nameEn: "Scrambled eggs", priceCents: 1150, requiresKitchen: true },
      { slug: "oeufs-au-plat", nameFr: "Œufs au plat", nameEn: "Fried eggs", priceCents: 1150, requiresKitchen: true },
    ],
  },
  {
    slug: "breakfast",
    nameFr: "Breakfast",
    nameEn: "Breakfast",
    products: [
      {
        slug: "scramble-morning",
        nameFr: "Scramble Morning",
        nameEn: "Scramble Morning",
        priceCents: 1500,
        requiresKitchen: true,
        descriptionFr: "Œufs brouillés, pain baltique toasté et une boisson chaude au choix",
        descriptionEn: "Scrambled eggs, toasted Baltic bread and a hot drink of your choice",
        options: [HOT_DRINK_CHOICE, ORANGE_JUICE_ADDON],
      },
      {
        slug: "breakfast-bliss",
        nameFr: "Breakfast Bliss",
        nameEn: "Breakfast Bliss",
        priceCents: 1750,
        requiresKitchen: true,
        descriptionFr: "Toast saumon ou avocat et une boisson chaude au choix",
        descriptionEn: "Salmon or avocado toast and a hot drink of your choice",
        options: [
          {
            key: "toast",
            nameFr: "Toast",
            nameEn: "Toast",
            selection: "SINGLE",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            values: [
              { key: "saumon", nameFr: "Toast saumon", nameEn: "Salmon toast", priceDeltaCents: 0, isDefault: true },
              { key: "avocat", nameFr: "Toast avocat", nameEn: "Avocado toast", priceDeltaCents: 0 },
            ],
          },
          HOT_DRINK_CHOICE,
          ORANGE_JUICE_ADDON,
        ],
      },
      {
        slug: "early-flavors",
        nameFr: "Early Flavors",
        nameEn: "Early Flavors",
        priceCents: 2500,
        requiresKitchen: true,
        descriptionFr: "Saumon fumé ou bacon, 2 œufs au plat, ½ avocat, pain baltique bio toasté, croissant, jus d'orange pressé et une boisson chaude au choix",
        descriptionEn: "Smoked salmon or bacon, 2 fried eggs, ½ avocado, toasted organic Baltic bread, croissant, fresh orange juice and a hot drink of your choice",
        options: [
          {
            key: "protein",
            nameFr: "Saumon fumé ou bacon",
            nameEn: "Smoked salmon or bacon",
            selection: "SINGLE",
            required: true,
            minSelect: 1,
            maxSelect: 1,
            values: [
              { key: "saumon-fume", nameFr: "Saumon fumé", nameEn: "Smoked salmon", priceDeltaCents: 0, isDefault: true },
              { key: "bacon", nameFr: "Bacon", nameEn: "Bacon", priceDeltaCents: 0 },
            ],
          },
          HOT_DRINK_CHOICE,
        ],
      },
    ],
  },
];

/** Opening hours published on the website (Europe/Paris). ISO weekday 1 = Monday. */
export const BUNA_HOURS = {
  SHOP: [1, 2, 3, 4, 5].map((d) => ({ weekday: d, opensAt: "08:00", closesAt: "19:00" })).concat(
    [6, 7].map((d) => ({ weekday: d, opensAt: "09:00", closesAt: "19:00" })),
  ),
  KITCHEN: [1, 2, 3, 4, 5].map((d) => ({ weekday: d, opensAt: "08:00", closesAt: "15:30" })).concat(
    [6, 7].map((d) => ({ weekday: d, opensAt: "09:00", closesAt: "16:30" })),
  ),
} as const;

/** Notes that apply to every imported product until management confirms them. */
export const GLOBAL_REVIEW_NOTES = [
  TO_CONFIRM_ALLERGENS,
  "Taux de TVA à confirmer par la direction / l'expert-comptable",
];

/** EU Regulation 1169/2011 Annex II — the 14 regulated allergens (regulatory reference list, not product data). */
export const EU_ALLERGENS = [
  { code: "GLUTEN", nameFr: "Céréales contenant du gluten", nameEn: "Cereals containing gluten" },
  { code: "CRUSTACEANS", nameFr: "Crustacés", nameEn: "Crustaceans" },
  { code: "EGGS", nameFr: "Œufs", nameEn: "Eggs" },
  { code: "FISH", nameFr: "Poissons", nameEn: "Fish" },
  { code: "PEANUTS", nameFr: "Arachides", nameEn: "Peanuts" },
  { code: "SOY", nameFr: "Soja", nameEn: "Soybeans" },
  { code: "MILK", nameFr: "Lait", nameEn: "Milk" },
  { code: "NUTS", nameFr: "Fruits à coque", nameEn: "Tree nuts" },
  { code: "CELERY", nameFr: "Céleri", nameEn: "Celery" },
  { code: "MUSTARD", nameFr: "Moutarde", nameEn: "Mustard" },
  { code: "SESAME", nameFr: "Graines de sésame", nameEn: "Sesame seeds" },
  { code: "SULPHITES", nameFr: "Anhydride sulfureux et sulfites", nameEn: "Sulphur dioxide and sulphites" },
  { code: "LUPIN", nameFr: "Lupin", nameEn: "Lupin" },
  { code: "MOLLUSCS", nameFr: "Mollusques", nameEn: "Molluscs" },
] as const;
