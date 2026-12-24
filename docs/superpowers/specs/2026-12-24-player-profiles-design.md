# Player profiles

Approved 2026-12-24. Replaces an earlier design that kept profiles in Google Drive, which the owner
dropped as too complicated for the group.

## Intent
Opening the app shows your level, Pizza Rolls and inventory; the store, chests and challenges work
with nobody hosting. No accounts, no passwords.

## Approaches
- **Host's computer:** there is no permanent host, so a player's progress would differ per host.
- **Google Drive with a host password:** shared and server-written, but needs setup and passwords.
- **Each player's own computer (chosen):** simplest. A player can edit their own file, and a lost
  computer loses the profile unless backed up. Both accepted for a group of friends.

## Design
- Desktop: `profile.json` in the app's local data folder, beside the card library. Browser: browser
  storage. A file that cannot be read is never overwritten by a fresh one.
- The server stores nothing. It counts a rules game and sends each seated player only their own
  result, at least two players needed, again if they take their seat back.
- The player's app turns a result into XP and rewards once per game id.
- Back up and restore from XP & Challenges.
- Test buttons and free chests exist only on the testing screen and development pages.

## Not covered
- A player gone before the game ends and never back gets no result, not even the loss.
- Two copies of the app open at once can overwrite each other's changes.
