# Newsletter Studio v1.0

Makes the quarterly construction-update newsletters (one per unit) from:
- the **Units for Photography** Excel (Per Unit / 1Y Delivery / Per Project sheets), and
- the **photos folder** delivered by the photographer (Project / Unit / photos).

Nothing to install. You need **Microsoft Edge (or Chrome)** and **PowerPoint**, which are already on company laptops.

## Folder contents
| Item | What it is |
|---|---|
| `Newsletter Studio.html` | The app. Open it in Edge. |
| `Convert to PDF and JPEG.bat` | Turns the generated PowerPoints into PDF + JPEG |
| `Templates\` | One PowerPoint template per project, plus `Default template.pptx` |
| `config\projects.json` | Which template each project uses, and the other names it appears under |
| `Output\` | Created automatically. One subfolder per run. |

## Each quarter
1. **Download the photos** from Google Drive and unzip them. Keep the folders as they are; renaming is not needed.
2. Open **`Newsletter Studio.html`** in Edge. If it opens in another browser: right-click → *Open with* → *Microsoft Edge*.
3. **1 Tool folder**: choose this Newsletter Studio folder. You only do this once, then click **Reconnect** on later visits.
4. **2 Units Excel**: choose this quarter's *Units for Photography* file. The Period (e.g. `Q3-2026`) is filled in from the file name.
5. **3 Photos folder**: choose the downloaded photos folder.
6. Check **Photo folders**. Any folder whose name doesn't match a unit code shows as *not matched*. Type the unit code, or click the suggestion. Your choice is remembered.
7. In **Units**, click a row to choose which photos go in Image 1 and Image 2. The picker shows which frame (left or right) each slot fills. Use ← → to move between units. The first two photos are chosen by default.
8. Click **Generate newsletters**. The files are saved as `Output\Newsletters <Period> <date>\<Project>\<Unit> Newsletter.pptx`, with a `Report.csv`.
9. Double-click **`Convert to PDF and JPEG.bat`** and choose that run folder. PowerPoint then saves a PDF and a JPEG next to each file.

Optional: *Also save photos* copies the original photos into each project folder, renamed `Unit_1.jpg`, `Unit_2.jpg`. This replaces the old Photo Renamer.

## Fields you can use in a template
Type any of these in a text box, including the braces:

`{{Date}}` (the Period box) · `{{Unit Name}}` · `{{Project}}` · `{{Photo date}}` (from the camera, or the Photo date box) ·
`{{Progress %}}` (unit POC) · `{{Project Progress}}` (Per Project POC) · `{{Top Description}}` (unit Status) ·
`{{Bottom Description}}` (unit Description) · `{{Delivery Date}}` · `{{Project Header}}` · `{{Project Description}}` ·
`{{Newsletter Date}}` (today). You can also use the name of any Excel column, e.g. `{{POC %}}`.

To mark a photo frame, name the picture **`Image 1`** or **`Image 2`** in PowerPoint (*Home → Arrange → Selection Pane*).
Photos are cropped from the center to fill the frame; they are never stretched.

## Adding a project or template
1. Save the template in `Templates\`, e.g. `Tuban template.pptx`.
2. In the app, open **Projects & templates**, choose the template for that project, and click **Save as default**. You can also edit `config\projects.json` directly:
   - `aliases` lists every name the project appears under in the Excel files.
   - `unitPattern` sends units to a project by their code, e.g. `^K6-` sends K6 units to *Kamaran K6*.

## Troubleshooting
- **"This page needs Microsoft Edge"**: open the file in Edge, not Firefox or Internet Explorer.
- **Can't pick a folder**: Edge blocks some system folders, such as the Downloads folder itself. Pick a subfolder instead.
- **RAW/HEIC files skipped**: ask the photographer for JPGs.
- **Converter says "Call was rejected"**: PowerPoint was busy. Close any open dialogs in PowerPoint and run it again. Files that are already converted are skipped.
