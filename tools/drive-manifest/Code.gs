/**
 * Proxy Table card manifest: lists every card picture and set file in the shared Drive folder with
 * its checksum, so the desktop app downloads only what changed.
 *
 * Setup, once, by the owner of the folder:
 *   1. script.google.com > New project. Paste this file over Code.gs.
 *   2. Left bar > Services (+) > "Drive API" > version v3 > Add.
 *   3. Put the folder's id in ROOT below (the last part of its link).
 *   4. Deploy > New deployment > type "Web app" > Execute as: Me > Who has access: Anyone > Deploy.
 *   5. Send the "Web app URL" to whoever builds the app.
 * After editing this file: Deploy > Manage deployments > edit > Version: New version.
 * Adding, changing or deleting cards in the folder needs nothing here: the list is made on request.
 *
 * Expected layout: a folder whose name starts with "Cards" holding one folder per set with the
 * pictures, and a folder whose name starts with "XML" holding <set>.xml for each set.
 */
const ROOT = 'PUT-THE-FOLDER-ID-HERE';
const FOLDER = 'application/vnd.google-apps.folder';

function doGet() {
  const top = children(ROOT);
  const cards = top.find((f) => f.mimeType === FOLDER && /^cards/i.test(f.name));
  const xmls = top.find((f) => f.mimeType === FOLDER && /^xml/i.test(f.name));
  const out = { version: 1, generated: new Date().toISOString(), sets: {}, extra: [] };
  const set = (name) => (out.sets[name] = out.sets[name] || { xml: null, cards: [] });
  if (cards) {
    for (const dir of children(cards.id)) {
      if (dir.mimeType !== FOLDER) continue;
      set(dir.name).cards = children(dir.id).filter((f) => f.mimeType !== FOLDER).map(entry);
    }
  }
  if (xmls) {
    for (const f of children(xmls.id)) {
      if (f.mimeType === FOLDER) continue;
      if (/\.xml$/i.test(f.name)) set(f.name.replace(/\.xml$/i, '')).xml = entry(f);
      else out.extra.push(entry(f));
    }
  }
  // Other files directly in the folder (a list of hosts, for example).
  for (const f of top) if (f.mimeType !== FOLDER) out.extra.push(entry(f));
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function entry(f) {
  return { name: f.name, id: f.id, md5: f.md5Checksum || null, size: Number(f.size || 0), modified: f.modifiedTime };
}

/** Every file and folder directly inside a folder, not in the bin. */
function children(id) {
  const all = [];
  let pageToken;
  do {
    const page = Drive.Files.list({
      q: "'" + id + "' in parents and trashed = false",
      fields: 'nextPageToken, files(id, name, mimeType, md5Checksum, size, modifiedTime)',
      pageSize: 1000,
      orderBy: 'name',
      pageToken: pageToken,
    });
    for (const f of page.files || []) all.push(f);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return all;
}
