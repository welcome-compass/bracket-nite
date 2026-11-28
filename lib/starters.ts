/** Ready-made lists for the home page and /lists. Ranked, so the favorite is seeded first.
 * A sourced list comes from one published ranking, never a blend of several, and holds only its
 * top 16 or 32 in the published order. Titles stay neutral: the publication is credited, not named. */
export type Source = { name: string; list?: string; url: string };
export type Starter = { id: string; group: "movies" | "holiday" | "beyond" | "house"; title: string; blurb: string; watch: boolean; entries: string[]; /** Published rankings the field was drawn from, credited wherever the list is used. */ sources?: Source[] };

export const starters: Starter[] = [
  { id: "century-nyt", title: "Best movies of the 21st century", blurb: "Modern greats, as voted by more than 500 filmmakers and actors.", group: "movies", watch: true,
    sources: [{ name: "The New York Times", list: "The 100 Best Movies of the 21st Century (2025)", url: "https://www.nytimes.com/interactive/2025/movies/best-movies-21st-century.html" }],
    entries: ["Parasite", "Mulholland Drive", "There Will Be Blood", "In the Mood for Love", "Moonlight", "No Country for Old Men", "Eternal Sunshine of the Spotless Mind", "Get Out", "Spirited Away", "The Social Network", "Mad Max: Fury Road", "The Zone of Interest", "Children of Men", "Inglourious Basterds", "City of God", "Crouching Tiger, Hidden Dragon", "Brokeback Mountain", "Y Tu Mamá También", "Zodiac", "The Wolf of Wall Street", "The Royal Tenenbaums", "The Grand Budapest Hotel", "Boyhood", "Her", "Phantom Thread", "Anatomy of a Fall", "Adaptation", "The Dark Knight", "Arrival", "Lost in Translation", "The Departed", "Bridesmaids"] },
  { id: "century-empire", title: "Greatest movies of the 21st century", blurb: "The blockbuster-friendly take, from critics’ votes and reader rankings.", group: "movies", watch: true,
    sources: [{ name: "Empire", list: "The 100 Greatest Movies of the 21st Century", url: "https://www.empireonline.com/movies/features/best-movies-century/" }],
    entries: ["Mad Max: Fury Road", "The Fellowship of the Ring", "The Dark Knight", "Inception", "Moonlight", "The Social Network", "Avengers: Infinity War", "Get Out", "Pan’s Labyrinth", "Lost in Translation", "There Will Be Blood", "No Country for Old Men", "Whiplash", "Eternal Sunshine of the Spotless Mind", "Spirited Away", "Spider-Man: Into the Spider-Verse", "Mulholland Drive", "Inside Out", "The Wolf of Wall Street", "Interstellar", "Children of Men", "Gladiator", "City of God", "La La Land", "Call Me by Your Name", "Memento", "Kill Bill Vol. 1", "The Irishman", "Boyhood", "God’s Own Country", "Amélie", "Avengers Assemble"] },
  { id: "american-afi", title: "Greatest American movies", blurb: "From Citizen Kane to Star Wars: the landmarks of American film.", group: "movies", watch: true,
    sources: [{ name: "the American Film Institute", list: "100 Years...100 Movies, 10th Anniversary Edition (2007)", url: "https://www.afi.com/afis-100-years-100-movies-10th-anniversary-edition/" }],
    entries: ["Citizen Kane", "The Godfather", "Casablanca", "Raging Bull", "Singin’ in the Rain", "Gone with the Wind", "Lawrence of Arabia", "Schindler’s List", "Vertigo", "The Wizard of Oz", "City Lights", "The Searchers", "Star Wars", "Psycho", "2001: A Space Odyssey", "Sunset Blvd.", "The Graduate", "The General", "On the Waterfront", "It’s a Wonderful Life", "Chinatown", "Some Like It Hot", "The Grapes of Wrath", "E.T. the Extra-Terrestrial", "To Kill a Mockingbird", "Mr. Smith Goes to Washington", "High Noon", "All About Eve", "Double Indemnity", "Apocalypse Now", "The Maltese Falcon", "The Godfather Part II"] },
  { id: "alltime-sight-and-sound", title: "Greatest films of all time", blurb: "The film-buff bracket, from the once-a-decade international critics’ poll.", group: "movies", watch: true,
    sources: [{ name: "Sight and Sound", list: "The Greatest Films of All Time (2022 critics’ poll)", url: "https://www.bfi.org.uk/sight-and-sound/greatest-films-all-time" }],
    entries: ["Jeanne Dielman", "Vertigo", "Citizen Kane", "Tokyo Story", "In the Mood for Love", "2001: A Space Odyssey", "Beau Travail", "Mulholland Dr.", "Man with a Movie Camera", "Singin’ in the Rain", "Sunrise", "The Godfather", "The Rules of the Game", "Cléo from 5 to 7", "The Searchers", "Meshes of the Afternoon"] },
  { id: "christmas-time-out", title: "Best Christmas movies", blurb: "Crowd-pleasers and a few curveballs. Yes, Die Hard is in.", group: "holiday", watch: true,
    sources: [{ name: "Time Out", list: "The 50 Best Christmas Movies (2026)", url: "https://www.timeout.com/film/the-50-best-christmas-movies" }],
    entries: ["It’s a Wonderful Life", "Die Hard", "Elf", "A Christmas Story", "Gremlins", "Home Alone", "Bad Santa", "Edward Scissorhands", "Kiss Kiss Bang Bang", "The Nightmare Before Christmas", "A Charlie Brown Christmas", "Batman Returns", "Scrooged", "The Snowman", "8 Women", "Miracle on 34th Street", "The Lion, the Witch and the Wardrobe", "In Bruges", "The Shop Around the Corner", "Carol", "The Muppet Christmas Carol", "Bridget Jones’s Diary", "You’ve Got Mail", "Trading Places", "Arthur Christmas", "A Christmas Carol (1938)", "Holiday Inn", "Rudolph the Red-Nosed Reindeer", "Die Hard 2", "While You Were Sleeping", "Christmas Evil", "About a Boy"] },
  { id: "christmas-av-club", title: "Best Christmas movies", blurb: "The family-safe field: all well known, nothing R-rated.", group: "holiday", watch: true,
    sources: [{ name: "The A.V. Club", list: "The 30 Best Christmas Movies (2022)", url: "https://www.avclub.com/best-christmas-movies-ranked-list-1849833615" }],
    entries: ["It’s a Wonderful Life", "A Christmas Carol (1951)", "Miracle on 34th Street", "A Christmas Story", "Elf", "Gremlins", "A Charlie Brown Christmas", "Home Alone", "The Shop Around the Corner", "White Christmas", "Carol", "National Lampoon’s Christmas Vacation", "The Nightmare Before Christmas", "How the Grinch Stole Christmas (1966)", "Rudolph the Red-Nosed Reindeer", "Christmas in Connecticut"] },
  { id: "christmas-slashfilm", title: "Best Christmas movies", blurb: "Classics up top, with room for the sequels and the oddballs.", group: "holiday", watch: true,
    sources: [{ name: "/Film", list: "The 48 Best Christmas Movies (2024)", url: "https://www.slashfilm.com/658490/the-best-christmas-movies-ranked/" }],
    entries: ["It’s a Wonderful Life", "The Muppet Christmas Carol", "The Shop Around the Corner", "Home Alone", "Christmas in Connecticut", "Miracle on 34th Street", "Home Alone 2: Lost in New York", "National Lampoon’s Christmas Vacation", "The Nightmare Before Christmas", "The Santa Clause", "Elf", "Klaus", "Little Women (1994)", "A Christmas Story", "White Christmas", "Black Christmas", "Scrooged", "The Bishop’s Wife", "A Christmas Carol (1951)", "The Holiday", "Jingle All the Way", "Gremlins", "Die Hard", "The Holdovers", "Love Actually", "Anna and the Apocalypse", "How the Grinch Stole Christmas (2000)", "Rise of the Guardians", "Bad Santa", "Joyeux Noël", "Carol", "Eyes Wide Shut"] },
  { id: "christmas-rotten-tomatoes", title: "Best Christmas movies", blurb: "Ranked by critics’ scores, so it leans toward the acclaimed.", group: "holiday", watch: true,
    sources: [{ name: "Rotten Tomatoes", list: "The 100 Best Christmas Movies (2026)", url: "https://editorial.rottentomatoes.com/guide/best-christmas-movies/" }],
    entries: ["The Shop Around the Corner", "Meet Me in St. Louis", "The Holdovers", "Tangerine", "Miracle on 34th Street", "Little Women (2019)", "The Nightmare Before Christmas", "Klaus", "The Guardians of the Galaxy Holiday Special", "Carol", "It’s a Wonderful Life", "Die Hard", "The Apartment", "Arthur Christmas", "Edward Scissorhands", "Little Women (1994)", "Tokyo Godfathers", "Jingle Jangle", "Rare Exports", "Better Watch Out", "A Christmas Story", "Spoiler Alert", "Gremlins", "Trading Places", "Kiss Kiss Bang Bang", "A Christmas Tale", "Elf", "Happiest Season", "Batman Returns", "While You Were Sleeping", "Christmas Eve in Miller’s Point", "The Man Who Invented Christmas"] },
  { id: "heroes-afi", title: "Greatest movie heroes", blurb: "Atticus Finch, Indiana Jones, Ellen Ripley: who’s the hero of heroes?", group: "beyond", watch: false,
    sources: [{ name: "the American Film Institute", list: "100 Years...100 Heroes & Villains (2003)", url: "https://www.afi.com/afis-100-years-100-heroes-villians/" }],
    entries: ["Atticus Finch", "Indiana Jones", "James Bond", "Rick Blaine", "Will Kane", "Clarice Starling", "Rocky Balboa", "Ellen Ripley", "George Bailey", "T.E. Lawrence", "Jefferson Smith", "Tom Joad", "Oskar Schindler", "Han Solo", "Norma Rae Webster", "Shane"] },
  { id: "villains-afi", title: "Greatest movie villains", blurb: "Sixteen of the screen’s worst. One gets the last laugh.", group: "beyond", watch: false,
    sources: [{ name: "the American Film Institute", list: "100 Years...100 Heroes & Villains (2003)", url: "https://www.afi.com/afis-100-years-100-heroes-villians/" }],
    entries: ["Hannibal Lecter", "Norman Bates", "Darth Vader", "The Wicked Witch of the West", "Nurse Ratched", "Mr. Potter", "Alex Forrest", "Phyllis Dietrichson", "Regan MacNeil", "The Evil Queen", "Michael Corleone", "Alex DeLarge", "HAL 9000", "The Alien", "Amon Göth", "Noah Cross"] },
  { id: "songs-afi", title: "Greatest movie songs", blurb: "From Over the Rainbow to My Heart Will Go On.", group: "beyond", watch: false,
    sources: [{ name: "the American Film Institute", list: "100 Years...100 Songs (2004)", url: "https://www.afi.com/afis-100-years-100-songs/" }],
    entries: ["Over the Rainbow", "As Time Goes By", "Singin’ in the Rain", "Moon River", "White Christmas", "Mrs. Robinson", "When You Wish Upon a Star", "The Way We Were", "Stayin’ Alive", "The Sound of Music", "The Man That Got Away", "Diamonds Are a Girl’s Best Friend", "People", "My Heart Will Go On", "Cheek to Cheek", "Evergreen"] },
  { id: "holiday-movies", group: "house", title: "The holiday movie cup", blurb: "The classics, the comfort watches, and a few family arguments.", watch: true,
    entries: ["Home Alone", "Elf", "It’s a Wonderful Life", "National Lampoon’s Christmas Vacation", "A Christmas Story", "How the Grinch Stole Christmas", "The Muppet Christmas Carol", "The Polar Express", "The Santa Clause", "Miracle on 34th Street", "The Nightmare Before Christmas", "The Holiday", "White Christmas", "Klaus", "Home Alone 2", "Arthur Christmas"] },
  { id: "pizza-toppings", group: "house", title: "The pizza topping cup", blurb: "Settle the pineapple question once and for all.", watch: false,
    entries: ["Pepperoni", "Mushrooms", "Sausage", "Extra cheese", "Onions", "Bacon", "Green peppers", "Black olives", "Pineapple", "Spinach", "Jalapeños", "Fresh basil", "Ham", "Chicken", "Anchovies", "Hot honey"] },
  { id: "sitcoms", group: "house", title: "The sitcom cup", blurb: "One couch, one remote, one show left standing.", watch: false,
    entries: ["Friends", "The Office", "Seinfeld", "Parks and Recreation", "The Simpsons", "Brooklyn Nine-Nine", "Modern Family", "The Fresh Prince of Bel-Air", "Schitt’s Creek", "How I Met Your Mother", "Arrested Development", "Abbott Elementary", "Community", "New Girl", "Cheers", "30 Rock"] },
  { id: "road-trip-snacks", group: "house", title: "The road trip snack cup", blurb: "Eight snacks enter the gas station. One rides shotgun.", watch: false,
    entries: ["Peanut M&M’s", "Doritos", "Beef jerky", "Sour Patch Kids", "Pringles", "Trail mix", "Gummy bears", "Cheez-Its"] },
];
/** "A, B and C" */
export const listed = (names: string[]) => names.length < 2 ? names.join("") : names.slice(0, -1).join(", ") + " and " + names.at(-1);
/** The rankings behind a bracket that began from a sourced starter. */
export const sourcesOf = (id: string | undefined) => starters.find(s => s.id === id)?.sources ?? null;
/** A credit only stands while most of the field still comes from the sourced list. */
export function drawnFrom(id: unknown, names: string[]) {
  const starter = starters.find(s => s.id === id && s.sources);
  if (!starter || !names.length) return undefined;
  const known = new Set(starter.entries.map(e => e.toLowerCase()));
  return names.filter(n => known.has(n.trim().toLowerCase())).length * 2 >= names.length ? starter.id : undefined;
}
/** The field a starter offers at a given size: its top 16, or its top 32 where the list runs that deep. */
export const fieldOf = (starter: Starter, size?: number) => starter.entries.slice(0, size === 32 ? 32 : 16);
/** The handful shown on the home page; /lists has them all. */
export const featured = ["christmas-time-out", "century-nyt", "american-afi", "villains-afi", "pizza-toppings"];
