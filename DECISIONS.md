# Decisions

Yours to write, not your AI's. Short is good — bullets are fine, and half a page is
plenty. We read this first.

## What did the spec not tell you?

- **How to read the data.** Each allocation is stored as 15 rows that look like duplicates. They're parts of one allocation, so I add them all up and never dedupe. Together they give 2, 4, 5, 6 or 8 h/day.
- **Whether weekends count.** Assignment dates include weekends. I count Monday to Friday only. Counting weekends gives 4,779 over-allocated person-weeks instead of 1,626 and most of those extra alerts would be noise.
- **What a week is.** Monday to Sunday, named by the Monday's date. "Year + week number" breaks at New Year, because 29 Dec 2025 is in week 1 of 2026.
- **Over vs full.** Over means more hours than capacity. 40 of 40 is full, which is the goal, so it isn't shown as a warning. Someone with 0 capacity is over as soon as they have any hours. There are no percentages, so nothing divides by zero.
- **Partial weeks.** The API widens any range to whole weeks so capacity never needs prorating. The date pickers keep what you chose and a line under them shows the weeks actually on screen.
- **Navigation.** The arrows move the window by one week. The range is in the URL, so refreshing the page or sharing the link keeps it.
- **After a save.** The screen waits for the server, then updates only that person from the response. Reloading the whole range would re-send identical numbers, because changing capacity doesn't change allocations. Updating before the server answers could show a value that was never saved.
- **A failed save.** The old number stays and the row says "Not saved:" with the reason. What you typed stays in the box and the button becomes Retry.
- **Valid hours.** 0 to 168 in steps of 0.25. Unknown fields are rejected, so a typo like `weekly_hours` fails visibly instead of being ignored.
- **Size.** One response, capped at two years. The query filters to the requested range before doing any work. The whole seed loads in about 0.2 s.
- **Holidays.** Not modelled. Maybe If i had more time. I assume team seems to span several countries, so one calendar would be wrong for someone.
- **Name order.** People are sorted by name, then id. The database's default alphabet puts Ö and Þ after Z. That's predictable, so I left it.

-

## What did you notice that looked wrong?

- **Dee Okafor is double-booked:** 45 of 40 hours in the week of 5 Jan. The second project is the only 5 h/day allocation in the seed, so it looks planted.
- **Eli Nakamura has 0 capacity but 20 hours booked.** That's either bad data or someone on leave who's still booked. The grid shows it as over.
- **39 people are over in the New Year week,** partly because 1 Jan counts as a working day.
- **Editing capacity also rewrites past weeks.** The schema keeps no history. I left it and logged it.
- **5,330 assignments cross a week boundary** (e.g. Fri → Mon), so hours are split per day into the right week.
- **In my own setup**, I changed the API port in my local `docker-compose.yml` because 8080 was taken. That change was never committed.
- **The grid wasn't checked in a real browser during the build.** Port 3000 was taken, so I checked it by rendering the real components against the live API, then did a by-eye pass before submitting. 

-

## What did the AI get wrong that you caught?

- The hours field was `<input type="number" step="0.25">` and the AI assumed our own error message would show for 33.3. It didn't, because the browser's built-in validation blocked the submit first. A manager would have seen a browser tooltip or nothing. A test that typed 33.3 caught it and I fixed it with `noValidate`, so every mistake now shows the same inline message.
-

## What would you do differently with a week?

- Store capacity history ("hours valid from date X") so edits don't rewrite past weeks.
- Add working calendars per person or per country, for holidays.
- For thousands of people: page through people, render only the visible rows and add a date-range index for the overlap lookup.
- Make browser Back and Forward step through ranges.
- Fix a rare timing gap: a save that finishes while a new range is loading can briefly show the old capacity.
- Add a real end-to-end browser test for the failed-save flow.

