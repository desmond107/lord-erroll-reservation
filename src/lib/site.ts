/** Restaurant facts used across the site, emails, PDFs and receipts. */
export const SITE = {
  name: "The Lord Erroll Gourmet Restaurant",
  shortName: "The Lord Erroll",
  address: "89 Ruaka Road, Nairobi",
  mapQuery: "The Lord Erroll Gourmet Restaurant, 89 Ruaka Road, Nairobi",
  mapsHref: "https://www.google.com/maps/dir/?api=1&destination=The+Lord+Erroll+Gourmet+Restaurant%2C+89+Ruaka+Road%2C+Nairobi",
  phone: "+254 721 920820",
  phoneHref: "tel:+254721920820",
  whatsappNumber: "254721920820",
  whatsappHref: "https://wa.me/254721920820",
  email: "reservations@lord-erroll.com",
  website: "lord-erroll.com",
  websiteHref: "https://lord-erroll.com",
  timezone: "Africa/Nairobi",
} as const;

export const OCCASIONS = [
  { slug: "christmas", name: "Christmas lunch & dinner", short: "Christmas", line: "The full festive table, from the first toast to the last mince pie.", image: "/images/dining-round.jpg" },
  { slug: "office-party", name: "End-of-year office parties", short: "Office party", line: "Close the year properly, with the whole team at one long table.", image: "/images/dining-long.jpg" },
  { slug: "corporate", name: "Conferences & corporate events", short: "Corporate event", line: "Meetings by day, dinner by candlelight, all under one roof.", image: "/images/dining-hall.jpg" },
  { slug: "family", name: "Family gatherings", short: "Family gathering", line: "Three generations, one table, and room for the children to roam.", image: "/images/dining-family.jpg" },
  { slug: "wedding", name: "Weddings & receptions", short: "Wedding", line: "Vows on the lawn and a reception under the lanterns.", image: "/images/garden.jpg" },
  { slug: "friends", name: "Friends' festive meetups", short: "Festive meetup", line: "Cocktails at the Highlander Bar, then supper on the verandah.", image: "/images/bar-glasses.jpg" },
  { slug: "birthday", name: "Birthdays & private dining", short: "Birthday", line: "A table set just for you, with a cake if you would like one.", image: "/images/table-detail.jpg" },
] as const;
export type OccasionSlug = (typeof OCCASIONS)[number]["slug"];
export const occasionName = (slug: string) => OCCASIONS.find((o) => o.slug === slug)?.short ?? "Reservation";

export const DIETARY = [
  { key: "vegetarian", label: "Vegetarian", mark: "V" },
  { key: "vegan", label: "Vegan", mark: "VG" },
  { key: "gluten-free", label: "Gluten-free", mark: "GF" },
  { key: "dairy-free", label: "Dairy-free", mark: "DF" },
  { key: "contains-nuts", label: "Contains nuts", mark: "N" },
  { key: "halal", label: "Halal", mark: "H" },
] as const;
export const dietaryLabel = (k: string) => DIETARY.find((d) => d.key === k)?.label ?? k;
export const dietaryMark = (k: string) => DIETARY.find((d) => d.key === k)?.mark ?? k;

/** Requirements a guest can tick for each person at the table. */
export const GUEST_DIETS = ["Vegetarian", "Vegan", "Gluten-free", "Dairy-free", "Nut allergy", "Halal", "No pork", "No seafood"] as const;

export const EVENT_TYPES = ["Large group dining (15+)", "End-of-year office party", "Conference or meeting", "Wedding or reception", "Birthday or anniversary", "Corporate dinner", "Other celebration"] as const;
export const BUDGETS = ["Under KES 100,000", "KES 100,000 – 250,000", "KES 250,000 – 500,000", "KES 500,000 – 1,000,000", "Over KES 1,000,000", "Not sure yet"] as const;
export const MENU_PREFS = ["Christmas menu", "Buffet", "Custom menu", "Not sure yet"] as const;
export const EVENT_SERVICES = ["Private room", "AV and projector", "Décor and flowers", "Drinks package", "Cake"] as const;

export const BOOKING_STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: "Pending payment",
  CONFIRMED: "Confirmed",
  SEATED: "Seated",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No-show",
  EXPIRED: "Released (unpaid)",
};
export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  PAID: "Paid",
  FAILED: "Failed",
  PARTIALLY_REFUNDED: "Part refunded",
  REFUNDED: "Refunded",
};
export const ENQUIRY_STATUS_LABEL: Record<string, string> = {
  NEW: "New",
  CONTACTED: "Contacted",
  QUOTE_SENT: "Quote sent",
  DEPOSIT_PAID: "Deposit paid",
  CONFIRMED: "Confirmed",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};
export const ENQUIRY_PIPELINE = ["NEW", "CONTACTED", "QUOTE_SENT", "DEPOSIT_PAID", "CONFIRMED", "COMPLETED"] as const;

export const BOOKING_STEPS = ["Occasion", "Date & time", "Seating", "Menu", "Your details", "Review & deposit", "Confirmation"];

/** Christmas decorations on the public site (lights, garlands, holly, snow). Set to false after the season. */
export const FESTIVE = true;
