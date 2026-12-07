/**
 * Seeds the database.
 *
 *   npm run db:seed                 development: sample content switched ON, plus three dev staff logins
 *   npm run db:seed -- --production launch: the same structure, but the sample Christmas menu is NOT live,
 *                                   sample offers are hidden, and no staff accounts are created
 *                                   (create the owner with `npm run admin:create`).
 *
 * Everything marked "sample" (prices, dishes, offers, table counts, section descriptions,
 * service times) is a placeholder for the restaurant to confirm in the admin. Safe to re-run:
 * it only fills tables that are empty.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const production = process.argv.includes("--production");

async function main() {
  if ((await prisma.section.count()) === 0) {
    const sections = [
      { slug: "bar-side", name: "Bar side", blurb: "Beside the Highlander Bar, where the evening tends to begin. The liveliest tables in the house.", tables: [2, 2, 4, 4, 4, 6] },
      { slug: "west-wing", name: "West Wing", blurb: "A panelled dining room with round tables, well suited to family lunches and long conversations.", tables: [2, 4, 4, 6, 6, 8, 10] },
      { slug: "east-wing", name: "East Wing", blurb: "The lantern-lit verandah, with the garden just beyond the glass.", tables: [2, 2, 4, 4, 6, 6, 8] },
      { slug: "clairmont-side", name: "Clairmont side", blurb: "Set a little apart from the main rooms. A good choice for a private celebration.", tables: [4, 4, 6, 8, 10] },
    ];
    for (const [i, s] of sections.entries()) {
      await prisma.section.create({ data: { slug: s.slug, name: s.name, blurb: s.blurb, sortOrder: i, tables: { create: s.tables.map((seats, j) => ({ name: `${s.name.split(" ")[0][0]}${s.name.split(" ")[1]?.[0]?.toUpperCase() ?? ""}${j + 1}`, seats, sortOrder: j })) } } });
    }
    console.log("✓ sections and tables (sample capacities)");
  }

  if ((await prisma.service.count()) === 0) {
    const all = [0, 1, 2, 3, 4, 5, 6];
    await prisma.service.createMany({
      data: [
        { key: "lunch", name: "Lunch", startTime: "12:00", endTime: "14:30", slotMinutes: 30, days: all, sortOrder: 0 },
        { key: "tea", name: "Afternoon tea", startTime: "15:00", endTime: "16:30", slotMinutes: 30, days: all, sortOrder: 1 },
        { key: "dinner", name: "Dinner", startTime: "18:30", endTime: "21:00", slotMinutes: 30, days: all, sortOrder: 2 },
      ],
    });
    console.log("✓ services (sample times)");
  }

  if ((await prisma.specialDate.count()) === 0) {
    const y = new Date().getUTCFullYear();
    await prisma.specialDate.createMany({
      data: [
        { date: `${y}-12-24`, kind: "SPECIAL", label: "Christmas Eve", note: "Christmas Eve at The Lord Erroll.", closedServices: [] },
        { date: `${y}-12-25`, kind: "SPECIAL", label: "Christmas Day", note: "On Christmas Day we serve the Christmas menu only.", closedServices: ["tea"], setMenuOnly: true },
        { date: `${y}-12-31`, kind: "SPECIAL", label: "New Year's Eve", note: "See the old year out with us.", closedServices: [] },
      ],
    });
    console.log("✓ special dates");
  }

  if ((await prisma.menuCourse.count()) === 0) {
    const menu: [string, [string, string, string[], number?][]][] = [
      ["The Apéritif – Amuse-Bouche", [
        ["Winter Truffle Kiss", "Wild Mushroom & Black Truffle Tartlet, Aged Parmesan Crisp, Delicate Herb Oil and Truffle Espuma", []],
      ]],
      ["Sea & Land Elegance – Starter", [
        ["Crispy Alligator Salad", "Crispy Alligator Medallions, Citrus Segments, Avocado Silk, Pickled Shallots, Microgreens and Tamarind–Honey Vinaigrette", []],
        ["The Royal Prawn Cake", "Golden Pan-Seared Prawn Cake, Confit Lemon, Delicate Salmon Caviar and Saffron Rémoulade", []],
        ["A Christmas Garden", "Honey-Roasted Pear, Whipped Blue Cheese, Caramelised Walnuts, Pomegranate Pearls, Baby Leaves and Aged Balsamic Reduction", ["contains-nuts"]],
      ]],
      ["The Festive Soup", [
        ["Roasted Butternut & Pecan Velouté", "Slow-Roasted Butternut, Toasted Pecans, Maple Cream, Spiced Cranberry Relish and Pumpkin Seed Crumble", ["contains-nuts"]],
      ]],
      ["The Palate Awakener", [
        ["Pomegranate & Cranberry Champagne Granita", "Champagne Granita, Fresh Pomegranate Pearls, Cranberry Reduction and a Hint of Rose and Lime", []],
      ]],
      ["The Christmas Grand Main", [
        ["The Lord Erroll Beef Wellington", "Perfectly Cooked Beef Fillet wrapped in Mushroom Duxelles and Golden Puff Pastry, Truffled Jus, Pommes Anna, Glazed Baby Carrots and Buttered Fine Green Beans", []],
        ["Christmas Duck Royale", "Roasted Smoked Duck Breast, Orange-Infused Sweet Potato Purée, Pumpkin and Cottage Cheese Dumpling, Baby Spinach and Vanilla-Orange Jus", []],
        ["Ocean Royale", "Teriyaki-glazed Crispy-Skin Salmon, Butter-Poached King Prawns, Silky Rocket Purée and Beurre Blanc", []],
      ]],
      ["The Grand Finale – A Christmas Surprise", [
        ["The Lord Erroll Christmas Sphere", "A Magnificent Valrhona Chocolate Dome filled with Spiced Christmas Chocolate Mousse, Cranberry and Raspberry Compote, Candied Hazelnut Praline and Madagascan Vanilla Bean Ice Cream. Finished Tableside with Warm Cinnamon-Spiced Chocolate Sauce, and Accompanied by Miniature Christmas Petits Fours.", ["contains-nuts"]],
      ]],
    ];
    for (const [i, [name, dishes]] of menu.entries()) {
      await prisma.menuCourse.create({ data: { name, sortOrder: i, dishes: { create: dishes.map(([n, d, tags, sup], j) => ({ name: n, description: d, tags, supplementKes: sup ?? 0, sortOrder: j })) } } });
    }
    await prisma.setting.upsert({
      where: { key: "menu" },
      update: {},
      create: { key: "menu", value: { live: !production, title: "The Christmas Menu", intro: "A Six-Course Culinary Journey", pricePerHeadKes: 8500, note: "Please tell us about any allergies when you book. Dishes may change with the market.", sample: true } },
    });
    console.log(`✓ Christmas menu (SAMPLE dishes and price; ${production ? "not live" : "live for development"})`);
  }

  if ((await prisma.addOn.count()) === 0) {
    await prisma.addOn.createMany({
      data: [
        { name: "Festive drinks package", description: "A glass of sparkling on arrival, and house wine, beer and soft drinks with your meal.", kind: "DRINKS", unit: "PER_GUEST", priceKes: 2500, sortOrder: 0 },
        { name: "Bottle of sparkling wine", description: "Chilled and waiting at your table.", kind: "DRINKS", unit: "PER_ITEM", priceKes: 4500, sortOrder: 1 },
        { name: "Celebration cake (1 kg)", description: "Baked for your party, with a message of your choice. Tell us the flavour and wording in your special requests.", kind: "CAKE", unit: "PER_ITEM", priceKes: 3500, sortOrder: 2 },
        { name: "Table flowers and festive décor", description: "Fresh flowers and candles, arranged before you arrive.", kind: "EXTRA", unit: "PER_ITEM", priceKes: 3000, sortOrder: 3 },
      ],
    });
    console.log("✓ add-ons (SAMPLE prices)");
  }

  if ((await prisma.offer.count()) === 0) {
    const y = new Date().getUTCFullYear();
    await prisma.offer.createMany({
      data: [
        { title: "Christmas Day Lunch", summary: "A six-course culinary journey, from the Winter Truffle Kiss to The Lord Erroll Christmas Sphere, finished tableside.", priceLabel: "KES 8,500 per guest", occasion: "christmas", imageUrl: "/images/dining-round.jpg", validFrom: null, validTo: `${y}-12-25`, sortOrder: 0, sample: true, active: !production },
        { title: "The Office Party Table", summary: "The Christmas menu and a festive drinks package for your whole team, at one long table.", priceLabel: "From KES 8,000 per guest", occasion: "office-party", imageUrl: "/images/dining-long.jpg", validFrom: null, validTo: `${y}-12-23`, sortOrder: 1, sample: true, active: !production },
        { title: "New Year's Eve Dinner", summary: "Dinner on the verandah, a glass of sparkling at midnight and the Highlander Bar open late.", priceLabel: "Booking now", occasion: "friends", imageUrl: "/images/verandah-1.jpg", validFrom: null, validTo: `${y}-12-31`, sortOrder: 2, sample: true, active: !production },
      ],
    });
    console.log(`✓ offers (SAMPLE; ${production ? "hidden" : "visible for development"})`);
  }

  if ((await prisma.photo.count()) === 0) {
    const photos: [string, string, string][] = [
      ["verandah-1", "The verandah at dusk, lanterns lit and tables laid", "verandah"],
      ["dining-round", "A round table laid for eight in the dining room", "dining"],
      ["bar-glasses", "Glasses hanging above the Highlander Bar", "bar"],
      ["garden", "The lawn and gardens in the morning sun", "garden"],
      ["verandah-3", "A verandah table among the plants", "verandah"],
      ["dining-long", "The panelled dining room, set for dinner", "dining"],
      ["bar-shelves", "Whiskies and spirits behind the Highlander Bar", "bar"],
      ["dining-hall", "The main dining room beneath the skylight", "dining"],
      ["verandah-2", "Evening on the verandah", "verandah"],
      ["table-detail", "Fresh flowers on a laid table", "dining"],
      ["bar-cocktails", "The cocktail board at the Highlander Bar", "bar"],
      ["dining-fireplace", "A table by the fireplace", "dining"],
      ["verandah-4", "The verandah, looking towards the garden", "verandah"],
      ["bar-whisky", "The whisky shelf at the Highlander Bar", "bar"],
    ];
    await prisma.photo.createMany({ data: photos.map(([f, alt, area], i) => ({ url: `/images/${f}.jpg`, alt, area, sortOrder: i })) });
    console.log("✓ gallery photos");
  }

  if (!production && (await prisma.adminUser.count()) === 0) {
    const passwordHash = await bcrypt.hash("LordErroll-dev-2026", 12);
    await prisma.adminUser.createMany({
      data: [
        { email: "owner@dev.lord-erroll.local", name: "Dev Owner", role: "OWNER", passwordHash },
        { email: "manager@dev.lord-erroll.local", name: "Dev Manager", role: "MANAGER", passwordHash },
        { email: "host@dev.lord-erroll.local", name: "Dev Host", role: "HOST", passwordHash },
      ],
    });
    console.log("✓ dev staff logins: owner@ / manager@ / host@dev.lord-erroll.local, password LordErroll-dev-2026");
  }
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
