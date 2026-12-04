/*
 * Food Truck Tycoon — Rosa's handover (shown once, before the lot) and the finale (after
 * every shift is done). Speakers: rosa, barry, investor, narrator. Text follows the course's
 * house style (docs/COURSE-MAP.md §3): British spelling, no dates or weekdays.
 */
(function () {
  "use strict";

  FTT.defineStory({
    intro: [
      {
        speaker: "narrator",
        text: "Twenty years, eleven paint jobs and one very loyal food truck. Tonight Rosa is handing over the keys — to you."
      },
      {
        speaker: "rosa",
        text: "She's all yours. The engine's sound, the fryer's sound, and the till runs **R**. Every price, every sale and every receipt goes through it."
      },
      {
        speaker: "rosa",
        text: "And this shoebox holds every receipt I ever took. Nobody has ever looked at them properly. Learn to read them, and this truck will look after you."
      },
      {
        speaker: "barry",
        text: "R? My burger bus runs on a spreadsheet and gut feeling! Good luck across the street, newbie."
      },
      {
        speaker: "rosa",
        text: "Ignore Barry. One shift at a time: try each idea, ask me when you're stuck, and keep an eye on Barry's scripts. His mistakes make the best lessons."
      }
    ],
    finale: [
      {
        speaker: "narrator",
        text: "A second truck rolls onto the lot, freshly painted, its menu printed by your own R."
      },
      {
        speaker: "rosa",
        text: "For twenty years those receipts sat in a shoebox. You turned them into answers: which stop pays best, what people order, and whether combo orders really are bigger."
      },
      {
        speaker: "barry",
        text: "All right, all right. Could you show me how `na.rm = TRUE` works? Asking for a burger bus."
      },
      {
        speaker: "rosa",
        text: "Food Truck Tycoon. I always knew the truck would end up in good hands."
      }
    ]
  });
})();
