# Newroz TT Tournament

Public viewer for the Newroz table tennis league. Players can see matches, ranking, schedule, finals and player badges. Only the organiser updates results.

## How updates work

Players only view the public app. They cannot edit match dates.

1. Open `admin.html` and enter the organiser PIN from `js/config.js`.
2. On **League** or **Finals**, change a match date and tap **Save date**.
3. The moved match leaves that list and appears on the admin **Reschedule** tab, and on the public **Reschedule** tab.
4. On admin **Reschedule**, tap **Cancel, restore original date** to put the match back.

Scores are updated from the Google Sheet, or from `admin.html`.

Keep the Google Sheet on **Anyone with the link can view**. The public app still reads the schedule from that sheet. You do not need to type scores in the yellow cells if you use the admin page.

Sheet: [Newroz TT Singles Tournament](https://docs.google.com/spreadsheets/d/1uoLKmSHsbHrmIjcy1De9955px7MKwgjORqtWif8cyok/edit)

## Open locally

```bash
python3 -m http.server 8080
```

- Public app: `http://localhost:8080`
- Admin page: `http://localhost:8080/admin.html`

Until the shared store below is connected, admin scores stay on that phone or computer only.

## Publish on GitHub Pages

1. Create a GitHub repository and upload this folder.
2. Open **Settings → Pages**.
3. Set Source to **Deploy from a branch**.
4. Choose the `main` branch and `/ (root)`.
5. Save. GitHub will give you a link like:

`https://YOUR-USERNAME.github.io/YOUR-REPO/`

That GitHub Pages link is the public tournament website. The organiser page is the same link with `admin.html` at the end.

## Match times

The countdown uses `js/config.js`:

```js
startDateTime: "2027-01-03T13:30:00+06:00"
matchTimes: ["1:30 PM", "1:45 PM", "2:00 PM", "2:15 PM"]
```

`startDateTime` drives the countdown. `matchTimes` sets the time shown for the 1st to 4th match of every day.

## Shared scores, photos and new match dates

The admin page, player photos and postponed dates can stay on one device, or they can be shared with every player. To share them:

1. Open the tournament Google Sheet, then **Extensions > Apps Script**.
2. Replace the code there with the contents of `apps-script/Code.gs` and save.
3. **Deploy > New deployment > Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Allow the permissions it asks for.
4. Copy the web app URL (ends in `/exec`) into `photoUploadUrl` in `js/config.js`.
5. Keep `organiserPin` in `js/config.js` the same as `ORGANISER_PIN` in `apps-script/Code.gs`.

After that, a score or date saved on the admin page is written to the sheet and shown on every player's phone. Anyone with the app link can add a photo for a player who does not have one yet. Only the phone that uploaded that photo can change or remove it. Other players still see the photo, but they do not see **Remove photo**. Match dates are changed only from `admin.html` after the organiser PIN. Scores are changed from the sheet or the admin page.

You can also delete a photo row in the **Photos** tab. That is the fallback if the uploading phone no longer has the remove key. A moved match is listed in the **New dates** tab.

A saved photo is stored as a long text code in the **Photos** tab, not as a picture in the cell. After a successful upload the public app should say **Photo saved for [name]. Everyone can see it.** If the page says the photo stayed on this device, or that it did not reach the Google Sheet, hard-refresh and try a JPG or PNG. If you change `apps-script/Code.gs`, paste it into Apps Script again and create a new deployment.

The organiser PIN is in `js/config.js` and must match `ORGANISER_PIN` in `apps-script/Code.gs`. Change it in both files if you want a different PIN.
