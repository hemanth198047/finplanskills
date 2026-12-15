// Money lessons for the whole family. Plain language, no promises about outcomes.
// History is summarised cautiously and every historical claim points to a source you can check yourself.
// Sources are bibliographic references on purpose: look them up in a library or trusted archive rather than trusting a summary.

export interface Lesson {
  slug: string; title: string; ages: string; minutes: number; summary: string;
  hi: { title: string; summary: string };
  sections: { heading: string; paragraphs: string[] }[];
  activity: { title: string; steps: string[] };
  tryIt?: { href: string; label: string }[];
  sources: { cite: string; note: string }[];
}

export const LESSONS: Lesson[] = [
  {
    slug: "where-money-came-from", title: "Where money came from", ages: "Ages 7 and up", minutes: 6,
    summary: "The story of coins and why a shared unit makes life easier, with a market game for home.",
    hi: { title: "पैसा कहाँ से आया", summary: "सिक्कों और साझा इकाई की कहानी, और घर पर करने की एक गतिविधि।" },
    sections: [
      { heading: "A shared way to say what things are worth", paragraphs: [
        "Imagine trading a bag of rice for a pair of sandals. How much rice is a pair of sandals worth? Now imagine hundreds of people and hundreds of things. Money is a shared unit that lets everyone compare and swap without working that out every time.",
        "People used weighed pieces of silver and gold long before coins. Coins made it quicker, because a stamp on the metal told you who stood behind it." ] },
      { heading: "A few moments from history", paragraphs: [
        "The Greek writer Herodotus, in the 5th century BCE, wrote that the Lydians, in what is now western Turkey, were the first people he knew of to use gold and silver coins, and the first to sell goods by retail. Historians still discuss exactly when and where coinage began, but the Lydians are the classic starting point.",
        "In India, the Arthashastra attributed to Kautilya describes officials in charge of the mint and the treasury. Scholars date the text in its present form to roughly the early centuries CE, though some parts may be older. It shows that running money well was already seen as a job for careful people with careful records." ] },
    ],
    activity: { title: "The family market", steps: [
      "Gather ten small household items, such as a pencil, a spoon and a button.",
      "Take turns being the shopkeeper. First, swap items with no prices at all and notice how hard it is to agree.",
      "Now give every item a price in paper tokens and give each person ten tokens. Notice how much quicker trading is.",
      "Talk about it: why was a shared price list helpful? What if someone printed extra tokens?" ] },
    sources: [
      { cite: "Herodotus, Histories, Book 1, chapter 94.", note: "The passage on the Lydians and their coinage. Many translations exist, including one by A. D. Godley (Harvard University Press, Loeb Classical Library)." },
      { cite: "Kautilya, Arthashastra, Book 2 (on the work of the mint). See R. P. Kangle, The Kautiliya Arthasastra, University of Bombay, 1960 to 1965.", note: "Date and authorship are debated by scholars. Read the introduction of whichever edition you use." },
    ],
  },
  {
    slug: "needs-wants-and-a-simple-split", title: "Needs, wants and a simple split", ages: "Ages 10 and up", minutes: 6,
    summary: "One starting idea for dividing money between needs, wants and saving, and why to adjust it.",
    hi: { title: "ज़रूरत, चाहत और एक सरल बँटवारा", summary: "खर्च को ज़रूरत, चाहत और बचत में बाँटने का एक शुरुआती तरीका।" },
    sections: [
      { heading: "Needs, wants and saving", paragraphs: [
        "A need is something you cannot do without: food, a roof, school fees, medicine. A want is something that makes life nicer but could wait: a restaurant meal, a new game. Saving is money kept for later, for a goal or a rainy day.",
        "The lines can blur. A phone may be a need for work and a want when you upgrade it every year. There is no single right answer, only the one your household agrees on." ] },
      { heading: "A rule of thumb, not a rule", paragraphs: [
        "Elizabeth Warren and Amelia Warren Tyagi popularised a split of about 50% of take-home pay for needs, 30% for wants and 20% for saving and paying down debt. Treat it as a starting conversation. In a city with high rent, needs may take much more. That is normal, and the plan can bend to fit your life." ] },
    ],
    activity: { title: "Sort the week", steps: [
      "Collect a week of receipts or look at last week's Activity page together.",
      "Everyone picks the items they think are needs, wants or saving, and writes N, W or S next to each.",
      "Compare. Where did you disagree? Talk about why, without blaming anyone.",
      "Add up each group. Is the split close to what you expected?" ] },
    tryIt: [{ href: "/budgets", label: "Set a budget" }, { href: "/review", label: "Do a monthly review" }],
    sources: [{ cite: "Elizabeth Warren and Amelia Warren Tyagi, All Your Worth: The Ultimate Lifetime Money Plan, Free Press, 2005.", note: "Where the 50/30/20 idea was popularised. It was written for US households, so adjust the numbers for yours." }],
  },
  {
    slug: "saving-for-something", title: "Saving for something", ages: "Ages 8 and up", minutes: 5,
    summary: "How a goal, a date and a little each month turn a big cost into a calm plan.",
    hi: { title: "किसी चीज़ के लिए बचत", summary: "लक्ष्य और तय खर्चों के लिए हर महीने थोड़ा-थोड़ा अलग रखना।" },
    sections: [
      { heading: "Big costs are easier in small pieces", paragraphs: [
        "Say school fees of 36,000 rupees are due in 12 months. Setting aside 3,000 a month feels much lighter than finding 36,000 at once. Money put aside for a cost you know is coming has a name: a sinking fund.",
        "A goal works the same way. Divide the target by the number of months until you need it. If you save less one month, you can add a little more later, or move the date. Both are fine." ] },
      { heading: "Keep it visible", paragraphs: [
        "A goal you can see is a goal you keep going with. A jar, a chart on the fridge or the Goals page in Hearth all do the same job. Remember the amount you track in Hearth is a record, not a separate bank account." ] },
    ],
    activity: { title: "The outing jar", steps: [
      "Pick a family outing or treat and find out what it will cost.",
      "Choose a date. Count the months until then.",
      "Divide the cost by the number of months. That is the monthly amount.",
      "Draw a thermometer chart and colour it in each time money goes in." ] },
    tryIt: [{ href: "/goals/new", label: "Add a goal" }],
    sources: [],
  },
  {
    slug: "interest-emis-and-time", title: "Interest, EMIs and why time matters", ages: "Ages 12 and up", minutes: 8,
    summary: "How interest adds up, what is inside an EMI, and the old rule of 72.",
    hi: { title: "ब्याज, EMI और समय की ताकत", summary: "ब्याज कैसे जुड़ता है, EMI में क्या होता है, और 72 का नियम।" },
    sections: [
      { heading: "Interest is the price of using money", paragraphs: [
        "When you borrow, you pay extra for the use of the money. That extra is interest. When you save or invest, you may be paid interest or earn a return. Loans with interest are recorded in ancient Mesopotamia, so this is a very old idea.",
        "With compound interest, interest is added to what you owe or have, and then earns interest itself. Over a long time that snowballs, which is why a loan can cost far more than the amount borrowed." ] },
      { heading: "What is inside an EMI", paragraphs: [
        "An EMI is a fixed monthly payment that covers the interest for the month and some of the amount borrowed. In the early months most of each EMI is interest. Later, more of it pays off the amount borrowed. That is why paying a little extra early can save a lot of interest, though some lenders charge for early repayment, so ask first." ] },
      { heading: "The rule of 72", paragraphs: [
        "To estimate how many years it takes money to double, divide 72 by the yearly percentage. At 6% it is about 12 years. At 9%, about 8 years. It is an approximation, not a promise about any real investment. The rule appears in the Italian mathematician Luca Pacioli's 1494 book, which is usually cited as an early written mention." ] },
    ],
    activity: { title: "Try the 72 trick", steps: [
      "Pick three rates: 4%, 8% and 12%. Divide 72 by each to guess the doubling time.",
      "Check each with a calculator by multiplying 1.04, 1.08 or 1.12 by itself until you pass 2.",
      "Open the payoff plans page and try 5,000 extra a month on a loan. What changes?",
      "Talk about the difference between interest you pay and interest you earn." ] },
    tryIt: [{ href: "/debts/plan", label: "Try payoff plans" }, { href: "/debts", label: "Your loans" }],
    sources: [
      { cite: "Luca Pacioli, Summa de arithmetica, geometria, proportioni et proportionalita, Venice, 1494, folio 181.", note: "Often cited as an early reference to the rule of 72. The same book has an early printed account of double-entry bookkeeping." },
      { cite: "Sidney Homer and Richard Sylla, A History of Interest Rates, Rutgers University Press (several editions, including the 4th edition, 2005).", note: "A broad history of interest rates, beginning with the ancient world." },
    ],
  },
  {
    slug: "why-prices-rise", title: "Why prices rise", ages: "Ages 10 and up", minutes: 6,
    summary: "What inflation is, why money buys less over time, and how to think about it.",
    hi: { title: "दाम क्यों बढ़ते हैं", summary: "महँगाई क्या है और समय के साथ पैसे की कीमत कैसे बदलती है।" },
    sections: [
      { heading: "Same money, less stuff", paragraphs: [
        "Inflation means prices, on average, go up over time. If prices rise 6% in a year, something that cost 100 now costs 106, and 100 rupees next year buys what about 94 rupees buys today. Saving money that earns less than inflation slowly loses what it can buy.",
        "That is why planning tools, including the independence page here, use returns after inflation, so the numbers stay in today's money." ] },
      { heading: "It is an old problem", paragraphs: [
        "Rulers have long fought over prices and the value of money. Over several centuries the silver content of the Roman denarius fell as emperors stretched the metal to pay their bills, which historians link to rising prices. In India, the chronicler Ziauddin Barani, writing decades later, described how the Delhi Sultan Alauddin Khalji tried to fix market prices by order. How well that worked, and how reliable the account is, are still discussed by historians." ] },
    ],
    activity: { title: "Ask the elders", steps: [
      "Ask an older relative what a cup of tea, a bus ticket or a school notebook cost when they were your age.",
      "Write down today's price for the same things.",
      "Work out how many times more it costs now. Divide by the number of years for a rough yearly rise.",
      "Compare with the 6% example above. Is it higher or lower?" ] },
    sources: [
      { cite: "Kenneth W. Harl, Coinage in the Roman Economy, 300 B.C. to A.D. 700, Johns Hopkins University Press, 1996.", note: "Covers the changing metal content of Roman coins and its economic effects." },
      { cite: "Ziauddin Barani, Tarikh-i Firuz Shahi (14th century). See also Irfan Habib and Tapan Raychaudhuri (eds), The Cambridge Economic History of India, vol. 1, 1982.", note: "Barani's account of Alauddin Khalji's market regulations. It was written years later, so modern historians weigh it with care." },
    ],
  },
  {
    slug: "hype-bubbles-and-baskets", title: "Hype, bubbles and not putting everything in one basket", ages: "Ages 14 and up", minutes: 8,
    summary: "The tulip story, why even famous money stories are debated, and a few calm habits.",
    hi: { title: "चर्चा, बुलबुले और सब कुछ एक जगह न लगाना", summary: "ट्यूलिप उन्माद की कहानी और उससे मिलने वाली सावधानियाँ।" },
    sections: [
      { heading: "The tulip story", paragraphs: [
        "In the 1630s, in the Dutch Republic, prices for some tulip bulbs rose sharply and then fell. A popular 19th century book by Charles Mackay made it the classic tale of a crowd gone mad.",
        "Later researchers disagree about how big and how crazy it really was. The economist Peter Garber argued that much of it was not obvious madness, and the historian Anne Goldgar found the episode smaller than the legend suggests. So the lesson is partly about the story itself: be careful with dramatic money tales, and check them." ] },
      { heading: "Calm habits that do not depend on the story", paragraphs: [
        "Only put money into something you understand, and only money you can afford to lose. Be wary of anything that promises a sure result, because nobody can. Spreading money across different things, rather than one, means one surprise hurts less. And when everyone is excited, slow down and ask what could go wrong.",
        "This lesson is general education, not advice about what to buy or sell." ] },
    ],
    activity: { title: "The hype test", steps: [
      "Pick something people are excited about right now: a gadget, a coin, a stock tip.",
      "Write down what it actually does or earns, and who says so.",
      "List three things that could go wrong, and what you would lose.",
      "Decide together what you would need to know before putting any money in." ] },
    tryIt: [{ href: "/independence", label: "Explore ranges, not promises" }],
    sources: [
      { cite: "Charles Mackay, Memoirs of Extraordinary Popular Delusions, 1841 (later titled Extraordinary Popular Delusions and the Madness of Crowds).", note: "The source of the classic legend. Written long after the events, and its accuracy is questioned." },
      { cite: "Peter M. Garber, \"Tulipmania\", Journal of Political Economy, vol. 97, no. 3, June 1989, pp. 535 to 560.", note: "Argues that most of the price movement can be explained by market fundamentals." },
      { cite: "Anne Goldgar, Tulipmania: Money, Honor, and Knowledge in the Dutch Golden Age, University of Chicago Press, 2007.", note: "An archive-based history that finds the episode more limited than the legend." },
    ],
  },
];
export const lessonBySlug = (slug: string) => LESSONS.find((l) => l.slug === slug);
