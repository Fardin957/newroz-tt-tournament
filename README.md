# Newroz TT Tournament

Public viewer for the Newroz table tennis league. Players can see matches, ranking, schedule, finals and player badges. Only the organiser updates results.

## How updates work

1. Enter set scores in the Google Sheet yellow cells.
2. League matches play all 3 sets, so enter `3-0` or `2-1`.
3. The website reads the sheet and refreshes about every 45 seconds.
4. Players only open the public page. They cannot edit scores.

Sheet: [Newroz TT Singles Tournament](https://docs.google.com/spreadsheets/d/1uoLKmSHsbHrmIjcy1De9955px7MKwgjORqtWif8cyok/edit)

Keep the sheet on **Anyone with the link can view**. Players do not need edit access.

Organiser notes are on `admin.html`.

## Open locally

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Publish on GitHub Pages

1. Create a GitHub repository and upload this folder.
2. Open **Settings → Pages**.
3. Set Source to **Deploy from a branch**.
4. Choose the `main` branch and `/ (root)`.
5. Save. GitHub will give you a link like:

`https://YOUR-USERNAME.github.io/YOUR-REPO/`

That GitHub Pages link is the public tournament website.

## Match times

The countdown uses `js/config.js`:

```js
startDateTime: "2027-01-03T13:30:00+06:00"
matchTimes: ["1:30 PM", "1:45 PM", "2:00 PM", "2:15 PM"]
```

`startDateTime` drives the countdown. `matchTimes` sets the time shown for the 1st to 4th match of every day.

## Shared player photos and new match dates

On the Players tab, pick a name, then tap "Choose photo". On each match, tap Edit to change the date if a match is postponed. The match then moves to the Reschedule tab. Cancel on that tab puts it back on its original day. Until the steps below are done, photos and new dates are visible only on the device that saved them.

1. Open the tournament Google Sheet, then **Extensions > Apps Script**.
2. Replace the code there with the contents of `apps-script/Code.gs` and save.
3. **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Allow the permissions it asks for.
4. Copy the web app URL (ends in `/exec`) into `photoUploadUrl` in `js/config.js`.

There is no PIN: anyone with the app link can change a photo or a match date.

A "Remove photo" button appears under a player who has a photo. You can also delete its row in the **Photos** tab. A moved match is listed in the **New dates** tab. Delete that row, or tap **Original date** in the app, to put the match back.

You can also type a new date in column J of the Schedule sheet, on that match's row. Leave column J empty to keep the automatic date. Do not type over the Date column: those dates are formulas.
