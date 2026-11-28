/** Ready-made lists for the home page. Ranked, so the favorite is seeded first. */
export type Starter = { id: string; title: string; blurb: string; watch: boolean; entries: string[] };
export const starters: Starter[] = [
  { id: "holiday-movies", title: "The holiday movie cup", blurb: "The classics, the comfort watches, and a few family arguments.", watch: true,
    entries: ["Home Alone", "Elf", "It’s a Wonderful Life", "National Lampoon’s Christmas Vacation", "A Christmas Story", "How the Grinch Stole Christmas", "The Muppet Christmas Carol", "The Polar Express", "The Santa Clause", "Miracle on 34th Street", "The Nightmare Before Christmas", "The Holiday", "White Christmas", "Klaus", "Home Alone 2", "Arthur Christmas"] },
  { id: "pizza-toppings", title: "The pizza topping cup", blurb: "Settle the pineapple question once and for all.", watch: false,
    entries: ["Pepperoni", "Mushrooms", "Sausage", "Extra cheese", "Onions", "Bacon", "Green peppers", "Black olives", "Pineapple", "Spinach", "Jalapeños", "Fresh basil", "Ham", "Chicken", "Anchovies", "Hot honey"] },
  { id: "sitcoms", title: "The sitcom cup", blurb: "One couch, one remote, one show left standing.", watch: false,
    entries: ["Friends", "The Office", "Seinfeld", "Parks and Recreation", "The Simpsons", "Brooklyn Nine-Nine", "Modern Family", "The Fresh Prince of Bel-Air", "Schitt’s Creek", "How I Met Your Mother", "Arrested Development", "Abbott Elementary", "Community", "New Girl", "Cheers", "30 Rock"] },
  { id: "road-trip-snacks", title: "The road trip snack cup", blurb: "Eight snacks enter the gas station. One rides shotgun.", watch: false,
    entries: ["Peanut M&M’s", "Doritos", "Beef jerky", "Sour Patch Kids", "Pringles", "Trail mix", "Gummy bears", "Cheez-Its"] },
];
